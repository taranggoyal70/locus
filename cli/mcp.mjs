#!/usr/bin/env node
// Locus MCP server — JSON-RPC 2.0 over stdio, newline-delimited JSON (MCP stdio spec) — the
// framing MCP clients use). No SDK dependency: hand-rolled framing + dispatch.
// stdout carries ONLY JSON-RPC; all logging goes to stderr.
import path from "node:path";
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildGraph, locate, loadLocalRepo, formatResult, buildPackedContext } from "./core.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));

// --- R5: containment for a local source-reading primitive ---
//
// locate() accepts a directory and loadLocalRepo() returns the contents of
// every file beneath it. Without a server-enforced allowlist, any client that
// can invoke this server - a compromised editor, model, or plugin - can read
// any directory this process can reach. The server stays responsible for its
// own limits.
//
// Where the allowlist comes from, first match wins:
//
//   1. Folders named on the command line (`locus mcp <dir>...`) or in
//      LOCUS_MCP_ROOTS (platform path-delimited). Fixed for the process.
//   2. The workspace folders the client reports through MCP `roots/list`, when
//      it declares the roots capability. An editor that installs this server
//      once for every project starts it wherever it likes, often "/", so the
//      open project is the only reliable signal of which Repo is meant. Trusting
//      it is no weaker than the working-directory default it replaces: the same
//      client chose that directory too.
//   3. The working directory, unless it is the filesystem root. A desktop app
//      that starts servers at "/" would otherwise expose the whole disk.

const NO_ROOT_MESSAGE =
  "Locus has no project folder to read. The client started it at the filesystem root and shared no " +
  "workspace folders. Name the folders when starting it (locus mcp /path/to/repo) or set LOCUS_MCP_ROOTS.";

function canonicalRoots(candidates) {
  const roots = [];
  for (const candidate of candidates) {
    try {
      // realpath so a symlinked root cannot widen the allowlist later.
      const root = realpathSync(path.resolve(candidate));
      if (!roots.includes(root)) roots.push(root);
    } catch {
      log(`ignoring unreadable root: ${candidate}`);
    }
  }
  return roots;
}

/** Roots fixed at startup, or null when none were configured. */
function configuredRoots() {
  // Started as `locus mcp <dir>...` the arguments follow "mcp"; started as
  // `node mcp.mjs <dir>...`, for example by a desktop extension, they come first.
  const args = process.argv.slice(2);
  const fromArgs = (args[0] === "mcp" ? args.slice(1) : args).filter((arg) => arg && !arg.startsWith("-"));
  const fromEnv = (process.env.LOCUS_MCP_ROOTS || "")
    .split(path.delimiter)
    .map((entry) => entry.trim())
    .filter(Boolean);
  const candidates = fromArgs.length > 0 ? fromArgs : fromEnv;
  if (candidates.length === 0) return null;
  const roots = canonicalRoots(candidates);
  if (roots.length === 0) {
    throw new Error("No readable Locus MCP root; name an existing directory or set LOCUS_MCP_ROOTS to one");
  }
  return roots;
}

function workingDirectoryRoots() {
  const cwd = realpathSync(process.cwd());
  if (cwd === path.parse(cwd).root) throw new Error(NO_ROOT_MESSAGE);
  return [cwd];
}

function containRequestedPath(input, roots) {
  let resolved;
  try {
    resolved = realpathSync(path.resolve(String(input)));
  } catch {
    throw new Error(`path does not exist or is not readable: ${input}`);
  }
  // Compare canonical paths, and require a separator so that a sibling root
  // such as "/repo-secrets" cannot match the allowed root "/repo".
  const allowed = roots.some(
    (root) => resolved === root || resolved.startsWith(root + path.sep),
  );
  if (!allowed) {
    throw new Error(`path is outside the allowed Locus roots: ${roots.join(", ")}`);
  }
  return resolved;
}

// --- R5: bounded stdio framing ---
// Hand-rolled framing with no ceiling lets a local client exhaust memory by
// declaring a huge Content-Length or never sending a newline.
const MAX_MESSAGE_BYTES = 4 * 1024 * 1024;
const MAX_BUFFER_BYTES = 8 * 1024 * 1024;

// Two layouts, and only one of them was handled.
//
// In this repository the entrypoint lives in bin/ and the manifest is one level
// up. In the published package the entrypoint sits at the package root with the
// manifest beside it, and one level up is node_modules, which has no manifest at
// all. Looking only upward therefore reported 0.1.0 for every npm install -
// wrong in the one place the version is actually read, since it is what the MCP
// handshake advertises to the client.
//
// The name check matters as much as the order. Without it, a manifest found by
// accident higher in a tree would have its version reported as this server's.
const MANIFEST_NAMES = new Set(["locus-context", "locus"]);

function pkgVersion() {
  const candidates = [
    path.join(here, "package.json"),
    path.join(here, "..", "package.json"),
  ];
  for (const candidate of candidates) {
    try {
      const pkg = JSON.parse(readFileSync(candidate, "utf8"));
      if (MANIFEST_NAMES.has(pkg.name) && pkg.version) return pkg.version;
    } catch {
      // Missing or unparseable at this layout; try the next.
    }
  }
  return "0.1.0";
}
const VERSION = pkgVersion();

function log(...a) {
  console.error("[locus-mcp]", ...a);
}

const CONFIGURED_ROOTS = configuredRoots();
const ROOTS_TIMEOUT_MS = 5_000;

let clientDeclaresRoots = false;
let clientRoots = null;
let clientRootsRequest = null;

async function allowedRoots() {
  if (CONFIGURED_ROOTS) return CONFIGURED_ROOTS;
  if (clientRootsRequest) await clientRootsRequest;
  if (clientRoots && clientRoots.length > 0) return clientRoots;
  return workingDirectoryRoots();
}

// Requests this server sends to the client, by id, until the client answers.
const pendingRequests = new Map();
let nextRequestId = 0;

function requestFromClient(method, timeoutMs) {
  const id = `locus-${++nextRequestId}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingRequests.delete(id);
      reject(new Error(`${method} got no answer within ${timeoutMs} ms`));
    }, timeoutMs);
    timer.unref();
    pendingRequests.set(id, { resolve, reject, timer });
    send({ jsonrpc: "2.0", id, method });
  });
}

function refreshClientRoots() {
  if (CONFIGURED_ROOTS || !clientDeclaresRoots) return;
  const request = requestFromClient("roots/list", ROOTS_TIMEOUT_MS)
    .then((result) => {
      const listed = Array.isArray(result && result.roots) ? result.roots : [];
      const folders = listed
        .map((root) => root && root.uri)
        .filter((uri) => typeof uri === "string" && uri.startsWith("file:"))
        .map((uri) => fileURLToPath(uri));
      clientRoots = canonicalRoots(folders);
      log(`client workspace roots: ${clientRoots.join(", ") || "none"}`);
    })
    .catch((err) => log(`could not read the client's workspace roots: ${err.message}`))
    .finally(() => {
      if (clientRootsRequest === request) clientRootsRequest = null;
    });
  clientRootsRequest = request;
}

function send(obj) {
  // MCP stdio transport is newline-delimited JSON (one message per line),
  // NOT LSP-style Content-Length framing. JSON.stringify never emits a raw
  // newline, so a single trailing "\n" is a safe message delimiter.
  process.stdout.write(JSON.stringify(obj) + "\n");
}

const TOOLS = [
  {
    name: "locate",
    description:
      "Localize a task to a focused TypeScript code slice using path/source evidence, dependency closure, integration points, and recent changes. Falls back to the whole repo when evidence is weak.",
    inputSchema: {
      type: "object",
      properties: {
        task: {
          type: "string",
          description: "The task, bug report, or feature description to localize.",
        },
        path: {
          type: "string",
          description:
            "Repo directory to analyze. Defaults to the first allowed root: a folder the server was started with, else the client's first workspace folder, else the server's working directory.",
        },
        evidence: {
          type: "string",
          description: "Additional context (error messages, stack traces) to improve file matching.",
        },
        pack: {
          type: "boolean",
          description: "If true, also include a ready-to-paste packed context block of the slice's file contents.",
        },
      },
      required: ["task"],
    },
  },
];

async function runLocate(args) {
  const task = args && args.task;
  if (!task || typeof task !== "string" || !task.trim()) {
    throw new Error("task (non-empty string) is required");
  }
  const roots = await allowedRoots();
  const dir = args.path ? containRequestedPath(args.path, roots) : roots[0];
  const evidence = typeof args.evidence === "string" ? args.evidence : "";
  const pack = !!args.pack;
  const repo = loadLocalRepo(dir);
  const graph = buildGraph(repo);
  const result = locate(task, repo, graph, evidence);
  let text = formatResult(result, repo);
  if (pack) {
    const packed = buildPackedContext(result, repo, 40000);
    text += `\n\n${packed.text}`;
  }
  return text;
}

async function handleMessage(raw) {
  let msg;
  try {
    msg = JSON.parse(raw);
  } catch (e) {
    log("bad JSON-RPC message:", e.message);
    return;
  }
  const { id, method, params } = msg;
  const hasId = id !== undefined && id !== null;
  // A response to a request this server sent, such as roots/list.
  if (method === undefined && hasId && pendingRequests.has(id)) {
    const pending = pendingRequests.get(id);
    pendingRequests.delete(id);
    clearTimeout(pending.timer);
    if (msg.error) pending.reject(new Error(msg.error.message || "client returned an error"));
    else pending.resolve(msg.result);
    return;
  }
  try {
    if (method === "initialize") {
      clientDeclaresRoots = Boolean(params && params.capabilities && params.capabilities.roots);
      send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "locus", version: VERSION },
        },
      });
    } else if (method === "notifications/initialized" || method === "notifications/roots/list_changed") {
      refreshClientRoots();
    } else if (method === "tools/list") {
      send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
    } else if (method === "tools/call") {
      const name = params && params.name;
      const callArgs = (params && params.arguments) || {};
      if (name !== "locate") {
        send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${name}` } });
        return;
      }
      try {
        const text = await runLocate(callArgs);
        send({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text }] } });
      } catch (err) {
        send({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: `Error: ${err.message}` }], isError: true },
        });
      }
    } else if (hasId) {
      send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
    } else {
      log("unhandled notification:", method);
    }
  } catch (err) {
    if (hasId) {
      send({ jsonrpc: "2.0", id, error: { code: -32603, message: String((err && err.message) || err) } });
    }
    log("handler error:", err && err.stack ? err.stack : err);
  }
}

// --- stdio framing: Content-Length framed (primary) with a line-delimited
// JSON fallback for simpler clients/tests. ---
let buf = Buffer.alloc(0);

// Protocol-level failures happen before any id is parsed, so they are reported
// against a null id per JSON-RPC 2.0.
function sendProtocolError(message) {
  send({ jsonrpc: "2.0", id: null, error: { code: -32600, message } });
}

// Dropping the buffer on overflow is deliberate: the stream is mid-message and
// no longer parseable, so continuing would splice attacker-chosen bytes into
// whatever arrives next.
function resetBuffer(reason) {
  log(reason);
  buf = Buffer.alloc(0);
  sendProtocolError(reason);
}

process.stdin.on("data", (chunk) => {
  if (buf.length + chunk.length > MAX_BUFFER_BYTES) {
    resetBuffer(`input exceeded ${MAX_BUFFER_BYTES} bytes without a complete message`);
    return;
  }
  buf = Buffer.concat([buf, chunk]);
  drain();
});
process.stdin.on("end", () => process.exit(0));

function drain() {
  while (true) {
    const headerEnd = buf.indexOf("\r\n\r\n");
    if (headerEnd !== -1 && /content-length/i.test(buf.toString("utf8", 0, headerEnd))) {
      const header = buf.toString("utf8", 0, headerEnd);
      const m = /content-length:\s*(\d+)/i.exec(header);
      if (!m) {
        buf = buf.slice(headerEnd + 4);
        continue;
      }
      const len = Number.parseInt(m[1], 10);
      // The declared length is attacker-controlled and is trusted for the
      // buffering decision below, so it has to be bounded before we wait on it.
      if (!Number.isSafeInteger(len) || len < 0 || len > MAX_MESSAGE_BYTES) {
        resetBuffer(`declared Content-Length ${m[1]} exceeds the ${MAX_MESSAGE_BYTES} byte limit`);
        return;
      }
      const bodyStart = headerEnd + 4;
      if (buf.length < bodyStart + len) return; // wait for more bytes
      const body = buf.toString("utf8", bodyStart, bodyStart + len);
      buf = buf.slice(bodyStart + len);
      handleMessage(body);
      continue;
    }
    // Fallback: line-delimited JSON.
    const nl = buf.indexOf("\n");
    if (nl === -1) {
      // No delimiter yet. A client that never sends one would otherwise buffer
      // without bound; the data handler caps total growth, but a single
      // oversized line is rejected here so the limit is per-message too.
      if (buf.length > MAX_MESSAGE_BYTES) {
        resetBuffer(`line exceeded the ${MAX_MESSAGE_BYTES} byte message limit`);
      }
      return;
    }
    const line = buf.toString("utf8", 0, nl).trim();
    buf = buf.slice(nl + 1);
    if (line) handleMessage(line);
  }
}

log(`locus mcp server ready (v${VERSION})`);
