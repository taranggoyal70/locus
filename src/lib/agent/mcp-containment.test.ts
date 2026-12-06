import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

// R5: the Locus MCP server is a local source-reading primitive. Its `locate`
// tool takes a directory and loadLocalRepo() returns the contents of every file
// beneath it, so a compromised editor, model, or plugin that can reach this
// server could otherwise read any directory the process can.
//
// These tests drive the real server over stdio, because the guarantee is about
// what the process does with hostile input, not about any single function.

const SERVER = path.resolve(process.cwd(), "bin/mcp.mjs");

let root: string;
let outside: string;

type Response = { id: number | null; result?: unknown; error?: { code: number; message: string } };

function call(requests: string[], options: { cwd?: string; roots?: string } = {}): Response[] {
  const stdout = execFileSync(process.execPath, [SERVER], {
    cwd: options.cwd ?? root,
    input: requests.join("\n") + "\n",
    encoding: "utf8",
    stdio: ["pipe", "pipe", "ignore"],
    env: options.roots
      ? { ...process.env, LOCUS_MCP_ROOTS: options.roots }
      : { ...process.env, LOCUS_MCP_ROOTS: "" },
  });
  return stdout
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Response);
}

function locate(args: Record<string, unknown>, options?: { cwd?: string; roots?: string }) {
  const [response] = call(
    [JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "locate", arguments: args } })],
    options,
  );
  const result = response.result as { content: Array<{ text: string }>; isError?: boolean };
  return { text: result.content[0].text, isError: result.isError === true };
}

beforeAll(() => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), "locus-mcp-")));
  outside = realpathSync(mkdtempSync(path.join(tmpdir(), "locus-mcp-outside-")));
  writeFileSync(path.join(root, "index.ts"), "export const value = 1;\n");
  writeFileSync(path.join(outside, "secret.ts"), "export const apiKey = 'STOLEN';\n");
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

describe("mcp root containment", () => {
  it("serves a directory inside the allowed root", () => {
    expect(locate({ task: "value", path: root }).isError).toBe(false);
  });

  it("defaults to the working directory when no path is supplied", () => {
    expect(locate({ task: "value" }).isError).toBe(false);
  });

  it("refuses a directory outside the allowed root", () => {
    const { text, isError } = locate({ task: "api key", path: outside });

    expect(isError).toBe(true);
    expect(text).toContain("outside the allowed Locus roots");
    // The point of the control: no file content escapes in the error path.
    expect(text).not.toContain("STOLEN");
  });

  it("refuses traversal out of the allowed root", () => {
    expect(locate({ task: "api key", path: `${root}/../` }).isError).toBe(true);
  });

  it("honours an explicit LOCUS_MCP_ROOTS allowlist", () => {
    expect(locate({ task: "api key", path: outside }, { roots: outside }).isError).toBe(false);
    expect(locate({ task: "value", path: root }, { roots: outside }).isError).toBe(true);
  });

  it("does not treat a sibling directory sharing a name prefix as contained", () => {
    // "/tmp/x" must not admit "/tmp/x-secrets"; the check requires a separator.
    const sibling = realpathSync(mkdtempSync(path.join(tmpdir(), "locus-mcp-sibling-")));
    try {
      expect(locate({ task: "value", path: sibling }, { roots: root }).isError).toBe(true);
    } finally {
      rmSync(sibling, { recursive: true, force: true });
    }
  });
});

describe("mcp stdio framing limits", () => {
  it("rejects a declared Content-Length above the message ceiling", () => {
    const stdout = execFileSync(process.execPath, [SERVER], {
      cwd: root,
      input: "Content-Length: 99999999\r\n\r\n",
      encoding: "utf8",
      stdio: ["pipe", "pipe", "ignore"],
    });
    const response = JSON.parse(stdout.trim()) as Response;

    expect(response.id).toBeNull();
    expect(response.error?.code).toBe(-32600);
    expect(response.error?.message).toContain("exceeds the 4194304 byte limit");
  });

  it("rejects an unterminated line rather than buffering it without bound", () => {
    const stdout = execFileSync(process.execPath, [SERVER], {
      cwd: root,
      // No newline: the fallback framing would otherwise buffer this forever.
      input: "x".repeat(5 * 1024 * 1024),
      encoding: "utf8",
      stdio: ["pipe", "pipe", "ignore"],
    });

    expect(stdout).toContain("-32600");
  });
});

type Message = { id?: number | string | null; method?: string; result?: unknown; error?: { message: string } };

/**
 * Drives the server the way an editor does: initialize, then answer the
 * server's own roots/list request with the given workspace folders, then call
 * locate. Returns the locate result and every message the server sent.
 */
function sessionWithClientRoots(
  workspaceFolders: string[] | null,
  locateArgs: Record<string, unknown>,
  options: { cwd?: string; args?: string[] } = {},
): Promise<{ text: string; isError: boolean; sent: Message[] }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SERVER, ...(options.args ?? [])], {
      cwd: options.cwd ?? root,
      stdio: ["pipe", "pipe", "ignore"],
      env: { ...process.env, LOCUS_MCP_ROOTS: "" },
    });
    const sent: Message[] = [];
    let pending = "";
    const write = (message: object) => child.stdin.write(JSON.stringify(message) + "\n");
    const timer = setTimeout(() => { child.kill(); reject(new Error("MCP session timed out")); }, 15_000);
    child.stdout.on("data", (chunk) => {
      pending += chunk;
      let newline;
      while ((newline = pending.indexOf("\n")) !== -1) {
        const message = JSON.parse(pending.slice(0, newline)) as Message;
        pending = pending.slice(newline + 1);
        sent.push(message);
        if (message.id === 1) {
          write({ jsonrpc: "2.0", method: "notifications/initialized" });
          write({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "locate", arguments: locateArgs } });
        } else if (message.method === "roots/list") {
          write({
            jsonrpc: "2.0",
            id: message.id,
            result: { roots: (workspaceFolders ?? []).map((folder) => ({ uri: pathToFileURL(folder).href })) },
          });
        } else if (message.id === 2) {
          clearTimeout(timer);
          child.stdin.end();
          const result = message.result as { content: Array<{ text: string }>; isError?: boolean };
          resolve({ text: result.content[0].text, isError: result.isError === true, sent });
        }
      }
    });
    write({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2024-11-05", capabilities: workspaceFolders ? { roots: { listChanged: true } } : {}, clientInfo: { name: "test", version: "0" } },
    });
  });
}

describe("mcp roots for an editor-wide install", { timeout: 30_000 }, () => {
  it("reads the client's open workspace when it shares one", async () => {
    // Started at the filesystem root, as desktop apps do, with no folder named.
    const session = await sessionWithClientRoots([outside], { task: "api key" }, { cwd: path.parse(root).root });

    expect(session.sent.some((message) => message.method === "roots/list")).toBe(true);
    expect(session.isError).toBe(false);
    expect(session.text).toContain(outside);
  });

  it("keeps the client's workspace as the boundary", async () => {
    const session = await sessionWithClientRoots([outside], { task: "value", path: root }, { cwd: root });

    expect(session.isError).toBe(true);
    expect(session.text).toContain("outside the allowed Locus roots");
  });

  it("refuses to treat the filesystem root as a project", async () => {
    const session = await sessionWithClientRoots(null, { task: "value" }, { cwd: path.parse(root).root });

    expect(session.isError).toBe(true);
    expect(session.text).toContain("Locus has no project folder to read");
    expect(session.sent.some((message) => message.method === "roots/list")).toBe(false);
  });

  it("prefers folders named when it was started over the client's", async () => {
    const session = await sessionWithClientRoots([root], { task: "api key" }, { args: [outside] });

    expect(session.sent.some((message) => message.method === "roots/list")).toBe(false);
    expect(session.isError).toBe(false);
    expect(session.text).toContain(outside);
  });

  it("accepts folders after the mcp subcommand of the CLI", () => {
    const stdout = execFileSync(process.execPath, [path.resolve(process.cwd(), "bin/locus.mjs"), "mcp", outside], {
      cwd: root,
      input: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "locate", arguments: { task: "value", path: root } } }) + "\n",
      encoding: "utf8",
      stdio: ["pipe", "pipe", "ignore"],
      env: { ...process.env, LOCUS_MCP_ROOTS: "" },
    });

    expect(stdout).toContain("outside the allowed Locus roots");
  });
});
