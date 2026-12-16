import { readFileSync } from "node:fs";
import path from "node:path";

import { buildLocusBundle, type CliPackage } from "@/lib/mcpb";

// Built once at build time from the published package in cli/, so the
// extension always ships the same server as npm.
export const dynamic = "force-static";

function cliFile(name: string): string {
  return readFileSync(path.join(process.cwd(), "cli", name), "utf8");
}

export function GET() {
  const packageJson = cliFile("package.json");
  const cli = JSON.parse(packageJson) as CliPackage;
  const bundle = buildLocusBundle(
    cli,
    { "mcp.mjs": cliFile("mcp.mjs"), "core.mjs": cliFile("core.mjs"), "package.json": packageJson },
    cliFile("LICENSE"),
  );
  return new Response(bundle, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="locus-${cli.version}.mcpb"`,
      "Cache-Control": "public, max-age=3600",
    },
  });
}
