import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { GET } from "@/app/downloads/locus.mcpb/route";
import { locusManifest, zip } from "@/lib/mcpb";

const cliDir = path.join(process.cwd(), "cli");
const cli = JSON.parse(readFileSync(path.join(cliDir, "package.json"), "utf8"));
const created: string[] = [];

afterEach(() => {
  for (const dir of created.splice(0)) rmSync(dir, { recursive: true, force: true });
});

async function downloadAndUnpack() {
  const response = GET();
  const bytes = new Uint8Array(await response.arrayBuffer());
  const dir = mkdtempSync(path.join(tmpdir(), "locus-mcpb-"));
  created.push(dir);
  const file = path.join(dir, "locus.mcpb");
  writeFileSync(file, bytes);
  const out = path.join(dir, "unpacked");
  // The system unzip checks every CRC and size, so a malformed archive fails here.
  execFileSync("unzip", ["-q", file, "-d", out]);
  return { response, bytes, out };
}

describe("Claude Desktop extension", () => {
  it("is a valid archive holding the manifest, license and the published server", async () => {
    const { response, out } = await downloadAndUnpack();

    expect(response.headers.get("content-disposition")).toBe(`attachment; filename="locus-${cli.version}.mcpb"`);
    for (const name of ["mcp.mjs", "core.mjs", "package.json"]) {
      expect(readFileSync(path.join(out, "server", name), "utf8")).toBe(readFileSync(path.join(cliDir, name), "utf8"));
    }
    expect(readFileSync(path.join(out, "LICENSE"), "utf8")).toContain("Functional Source License");
    expect(JSON.parse(readFileSync(path.join(out, "manifest.json"), "utf8"))).toEqual(locusManifest(cli));
  });

  it("runs only on the folders the user picks", () => {
    const manifest = locusManifest(cli);

    expect(manifest.version).toBe(cli.version);
    expect(manifest.server.mcp_config.args).toEqual(["${__dirname}/server/mcp.mjs", "${user_config.project_folders}"]);
    expect(manifest.user_config.project_folders).toMatchObject({ type: "directory", multiple: true, required: true });
    expect(manifest).not.toHaveProperty("privacy_policies");
  });

  it("starts the bundled server, which answers an MCP handshake from its own folder", async () => {
    const { out } = await downloadAndUnpack();
    const stdout = execFileSync(process.execPath, [path.join(out, "server", "mcp.mjs"), out], {
      cwd: "/",
      input: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { capabilities: {} } }) + "\n",
      encoding: "utf8",
      stdio: ["pipe", "pipe", "ignore"],
    });

    expect(JSON.parse(stdout.trim()).result.serverInfo).toEqual({ name: "locus", version: cli.version });
  });

  it("produces the same bytes every time, so it can be cached", () => {
    const files = [{ path: "a.txt", content: "same" }];
    expect(Buffer.from(zip(files)).equals(Buffer.from(zip(files)))).toBe(true);
  });
});
