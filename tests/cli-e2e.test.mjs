import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cli = path.join(repoRoot, "cli", "locus.mjs");

/**
 * End to end over the published binary: a temporary source tree and the CLI as
 * npm installs it. Localization runs on the machine, so the run is given no API
 * key and an API address that cannot answer. Neither may matter.
 */
// Spawns real child processes, so the per-test budget is above vitest's 5s
// default: under parallel load these fail on the clock, not on behaviour.
describe("published locus CLI", { timeout: 30_000 }, () => {
  let workspace;

  beforeAll(() => {
    workspace = mkdtempSync(path.join(tmpdir(), "locus-e2e-"));
    mkdirSync(path.join(workspace, "src"), { recursive: true });
    writeFileSync(
      path.join(workspace, "src", "checkout.ts"),
      "import { total } from './total';\nexport function checkout() { return total(); }\n",
    );
    writeFileSync(path.join(workspace, "src", "total.ts"), "export function total() { return 42; }\n");
    writeFileSync(path.join(workspace, "src", "reports.ts"), "export function monthlyReport() { return []; }\n");
  });

  afterAll(() => {
    if (workspace) rmSync(workspace, { recursive: true, force: true });
  });

  function run(args) {
    return new Promise((resolve) => {
      const child = spawn(process.execPath, [cli, ...args], {
        env: { ...process.env, LOCUS_API_KEY: "", LOCUS_API_URL: "http://127.0.0.1:1" },
      });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (chunk) => { stdout += chunk; });
      child.stderr.on("data", (chunk) => { stderr += chunk; });
      child.on("close", (status) => resolve({ status, stdout, stderr }));
    });
  }

  it("localizes a working tree with no API key and no network", async () => {
    const result = await run(["locate", "fix the checkout total", "--path", workspace]);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("src/checkout.ts");
    expect(result.stdout).toContain("src/total.ts");
    expect(result.stderr).not.toContain("API");
  });

  it("emits machine-readable output for an agent", async () => {
    const result = await run(["locate", "fix the checkout total", "--path", workspace, "--json"]);

    expect(result.status).toBe(0);
    const parsed = JSON.parse(result.stdout);
    const paths = parsed.slice.map((file) => file.path ?? file);
    expect(paths).toContainEqual(expect.stringContaining("checkout.ts"));
    expect(paths).not.toContainEqual(expect.stringContaining("reports.ts"));
  });

  it("rejects the removed API flags instead of silently ignoring them", async () => {
    const result = await run(["locate", "anything", "--path", workspace, "--api-key", "lk_x"]);

    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/--api-key/);
    expect(result.stderr).not.toMatch(/\n\s+at /);
  });
});
