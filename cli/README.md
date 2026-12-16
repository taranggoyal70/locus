# locus-context

**Show your coding agent only the code it needs.**

Your agent reads the whole repository to fix one bug. You pay for all of it, and
the signal it needs is buried in the noise it doesn't. `locus-context` maps a
task to the files that task actually touches — a dependency **Slice** — and tells
you exactly what it left out.

Zero npm dependencies, and it runs entirely on your machine. There is no
account, no API key and no network call: the CLI reads your working tree,
uncommitted changes included, builds the dependency graph locally, and prints
the Slice. Your source never leaves the machine.

```bash
npx -y locus-context locate "the stripe webhook processes events out of order"
```

```
Repo: /home/me/work/api  (paths below are relative to this directory)
Anchor: src/app/api/billing/webhook/route.ts, src/lib/supabase-tenant.ts

Slice (40 files):
  src/app/api/billing/webhook/route.ts   (dist 0, ~3048 tok)  [changed]
  src/lib/supabase-tenant.ts             (dist 1, ~1395 tok)
  ...

Excluded: 200 files
context: 75092/279278 tokens — 73% fewer
```

That is real output from a 240-file repository. Every path is relative to the
directory named on the first line, so you can open them.

## Paste it into an agent

```bash
npx -y locus-context locate "fix the checkout total" --pack | pbcopy
npx -y locus-context locate "login error" --evidence "TypeError: email is undefined"
npx -y locus-context locate "the retry logic" --json
```

`--pack` emits a token-bounded block ready to paste. `--budget` sets the ceiling
(default 40,000); an oversized first file is truncated to fit rather than
silently blowing past it.

## Use it as an MCP server

```json
{
  "mcpServers": {
    "locus": { "command": "npx", "args": ["-y", "locus-context", "mcp"] }
  }
}
```

Exposes one tool, `locate(task, path?, evidence?, pack?)`. Works with Claude
Code, Codex, Cursor, VS Code, and anything else that speaks MCP. One-click
installs for Claude Desktop, Cursor and VS Code are at
https://locus-five-iota.vercel.app/install.

## When the evidence is weak, it says so

This is the part most context tools get wrong. If no file anchors the task with
enough confidence, Locus **does not guess a small Slice** — it returns the whole
repository and tells you which of your words it could not find:

```
WIDENED to whole repo — no file matched with enough confidence
Unmatched task terms: checkout, refund
Refine with a filename, symbol, or repo term: requests, utils, adapters, auth
```

A wrong small Slice costs you a failed agent run. A conservative large one costs
you tokens. It picks the second, every time.

It also warns when few internal imports resolved, because a small Slice from a
sparse graph is an artifact rather than good localization — and the reported
saving is then overstated.

## Gate an agent's Git candidate

`locus guard` turns a Slice into a Guard scope manifest and fails a candidate
that changes anything outside it.

Create the manifest from the exact base commit before the agent starts:

```bash
locus guard init "fix duplicate invoice retries" \
  --task-id BILL-142 \
  --actor platform@example.com
```

Keep the printed manifest hash somewhere the candidate branch cannot change.
If a reviewer approves more context, record why and who decided:

```bash
locus guard widen src/lib/idempotency.ts \
  --reason "the failing stack crosses this retry adapter" \
  --actor reviewer@example.com
```

Run Codex, Claude, or an explicit command inside the admitted Slice. Generate an
Ed25519 key pair once; keep the private key outside the Repo:

```bash
locus guard keygen \
  --private-key /secure/locus/guard-private.pem \
  --public-key .locus/guard-public.pem

locus guard run \
  --agent codex \
  --prompt "fix duplicate invoice retries" \
  --expected-manifest-hash "$LOCUS_GUARD_MANIFEST_HASH" \
  --signing-key /secure/locus/guard-private.pem \
  --check "pnpm test" \
  --check "pnpm typecheck"
```

On macOS this uses Seatbelt. On Linux it requires Bubblewrap. Guard refuses to
run when its OS containment backend is unavailable. Only admitted files are
materialized; the agent cannot read or write the original Repo, and writes
elsewhere on the host are denied. The target-Repo boundary does not claim to
hide every other host-readable file or isolate the network.

The Run writes `.locus/run-receipt.json`. It binds the working-tree content,
real Check exit/output evidence, provider-reported usage and cost when present,
and a pending human Review. Verify it with the independently held public key:

```bash
locus guard receipt verify \
  --receipt .locus/run-receipt.json \
  --public-key .locus/guard-public.pem
```

After inspecting the candidate, bind one immutable Review to that exact
proposal:

```bash
locus guard review \
  --decision accepted \
  --actor reviewer@example.com \
  --criterion "Invoice retry is idempotent" \
  --public-key .locus/guard-public.pem \
  --signing-key /secure/locus/guard-private.pem
```

After the candidate is committed, verify the merge candidate in a clean
checkout:

```bash
locus guard verify \
  --expected-manifest-hash "$LOCUS_GUARD_MANIFEST_HASH" \
  --expected-candidate-sha "$GITHUB_HEAD_SHA"
```

Guard hashes the binary diff from the frozen base, checks every changed or
renamed path against the admitted Slice, writes `.locus/receipt.json`, and exits
non-zero on policy failure. `--advisory` is available for local feedback but is
explicitly self-asserted and must not be a required merge check.

The contained Run and the committed-candidate merge gate are separate checks:
the first governs target-Repo access and records execution evidence; the second
binds the exact Git commit presented for merge.

## Supported languages

| Language | Files | Import edges |
|---|---|---|
| TypeScript / JavaScript | `.ts` `.tsx` `.mts` `.cts` `.js` `.jsx` `.mjs` `.cjs` | `import`, `require()`, dynamic `import()`, tsconfig `paths`/`baseUrl` aliases, NodeNext (`./x.js` → `x.ts`), monorepo workspace names |
| Python | `.py` | `import a.b`, `from a.b import c`, relative `from .x` / `from ..y` |
| Components | `.vue` `.svelte` `.astro` | imports inside `<script>` blocks |

Third-party packages are not edges in either ecosystem — only files that exist in
your repository. Route detection (`app/**/page.tsx`) is Next.js-specific; Python
files anchor on path and source instead, because Python routing lives in
decorators that would have to be guessed.

## What this does not claim

- The historical replay measures whether Locus includes the files developers
  changed next, on 15 fixes across 3 repositories the author owns. It is a
  regression suite, not independent evidence.
- It does not prove an agent completed the task, that every excluded file was
  unnecessary, or that agent quality cannot regress.
- Token counts are a character-based estimate, not a tokenizer.

## Options

```
locus locate "<task>" [--path .] [--json] [--pack] [--budget <n>] [--evidence <text>]
locus guard init "<task>" [--path .] [--out .locus/scope.json]
locus guard widen <repo-path> --reason "<why>" --actor "<who>" [--deny]
locus guard keygen --private-key <path> --public-key <path>
locus guard run --agent <codex|claude|command> --expected-manifest-hash <sha256> --signing-key <path> [--prompt <task>] [--check <command>]
locus guard receipt verify --receipt <path> --public-key <path> [--expected-key-id <sha256>]
locus guard review --decision <accepted|rejected> --actor <who> --criterion <result> --public-key <path> --signing-key <path>
locus guard verify --expected-manifest-hash <sha256> --expected-candidate-sha <git-oid> [--path .] [--json]
locus mcp
locus --help

--path <dir>       Repo directory to analyze (default: current directory)
--json             Machine-readable result, with the analyzed dir named
--pack             Token-bounded block ready to paste
--budget <n>       Token budget for --pack (default: 40,000)
--evidence <text>  Error message or stack trace, to improve matching
--                 End option parsing, for a task that begins with a dash
```

Invalid input fails loudly rather than guessing: an unknown flag, a
non-existent `--path`, or a malformed `--budget` all exit non-zero. The caller is
usually an agent, and an agent cannot notice that output looks wrong.

## MCP allowed roots

`locate` returns file contents, so the server only reads directories inside an
allowed root. The first of these that applies sets the roots:

1. Folders named when the server starts, `locus-context mcp <dir>...`, or listed
   in `LOCUS_MCP_ROOTS`.
2. The workspace folders your editor shares through MCP roots. An editor that
   installs the server once for every project can start it anywhere, so this is
   how it follows the project you have open.
3. The working directory the server started in, unless that is the filesystem
   root, which is refused rather than exposing the whole disk.

To pin the roots yourself, for a repository elsewhere or several:

```json
{
  "mcpServers": {
    "locus": {
      "command": "npx",
      "args": ["-y", "locus-context", "mcp"],
      "env": { "LOCUS_MCP_ROOTS": "/home/me/work/api:/home/me/work/web" }
    }
  }
}
```

A `path` outside every allowed root is rejected rather than read. Roots are
compared after resolving symlinks, so a link inside a root cannot widen one.

Hosted version and the reproducible benchmark: https://locus-five-iota.vercel.app

## License

Copyright 2026 Tarang Goyal. Licensed under the
[Functional Source License 1.1, Apache 2.0 Future License](LICENSE)
(FSL-1.1-ALv2). You may use, modify and redistribute it for any purpose except
offering a competing commercial product or service. Two years after each
version is released, that version is also available under the Apache License
2.0.
