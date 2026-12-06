import {
  type DirectoryHandle,
  EmptyFolderError,
  filesFromDirectory,
  filesFromFileList,
  repoFromFolder,
} from "@/lib/local-folder";
import type { RepoData } from "@/lib/types";

// A RepoSource is where a Repo comes from. One interface, three adapters (a
// bundled demo, a GitHub fetch, a folder on the visitor's computer): a real
// seam, so the app holds a RepoSource and calls load(), instead of branching on
// where the code came from at the caller.

export type LoadedRepo = { repo: RepoData; note?: string };

export type RepoSourceErrorCode = "unavailable" | "rate-limited" | "temporary" | "invalid";

export class RepoSourceError extends Error {
  constructor(
    message: string,
    readonly code: RepoSourceErrorCode,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = "RepoSourceError";
  }
}

export interface RepoSource {
  readonly label: string;
  readonly repositorySpecifier?: string;
  load(signal?: AbortSignal): Promise<LoadedRepo>;
}

const REPOSITORY_REQUEST_TIMEOUT_MS = 25_000;

function requestSignal(parent?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(REPOSITORY_REQUEST_TIMEOUT_MS);
  return parent ? AbortSignal.any([parent, timeout]) : timeout;
}

async function fetchRepository(input: RequestInfo | URL, init: RequestInit, parent?: AbortSignal) {
  try {
    return await fetch(input, { ...init, signal: requestSignal(parent) });
  } catch (error) {
    if (parent?.aborted) throw error;
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new RepoSourceError("Repo request timed out. Please try again.", "temporary", true);
    }
    throw new RepoSourceError("Could not reach the Repo source. Please try again.", "temporary", true);
  }
}

export function parseRepoData(value: unknown): RepoData {
  if (!value || typeof value !== "object") throw new Error("Repository response was incomplete.");
  const candidate = value as Partial<RepoData>;
  const files = candidate.files;
  const validFiles = files && typeof files === "object" && !Array.isArray(files)
    && Object.keys(files).length > 0
    && Object.entries(files).every(([path, content]) => path.length > 0 && typeof content === "string");
  const validRecent = Array.isArray(candidate.recentlyChanged)
    && candidate.recentlyChanged.every((path) => typeof path === "string");
  const validStrings = [candidate.name, candidate.slug, candidate.description, candidate.root]
    .every((field) => typeof field === "string");
  if (!validFiles || !validRecent || !validStrings) throw new Error("Repository response was incomplete.");
  return candidate as RepoData;
}

function incompleteGithubRepo(): RepoSourceError {
  return new RepoSourceError(
    "GitHub returned an incomplete Repo response. Please try again.",
    "temporary",
    true,
  );
}

export const BUNDLED = [
  {
    slug: "taxonomy",
    name: "Taxonomy",
    description:
      "shadcn-ui/taxonomy — a real Next.js App Router app (dashboard, editor, marketing, auth).",
    examples: [
      "fix the dashboard billing",
      "the blog post editor is broken",
      "update the marketing pricing page",
      "the docs sidebar navigation",
    ],
  },
  {
    slug: "studentpulse",
    name: "StudentPulse",
    description:
      "A student feedback platform with surveys, analytics dashboard, and auth.",
    examples: [
      "the survey creation form",
      "fix the analytics dashboard",
      "update the student profile page",
    ],
  },
] as const;

export function bundledSource(slug: string): RepoSource {
  return {
    label: BUNDLED.find((b) => b.slug === slug)?.name ?? slug,
    async load(signal) {
      const res = await fetchRepository(`/repos/${slug}.json`, {}, signal);
      if (!res.ok) throw new RepoSourceError("Could not load demo Repo.", "temporary", true);
      return { repo: parseRepoData(await res.json()) };
    },
  };
}

/** A folder the visitor picked: a directory handle (Chromium) or an input's file list. */
export type FolderPick =
  | { kind: "directory"; handle: DirectoryHandle }
  | { kind: "files"; files: ArrayLike<File> };

/**
 * A folder on the visitor's own computer, read in the tab. It has no
 * repositorySpecifier: there is nothing to share, save, or start a Run on,
 * because no server ever sees the code.
 */
export function folderSource(pick: FolderPick): RepoSource {
  const { name, list } = pick.kind === "directory"
    ? { name: pick.handle.name, list: (signal?: AbortSignal) => filesFromDirectory(pick.handle, signal) }
    : (() => {
      const read = filesFromFileList(pick.files);
      return { name: read.name, list: async () => read.files };
    })();
  return {
    label: name,
    async load(signal) {
      const files = await list(signal);
      try {
        return await repoFromFolder(name, files, signal);
      } catch (error) {
        if (error instanceof EmptyFolderError) throw new RepoSourceError(error.message, "invalid", false);
        throw error;
      }
    },
  };
}

export function githubSource(url: string): RepoSource {
  return {
    label: url,
    repositorySpecifier: url.trim(),
    async load(signal) {
      const res = await fetchRepository("/api/github", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      }, signal);
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const fallback = res.status >= 500
          ? "GitHub analysis is temporarily unavailable. Please try again."
          : "Could not load Repo. Check the owner/name and try again.";
        const apiCode = data?.code;
        const code: RepoSourceErrorCode = apiCode === "unavailable"
          || apiCode === "rate-limited"
          || apiCode === "temporary"
          || apiCode === "invalid"
          ? apiCode
          : res.status === 429
            ? "rate-limited"
            : res.status >= 500
              ? "temporary"
              : "invalid";
        throw new RepoSourceError(
          data?.error ?? fallback,
          code,
          code === "rate-limited" || code === "temporary",
        );
      }
      if (!data?.repo) throw incompleteGithubRepo();
      let repo: RepoData;
      try {
        repo = parseRepoData(data.repo);
      } catch {
        throw incompleteGithubRepo();
      }
      const truncated = data.truncated === true;
      const fileCount = Number.isInteger(data.fileCount) && data.fileCount > 0
        ? data.fileCount
        : Object.keys(repo.files).length;
      return {
        repo,
        note: `Loaded ${fileCount} source files from ${repo.name}${truncated ? " (capped for safety)" : ""}. Describe a task to localize it.`,
      };
    },
  };
}
