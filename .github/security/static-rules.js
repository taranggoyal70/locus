import { exec, execFile } from "node:child_process";

export async function checkRuleCoverage(request) {
  // ruleid: locus-dynamic-javascript
  new Function("return 1");

  // ok: locus-dynamic-javascript
  JSON.parse("{}");

  // ruleid: locus-disable-tls-verification
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

  // ok: locus-disable-tls-verification
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "1";

  const args = await request.json();
  // ruleid: locus-untrusted-shell-input
  exec(args);

  // ok: locus-untrusted-shell-input
  execFile("example", ["--help"]);
}
