import { describe, expect, it, vi } from "vitest";

import { buildGraph, locate } from "@/lib/localizer";
import {
  type DirectoryHandle,
  EmptyFolderError,
  FOLDER_MAX_FILE_BYTES,
  FOLDER_MAX_FILES,
  type FileHandle,
  type FolderFile,
  filesFromDirectory,
  filesFromFileList,
  isFolderFile,
  recentlyChangedFiles,
  repoFromFolder,
} from "@/lib/local-folder";
import { folderSource, RepoSourceError } from "@/lib/sources";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 6);

function file(path: string, text = `export const x = "${path}";`, lastModified = NOW - 30 * DAY): FolderFile {
  return { path, size: text.length, lastModified, read: async () => text };
}

describe("which files a folder contributes", () => {
  it("reads source and manifests, and skips dependencies, build output, and dot folders", () => {
    expect(isFolderFile("src/app/page.tsx")).toBe(true);
    expect(isFolderFile("app/main.py")).toBe(true);
    expect(isFolderFile("package.json")).toBe(true);
    expect(isFolderFile("packages/ui/tsconfig.json")).toBe(true);
    expect(isFolderFile("tests/test_api.py")).toBe(true);

    expect(isFolderFile("README.md")).toBe(false);
    expect(isFolderFile("data/config.json")).toBe(false);
    expect(isFolderFile("node_modules/react/index.js")).toBe(false);
    expect(isFolderFile("dist/index.js")).toBe(false);
    expect(isFolderFile(".next/server/page.js")).toBe(false);
    expect(isFolderFile(".venv/lib/site.py")).toBe(false);
    expect(isFolderFile("venv/lib/site.py")).toBe(false);
    expect(isFolderFile("src/__pycache__/a.py")).toBe(false);
  });
});

describe("repoFromFolder", () => {
  it("builds a Repo the localizer can use, with paths relative to the folder", async () => {
    const { repo, note } = await repoFromFolder("shop", [
      file("src/app/billing/page.tsx", 'import { charge } from "../../lib/billing";\nexport default function Billing() { return charge; }'),
      file("src/lib/billing.ts", "export const charge = 1;"),
      file("src/lib/unrelated.ts", "export const other = 2;"),
      file("package.json", '{ "name": "shop" }'),
      file("README.md", "# shop"),
    ]);

    expect(Object.keys(repo.files).sort()).toEqual([
      "package.json",
      "src/app/billing/page.tsx",
      "src/lib/billing.ts",
      "src/lib/unrelated.ts",
    ]);
    expect(repo.root).toBe("src");
    expect(repo.name).toBe("shop");
    expect(repo.slug).toBe("folder-shop");
    expect(note).toBe("Read 3 source files from shop in this tab. Nothing was uploaded.");

    const result = locate("the billing page", repo, buildGraph(repo));
    expect(result.slice.map((entry) => entry.path)).toContain("src/lib/billing.ts");
  });

  it("refuses a folder with no supported source, instead of an empty Repo", async () => {
    await expect(repoFromFolder("notes", [file("README.md"), file("package.json", "{}")]))
      .rejects.toBeInstanceOf(EmptyFolderError);
  });

  it("skips oversized files and says so", async () => {
    const big = "x".repeat(FOLDER_MAX_FILE_BYTES + 1);
    const { repo, note } = await repoFromFolder("app", [file("src/a.ts"), file("src/bundle.js", big)]);
    expect(Object.keys(repo.files)).toEqual(["src/a.ts"]);
    expect(note).toContain("Skipped 1 file over 100 KB");
  });

  it("stops at the file limit and says how to cover the rest", async () => {
    const many = Array.from({ length: FOLDER_MAX_FILES + 3 }, (_, i) => file(`src/f${String(i).padStart(5, "0")}.ts`, "export {};"));
    const { repo, note } = await repoFromFolder("big", many);
    expect(Object.keys(repo.files)).toHaveLength(FOLDER_MAX_FILES);
    expect(note).toContain("Stopped at the limit of 5,000 files: open a subfolder");
  });

  it("skips a file it cannot read rather than failing the whole folder", async () => {
    const locked: FolderFile = { path: "src/locked.ts", size: 10, lastModified: NOW, read: () => Promise.reject(new Error("denied")) };
    const { repo } = await repoFromFolder("app", [file("src/a.ts"), locked]);
    expect(Object.keys(repo.files)).toEqual(["src/a.ts"]);
  });

  it("stops when the read is cancelled", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(repoFromFolder("app", [file("src/a.ts")], controller.signal))
      .rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("recent signal from file times", () => {
  it("names the files saved shortly before the newest, newest first", () => {
    const files = [
      ...Array.from({ length: 10 }, (_, i) => ({ path: `src/old${i}.ts`, lastModified: NOW - 60 * DAY })),
      { path: "src/edited.ts", lastModified: NOW - DAY },
      { path: "src/newest.ts", lastModified: NOW },
    ];
    expect(recentlyChangedFiles(files)).toEqual(["src/newest.ts", "src/edited.ts"]);
  });

  it("says nothing when most files share a time, as after a fresh clone", () => {
    const files = Array.from({ length: 10 }, (_, i) => ({ path: `src/f${i}.ts`, lastModified: NOW }));
    expect(recentlyChangedFiles(files)).toEqual([]);
  });
});

describe("reading what the browser hands over", () => {
  it("strips the folder's own name from an input's file list", () => {
    const list = [
      Object.assign(new File(["export {};"], "page.tsx"), { webkitRelativePath: "shop/src/app/page.tsx" }),
      Object.assign(new File(["x"], "index.js"), { webkitRelativePath: "shop/node_modules/react/index.js" }),
    ];
    const { name, files } = filesFromFileList(list);
    expect(name).toBe("shop");
    expect(files.map((entry) => entry.path)).toEqual(["src/app/page.tsx"]);
  });

  it("never opens a skipped directory when walking a picked folder", async () => {
    const opened: string[] = [];
    function fileHandle(name: string, text: string): FileHandle {
      return { kind: "file", name, getFile: async () => new File([text], name) };
    }
    function directory(name: string, entries: (DirectoryHandle | FileHandle)[]): DirectoryHandle {
      return {
        kind: "directory",
        name,
        async *values() {
          opened.push(name);
          yield* entries;
        },
      };
    }
    const root = directory("shop", [
      directory("src", [fileHandle("page.tsx", "export {};"), fileHandle("notes.md", "#")]),
      directory("node_modules", [fileHandle("index.js", "x")]),
      directory(".git", [fileHandle("HEAD", "ref")]),
      fileHandle("package.json", "{}"),
    ]);

    const files = await filesFromDirectory(root);
    expect(files.map((entry) => entry.path).sort()).toEqual(["package.json", "src/page.tsx"]);
    expect(opened).toEqual(["shop", "src"]);
  });

  it("reports an empty folder as a load issue the workspace can show", async () => {
    const source = folderSource({
      kind: "files",
      files: [Object.assign(new File(["#"], "README.md"), { webkitRelativePath: "notes/README.md" })],
    });
    expect(source.repositorySpecifier).toBeUndefined();
    const error = await source.load().catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(RepoSourceError);
    expect(error).toMatchObject({ code: "invalid", retryable: false });
  });

  it("reads a folder end to end without any network request", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    try {
      const source = folderSource({
        kind: "files",
        files: [Object.assign(new File(["export const a = 1;"], "a.ts"), { webkitRelativePath: "app/src/a.ts" })],
      });
      const { repo } = await source.load();
      expect(repo.files).toEqual({ "src/a.ts": "export const a = 1;" });
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
