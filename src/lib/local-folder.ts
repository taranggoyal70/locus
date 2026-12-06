import { SOURCE_EXT_RE } from "@/lib/localizer";
import { isIgnoredRepoPath } from "@/lib/repo-files";
import type { RepoData } from "@/lib/types";
import { commonRoot } from "@/lib/uploaded-repo";

/**
 * A Repo read from a folder on the visitor's own computer, in their browser tab.
 *
 * Nothing here talks to a server. The browser hands over the folder the person
 * picked, this module reads its source files, and the Graph and Slice are
 * computed in the tab like every other workspace Repo. That is what lets
 * someone who never opens a terminal use Locus on private or unpushed code.
 *
 * The file rules match the local CLI's (`loadLocalRepo` in `bin/core.mjs`) and
 * the hosted importer's ignored directories, so a folder opened here and the same
 * folder read by the CLI produce the same Slice.
 */

/** More than this and every keystroke's Localize starts to lag in the tab. */
export const FOLDER_MAX_FILES = 5_000;
/** Larger source files are almost always generated bundles, not code to change. */
export const FOLDER_MAX_FILE_BYTES = 100_000;
export const FOLDER_MAX_TOTAL_BYTES = 40_000_000;

const READ_CONCURRENCY = 32;

/** Read for path aliases and workspace package names; never Graph nodes. */
const MANIFEST_NAMES = new Set(["package.json", "tsconfig.json", "jsconfig.json"]);

/** Directories never descended into, by name. Dot directories are skipped too. */
const SKIPPED_DIRECTORY_NAMES = new Set([
  "node_modules", "dist", "build", "coverage", "vendor", "fixture", "fixtures",
  "snapshot", "snapshots", "__pycache__", "venv", "site-packages", "eggs",
]);

/** Recent signal: files saved within this window of the newest one. */
const RECENT_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;
const RECENT_MAX_FILES = 20;
/**
 * A fresh clone, unzip, or formatter pass gives most files the same time, which
 * says nothing about what changed. The CLI skips a git commit touching more than
 * this share of the Repo for the same reason.
 */
const RECENT_BULK_SHARE = 0.4;

/** One file the browser can read, with the metadata a File already carries. */
export type FolderFile = {
  path: string; // relative to the picked folder, with "/" separators
  size: number;
  lastModified: number;
  read: () => Promise<string>;
};

export type LoadedFolder = { repo: RepoData; note: string };

/** The picked folder holds no supported source. The message is for the person. */
export class EmptyFolderError extends Error {
  constructor(name: string) {
    super(`No JavaScript, TypeScript, or Python source found in ${name}. Open the folder that holds the project's code.`);
    this.name = "EmptyFolderError";
  }
}

export function skipsDirectory(name: string): boolean {
  return name.startsWith(".") || SKIPPED_DIRECTORY_NAMES.has(name);
}

function baseName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

function isManifest(path: string): boolean {
  return MANIFEST_NAMES.has(baseName(path));
}

function isSource(path: string): boolean {
  return SOURCE_EXT_RE.test(path) && !isIgnoredRepoPath(path);
}

/** Whether a path inside the picked folder is read at all. */
export function isFolderFile(path: string): boolean {
  const directories = path.split("/").slice(0, -1);
  if (directories.some(skipsDirectory)) return false;
  return isSource(path) || isManifest(path);
}

/**
 * The files saved shortly before the newest one, newest first. Empty when the
 * times carry no signal: too many files share them, or there is only one.
 */
export function recentlyChangedFiles(files: Pick<FolderFile, "path" | "lastModified">[]): string[] {
  const dated = files.filter((file) => Number.isFinite(file.lastModified) && file.lastModified > 0);
  if (dated.length < 2) return [];
  const newest = Math.max(...dated.map((file) => file.lastModified));
  const recent = dated.filter((file) => newest - file.lastModified <= RECENT_WINDOW_MS);
  if (recent.length / dated.length > RECENT_BULK_SHARE) return [];
  return recent
    .sort((a, b) => b.lastModified - a.lastModified || a.path.localeCompare(b.path))
    .slice(0, RECENT_MAX_FILES)
    .map((file) => file.path);
}

function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("The folder read was cancelled.", "AbortError");
}

async function readAll(files: FolderFile[], signal?: AbortSignal): Promise<(string | null)[]> {
  const texts: (string | null)[] = new Array(files.length).fill(null);
  let next = 0;
  async function worker() {
    while (next < files.length) {
      throwIfAborted(signal);
      const index = next++;
      try {
        texts[index] = await files[index].read();
      } catch {
        // Unreadable (permissions, a file deleted mid-read): skipped, like the CLI.
        texts[index] = null;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(READ_CONCURRENCY, files.length) }, worker));
  throwIfAborted(signal);
  return texts;
}

/** Build a Repo from the files of a picked folder. Throws when it holds no source. */
export async function repoFromFolder(
  name: string,
  candidates: FolderFile[],
  signal?: AbortSignal,
): Promise<LoadedFolder> {
  const wanted = candidates
    .filter((file) => isFolderFile(file.path))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  let tooLarge = 0;
  let capped = false;
  let sourceCount = 0;
  let totalBytes = 0;
  const chosen: FolderFile[] = [];
  for (const file of wanted) {
    if (file.size > FOLDER_MAX_FILE_BYTES) {
      if (isSource(file.path)) tooLarge++;
      continue;
    }
    const source = isSource(file.path);
    if (source && (sourceCount >= FOLDER_MAX_FILES || totalBytes + file.size > FOLDER_MAX_TOTAL_BYTES)) {
      capped = true;
      continue;
    }
    chosen.push(file);
    totalBytes += file.size;
    if (source) sourceCount++;
  }

  const texts = await readAll(chosen, signal);
  const files: Record<string, string> = {};
  const read: FolderFile[] = [];
  chosen.forEach((file, index) => {
    const text = texts[index];
    if (text === null) return;
    files[file.path] = text;
    read.push(file);
  });

  const sources = read.filter((file) => isSource(file.path));
  if (sources.length === 0) throw new EmptyFolderError(name);

  const repo: RepoData = {
    name,
    // Prefixed so a folder named like a sample is never mistaken for it.
    slug: `folder-${name}`,
    description: `The ${name} folder, read in this browser tab`,
    root: commonRoot(Object.keys(files)),
    recentlyChanged: recentlyChangedFiles(sources),
    files,
  };

  const parts = [
    `Read ${plural(sources.length, "source file")} from ${name} in this tab. Nothing was uploaded.`,
  ];
  if (capped) {
    parts.push(`Stopped at the limit of ${plural(FOLDER_MAX_FILES, "file")}: open a subfolder to cover the rest.`);
  }
  if (tooLarge > 0) {
    parts.push(`Skipped ${plural(tooLarge, "file")} over 100 KB, which are usually generated.`);
  }
  return { repo, note: parts.join(" ") };
}

// --------------------------------------------------------------- browser input

/**
 * The parts of the File System Access API this reads. It is in Chromium only,
 * and TypeScript's DOM types do not carry its async iteration yet.
 */
export type DirectoryHandle = {
  readonly kind: "directory";
  readonly name: string;
  values(): AsyncIterable<DirectoryHandle | FileHandle>;
};
export type FileHandle = {
  readonly kind: "file";
  readonly name: string;
  getFile(): Promise<File>;
};

type DirectoryPicker = (options?: { mode?: "read" | "readwrite"; id?: string }) => Promise<DirectoryHandle>;

/** The folder picker, where the browser has one (Chromium). */
export function directoryPicker(): DirectoryPicker | null {
  if (typeof window === "undefined") return null;
  const picker = (window as unknown as { showDirectoryPicker?: DirectoryPicker }).showDirectoryPicker;
  return typeof picker === "function" ? picker.bind(window) : null;
}

function fromFile(path: string, file: File): FolderFile {
  return { path, size: file.size, lastModified: file.lastModified, read: () => file.text() };
}

/**
 * Walk a picked directory. Skipped directories are never opened, so a project
 * with a large node_modules is as quick to read as one without.
 */
export async function filesFromDirectory(root: DirectoryHandle, signal?: AbortSignal): Promise<FolderFile[]> {
  const out: FolderFile[] = [];
  async function walk(directory: DirectoryHandle, prefix: string) {
    for await (const entry of directory.values()) {
      throwIfAborted(signal);
      const path = `${prefix}${entry.name}`;
      if (entry.kind === "directory") {
        if (!skipsDirectory(entry.name)) await walk(entry, `${path}/`);
      } else if (isFolderFile(path)) {
        try {
          out.push(fromFile(path, await entry.getFile()));
        } catch {
          // A file that vanished or is locked is skipped, as in the CLI.
        }
      }
    }
  }
  await walk(root, "");
  return out;
}

/**
 * The files of a folder chosen through `<input webkitdirectory>`, the fallback
 * in Safari and Firefox. Each path starts with the folder's own name, which is
 * removed so paths are relative to the folder, as the CLI's are.
 */
export function filesFromFileList(list: ArrayLike<File>): { name: string; files: FolderFile[] } {
  const all = Array.from(list);
  const first = all.find((file) => file.webkitRelativePath)?.webkitRelativePath ?? "";
  const name = first.split("/")[0] || "folder";
  const files: FolderFile[] = [];
  for (const file of all) {
    const segments = (file.webkitRelativePath || file.name).split("/");
    const path = segments.length > 1 ? segments.slice(1).join("/") : segments[0];
    if (isFolderFile(path)) files.push(fromFile(path, file));
  }
  return { name, files };
}
