# Locus — Context

Locus maps a task ("fix the dashboard") to a focused **Slice** of a JavaScript,
TypeScript, or Python Repo, instead of always loading the whole tree. It **Widens** when the available
evidence is weak. This is a conservative fallback, not a quality guarantee. This
file is the second-brain: read it once instead of re-crawling the repo.

## Language

Use these terms exactly. They name the domain; the architecture vocabulary
(module, seam, depth, adapter) lives in the review skill's LANGUAGE.md.

**Supported language**:
A language the **Graph** builds nodes and import edges for: JavaScript and
TypeScript (`.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`) and Python (`.py`).
Everything else may sit in `Repo.files` but is never a node and never an edge
endpoint. **Surface** detection is JavaScript/TypeScript only — Next's
`app/**/page.tsx` can be read structurally, while Python routing lives in
decorators and registries that would have to be guessed.
_Avoid_: supported file, parseable file.

**Repo** (`RepoData`):
A codebase loaded into Locus as a flat `path → contents` map plus metadata
(`root`, `recentlyChanged`; source CLI/MCP local Repos also carry `dir`, the
absolute directory they were read from). The unit everything operates on,
regardless of whether it came from a bundle, GitHub, or a local directory.
_Avoid_: project, codebase (as a type), tree; and do not confuse a local
Repo's `dir` (where it was read from) with `GraphNode.dir` (the top-level folder
under `root`). They are unrelated.

**Repo-relative path** (`path`) / **source-root-relative path** (`rel`):
The two spellings every file in a Repo has. `path` is its key in `Repo.files`
and opens next to a local Repo's `dir` when an output surface names that
directory; `rel` is the same file with the `root` prefix stripped, and exists
for display only. On a Repo whose `root` is `src`, one file is both
`src/lib/date.ts` and `lib/date.ts`. A `rel` handed to someone who will open it
is a bug: it may not exist, or worse, may exist in a different repository.
_Avoid_: filename, "relative path" unqualified (say which of the two).

**Surface**:
A user-facing entry point — a route/page — that a task can anchor to. Discovered
structurally (`app/**/page.tsx`), not guessed.
_Avoid_: route (as the domain concept), endpoint, view.

**Anchor**:
A file whose path or source strongly matches the task. Surfaces are useful
Anchors, but hooks, API handlers, components, and libraries can anchor directly.
A task with no confident Anchor triggers **Widen**. When a test file anchors, the
implementation it covers is anchored with it: tests are written in behavioural
prose and so match task language better than the code they cover, which would
otherwise leave the code outside the Anchor cap.
_Avoid_: seed, guessed file.

**Slice**:
The focused candidate set built from Anchors, dependency **Closures**, direct
consumers, and relevant **Recent** files. It is ranked Anchors first, then by
**Recent signal**, then by dependency distance. It is not claimed to be
mathematically minimal or complete.
_Avoid_: subset, scope (noun), selection, context (overloaded).

**Closure**:
The transitive set of files reachable from a node by following import edges to
other **Graph** nodes. The Slice is a Closure rooted at the Anchor.
_Avoid_: dependencies (too broad — a Closure is rooted and transitive).

**Localize** (`locate`):
The core operation: task + Repo → **LocateResult** (the Slice, the excluded
files, and the token saving). The whole product in one verb.
_Avoid_: search, retrieve, query, scope (verb).

**Widen**:
The conservative behavior used when no file anchors a task with enough evidence:
return the whole loaded Repo instead of a speculative small Slice. A
`LocateResult` carries `widened: true` plus **Refinement** guidance: unmatched
task terms, low-confidence candidate files, and real Repo terms. This reduces
localization risk but does not prove agent success.
_Avoid_: fallback, default, expand.

**Refinement** (`LocateRefinement`):
Actionable guidance returned after Widen so the developer can add a filename,
symbol, Surface, error, or repository-specific term without guessing. Refinement
never narrows the Slice by itself.
_Avoid_: recommendation engine, auto-fix, confidence score.

**Recent signal**:
Recently-changed files (from git / the GitHub commits API; for a **Folder**, the
files saved within three days of the newest, and none when most files share
that window, as after a fresh clone), surfaced above their
same-distance neighbours so a cross-cutting bug (a shared util that broke the
dashboard) isn't missed even though it lives outside the obvious folder. Recent
signal ranks below **Anchors**: it promotes a file within the Closure, and never
displaces a file the task actually matched.
_Avoid_: hotspot, churn.

**RepoSource**:
Where a Repo comes from: a **Bundled** demo (`public/repos/*.json`), a **GitHub**
fetch, or a **Folder** the visitor picks on their own computer, read in the tab
and never uploaded. One interface, three adapters; the app holds a RepoSource,
not a fetch branch. A Folder has no repository specifier, so nothing can be
shared, saved, or Run from it.
_Avoid_: loader, provider, fetcher.

**Task Evidence** (`TaskEvidence`):
Ephemeral text extracted from a screenshot, PDF, DOCX, Markdown, or text file.
Evidence strengthens Anchor matching but never replaces or mutates the user's
task. It is held in React memory for the current page only and is not persisted.
_Avoid_: knowledge base, document store, uploaded asset.

**Agent Task**:
A user-owned engineering outcome: Repo reference, base ref, task description,
acceptance criteria, and one or more execution **Runs**. It describes what should
change; it does not contain mutable execution state.
_Avoid_: saved analysis, prompt, chat.

**Run**:
One durable attempt to complete an Agent Task. A Run owns its status, model,
provider, **Agent execution mode**, Sandbox identity, Slice ledger, Steps,
Artifacts, Reviews, Approvals, and token usage.
_Avoid_: session, conversation, request.

**Agent execution mode** (`AgentExecutionMode`):
The provider-capacity source frozen onto a Run at admission. `shared` uses
Locus's reviewed Cloudflare Workers AI connection and its global daily claim;
`byok` uses the Run owner's saved **Provider connection** and an owner-isolated
capacity lease. The mode never changes during a Run and never selects a
different model or data policy.
_Avoid_: plan, tier, billing mode, provider fallback.

**Provider connection**:
A user-owned Cloudflare Account ID and Workers AI API token, encrypted before
storage and read only by server-side Agent execution. User-facing surfaces
expose connection status, never the stored identifier, token, or ciphertext.
Removing it deletes the stored credential; it does not rewrite existing Runs.
_Avoid_: API key record, integration secret, shared credential.

**Provider daily claim**:
The durable, atomic UTC-day admission record for shared Agent capacity. A claim
survives Run failure so retrying cannot multiply free-provider usage. It is
distinct from the short-lived provider capacity lease that prevents concurrent
use while a Run is active.
_Avoid_: per-user quota, reservation, billing record.

**Step**:
An ordered, auditable unit inside a Run: Localize, plan, tool, Widen, verify,
approval, or delivery. Steps are append-only evidence of what the agent did.
_Avoid_: message, log line.

**Artifact**:
A reviewable Run output such as a plan, diff, test result, build result, pull
request, preview, or final summary.
_Avoid_: attachment, output blob.

**Check evidence**:
The exact command, exit status, and relevant output recorded by a Run. Passing
Check evidence is factual but does not by itself prove the requested behavior or
the Agent Task's acceptance criteria.
_Avoid_: verification proof, task success, quality guarantee.

**Review-ready proposal**:
A Run's reviewable change set together with its Slice ledger, Steps, Artifacts,
Check evidence, and factual token usage. It is ready for human inspection but is
not an approved delivery or a verified Agent Task outcome.
_Avoid_: completed task, verified change, pull request.

**Proposal patch**:
A Review-ready proposal rendered as a patch `git apply` accepts, for its owner to
apply to their own checkout. It is derived from the stored diff and frozen
candidate, and refused when they disagree. It is a read of the owner's evidence,
so it is available while the proposal is under Review and after acceptance, and
needs no **Approval**; a rejected proposal has none. The stored diff is the Review
format and is not itself a git patch.
_Avoid_: delivery, pull request, export.

**Review**:
An immutable, human criterion-by-criterion decision bound to the exact hash of a
Review-ready proposal. A Review accepts or rejects the Agent Task outcome; it
does not authorize an external write. An **Approval** remains a separate,
capability-specific decision for delivery, deployment, or another side effect.
_Avoid_: approval (for task correctness), verification proof, delivery consent.

**Token ledger**:
The complete input and output token usage for a Run, compared with a declared
whole-context baseline. Cached input is reported but never double-counted.
Savings are claimed only for a verified task outcome.
_Avoid_: prompt tokens (too narrow), estimated savings without an outcome.

**Savings claim**:
The user-facing total-token reduction attached to a successful Run only after a
paired whole-Repo baseline satisfies the same acceptance criteria. Estimated
admitted-context reduction and factual Run usage are not Savings claims. Savings
claims are unavailable during the controlled alpha.
_Avoid_: estimated savings, projected savings, savings on failed Runs.

**Guard scope manifest**:
A canonical, hashed contract that binds an Agent Task, task-evidence digests,
repository identity, frozen base SHA, policy version, initial admitted/excluded
paths, per-path inclusion reasons, sensitive path patterns, and the append-only
**Guard Widen event** chain. Its self-hash detects
corruption; an authoritative decision additionally compares it with an expected
hash held outside the candidate branch.
_Avoid_: treating a PR-controlled allowlist as policy, sandbox policy.

**Guard Widen event**:
An approved or denied request to add one Repo-relative path to a Guard scope. It
records path, reason, decision, actor, timestamp, sensitive override, prior event
hash, and its own hash. Approved events derive a successor admitted Slice;
denials remain evidence without changing it.
_Avoid_: silently editing the allowlist, mutable exception.

**Guard receipt**:
The deterministic result of comparing the exact Git candidate against a trusted
Guard scope manifest. It binds the base, candidate SHA, binary-diff hash,
changed paths, manifest and Widen hashes, violations, and verifier version. It
is unsigned until an external attestation signs the artifact; neither a receipt
nor its signature proves task correctness.
_Avoid_: verification proof, security certificate, completed task.

**Guard Run receipt**:
The signed evidence record produced by a contained local `guard run`. It binds
the trusted manifest hash, target-Repo containment backend, prompt and argv
digests, exact working-tree content records, factual Check results,
provider-reported usage when available, and pending or immutable human Review.
Its Ed25519 signature proves integrity and key possession only when the verifier
trusts that public key out of band; it does not prove Agent Task correctness.
_Avoid_: calling provider-reported usage measured by Locus, treating a pending
Review as acceptance, signature certificate.

**Sparse graph signal**:
The `LocateResult` warning that dependency imports resolved at fewer than 0.6
edges per Graph node. On a non-widened Slice this means the reduction may be an
unresolved-import artifact, so user-facing and agent-facing surfaces must carry
the warning next to token-reduction context.
_Avoid_: treating a small Slice from a sparse Graph as proven localization.

**Run evidence snapshot**:
The durable, ownership-checked read model for one Run: its Agent Task, current
status, append-only Steps, Artifacts, Reviews, Approvals, Token ledger, and optional
Savings claim. It is the interface used for refresh, history, and review.
_Avoid_: response payload, session state, activity feed.

**Tier** (`AdmissionTier`):
The named level an account occupies: `visitor`, `free`, `partner`, or `pro`. A
Tier is the single input that decides both which Capabilities an account holds
and how many Runs it may hold open, so a new level is added by naming a Tier
rather than by threading another boolean through the Run path.
_Avoid_: plan, role, permission level, allowlist status.

**Admission**:
The decision that resolves an account to a Tier. It reads identity, the invited
design-partner allowlist, subscription state, whether self-serve is open, and the
two **Signup barriers**, and it returns a Tier and nothing else. Admission
decides who someone is; Capabilities decide what that lets them do.
_Avoid_: authorization, gating, entitlement check.

**Signup barrier**:
A condition on *becoming* a `free` account, as opposed to a limit on using one.
There are two: a verified email address, and the deployment's self-serve account
ceiling (`LOCUS_SELF_SERVE_MAX_ACCOUNTS`). Both apply only to an account with no
Admission record, so neither can evict an admitted account, and neither applies
to an invited partner or a subscriber. They exist because per-account Run quota
bounds one account's cost and says nothing about how many accounts exist.
_Avoid_: rate limit, quota (those bound use, not admission).

**Capability** (`AdmissionCapabilities`):
One named thing an account may do: start a Run, connect GitHub, read a private
Repo, use Teams, deliver externally, or manage billing. Capabilities are derived
from a Tier, never stored per account and never read directly from an environment
variable at a call site. There is deliberately no Capability for **Savings
claims**: that is decided from paired-baseline evidence by `savingsClaimForRun`,
and no Tier can buy past it.
_Avoid_: feature flag, toggle, permission.

## Where it lives (read these, don't re-crawl)

- `src/lib/types.ts` — the web/API **Repo**, `Graph`, and **LocateResult**
  shapes. Every path appears in both spellings: `rel` for display beside other
  rel values in the UI, and `path`/`anchorPaths`/`excludedPaths`/
  `candidateFilePaths` for anything a reader opens. `LocateResult` also owns
  the **Sparse graph signal** fields.
- `bin/core.mjs` — the zero-dependency CLI/MCP port of `buildGraph`/`locate`,
  plus local-Repo loading with an analyzed `dir` and the three openable-path
  output surfaces (`formatResult`, `buildPackedContext`, `buildJsonResult`).
  Copied verbatim into `cli/` by `pnpm sync-cli`; `pnpm check-sync` fails the
  build if the two drift.
- `bin/guard.mjs` — the zero-dependency Guard contract: canonical hashing,
  manifest validation, Guard Widen event chaining, exact Git candidate hashing,
  merge-gate decision, and Guard receipt. Copied into `cli/` with the other runtime
  files.
- `.github/actions/locus-guard/action.yml` — portable merge-gate adapter. It
  requires a trusted expected manifest hash and produces the receipt artifact.
- `src/lib/localizer.ts` — **Localize**: `buildGraph(repo)` then `locate(task, repo, graph)`.
  `buildGraph` is separate on purpose — build once, **Localize** many as the task changes.
- `src/components/ErrorBoundary.tsx` — React error boundary for graceful crash recovery.
- `src/lib/sources.ts` - the **RepoSource** interface + Bundled/GitHub/Folder adapters.
- `src/lib/local-folder.ts` - reads a picked **Folder** in the browser, with the
  CLI's file rules, limits, and a file-time **Recent signal**.
- `src/hooks/useLocus.ts` — owns the interaction state (repo, task, selection); the page is a thin view over it.
- `src/app/api/github/route.ts` — the GitHub transport for the GitHub RepoSource.
- `src/app/api/attachments/route.ts` — authenticated in-memory document extraction.
- `src/components/TaskEvidence.tsx` — attachment UI and browser-only screenshot OCR.
- `src/components/DependencyGraph.tsx` — three-stage context trace; recolours by **Slice**.
- `src/lib/admission.ts` — the whole **Admission** decision with no I/O: the
  **Tier** ladder, the **Capability** table, per-Tier Run quota, and
  `CAPABILITY_RELEASE`. The two tables answer different questions — what a Tier
  deserves, and what has actually shipped — and are intersected, never merged.
- `src/lib/admission-server.ts` — the impure half: reads the Admission record and
  subscription state, and `accountCan` for a single Capability. Degrades to the
  invited-partner allowlist with self-serve forced closed when those reads fail.
- `src/lib/admission-store.ts` — `account_admissions` and `subscriptions` reads,
  and the first-visit `free` grant that never overwrites an existing record.
- `db/migrations/018_account_admissions.sql` — durable Admission records.
  A stored `visitor` is an explicit refusal, distinct from an absent row.
- `src/lib/agent/run-state.ts` — valid **Run** lifecycle transitions and
  verified-only **Savings claim** rules.
- `src/lib/agent/run-store.ts` — guarded Run mutations and append-only Step writes.
- `src/lib/agent/run-view.ts` — the shared **Run evidence snapshot** interface.
- `src/components/AgentRunsList.tsx` - durable Run history, review, resume, and
  cancellation.
- `src/lib/agent/proposal-patch.ts` - the **Proposal patch**: recovers the trusted
  base from stored evidence, re-checks it, and writes a git patch.
- `src/components/ProposalReview.tsx` and `src/components/ProposalPatch.tsx` - the
  **Review** form and the patch download, shared by the workspace and Run history.
- `db/migrations/005_agent_runs.sql` — durable Agent Tasks, Runs, Steps,
  Artifacts, and Approvals.
- `db/migrations/012_release1_run_evidence.sql` — immutable proposal
  hashes, Reviews, and atomic review-ready publication.
- `db/migrations/020_free_public_beta.sql` — frozen provider and **Agent
  execution mode**, encrypted **Provider connections**, and atomic **Provider
  daily claims**.

## Invariants

- **Widen on weak evidence.** `locate` must never return a partial/empty Slice silently; if it cannot anchor, it widens to the whole loaded Repo.
- **Deterministic source graph.** The dependency **Graph** comes from parsing
  imports between source nodes in a supported language, never from an LLM. Non-source
  files may exist in `Repo.files`, but imports to them are not Graph edges or
  Slice files.
- **CLI/MCP emitted paths are openable.** Anything the source CLI or MCP server
  renders for a human or an agent to open is a **repo-relative path**, stated
  together with the local Repo `dir` it is relative to; a
  **source-root-relative path** never stands alone in that output. The analyzed
  directory is not the reader's cwd (`locus locate --path ../other`, a
  multi-root MCP client), so naming it is what makes the rest resolvable. The
  CLI and MCP surfaces enforce this: they refuse to render a local Repo that
  cannot state its `dir`. The web Copy/Download export and `/api/v1/locate` hold
  the same invariant without a `dir`, because their paths are relative to the
  repository the caller named: the checkout is the reader's own, so the root is
  already known to them.
- **Ranking decides what an agent receives.** A budgeted `--pack` fills in rank
  order, so rank is not presentation: a file ranked below the budget is a file
  the agent never sees. Anchors therefore rank first, and no signal displaces
  them.
- **`buildGraph` is pure and reused.** One Graph per Repo, many Localize calls across task changes.
- **Claims follow evidence.** `benchmarks/` measures historical fix-file recall and estimated context reduction; it does not claim autonomous task completion.
- **No skipped gates.** A Run cannot complete without passing Check evidence and
  an explicit Review; terminal Runs cannot be rewritten.
- **Steps are append-only.** Current Run status is a projection; completed Step
  evidence is inserted once and never rewritten to simulate progress.
- **No outcome, no claim.** Failed, cancelled, and active Runs expose measured
  usage but never display a Savings claim.
- **A Guard self-hash is not authority.** An authoritative Guard decision
  requires the expected manifest hash from outside the candidate branch.
- **Guard gates writes, not reads.** The portable Git gate rejects out-of-scope
  candidate changes. Only a separately documented fail-closed adapter may claim
  to prevent an agent from reading outside its Slice.
- **Checks are evidence, not outcomes.** A zero exit status is Check evidence;
  acceptance-criteria satisfaction remains a separate review decision.
- **Measure the whole loop.** The USP is total tokens per verified task—not the
  size of the initial prompt alone.
- **Admission decides who, Capabilities decide what.** A request handler asks
  `accountCan` or reads a resolved Admission; it never reads an environment
  variable to answer an access question, and it never stores a Capability per
  account.
- **A Tier cannot grant an unreleased Capability.** `CAPABILITY_RELEASE` is
  intersected with the Tier's Capabilities, so a mistake in either can only
  under-grant. Widening access is always an edit to that record, never a side
  effect of adding a Tier.
- **Refusal beats every other rule.** A stored `visitor` Admission overrides the
  allowlist, an active subscription, and self-serve. An absent record means "not
  yet decided" and falls through; the two are never collapsed.
- **Signup barriers gate entry, never use.** The verified-email requirement and
  the account ceiling are evaluated only for an account with no Admission
  record. An admitted account is never re-checked against them, because a
  barrier to creating accounts that is applied on every request is an eviction.
- **Admission fails closed on its own outage.** When the Admission rows cannot be
  read, only the invited-partner allowlist is honoured and self-serve is forced
  closed, because the suspension list is exactly what could not be read.

## Example dialogue

> **Dev:** The dashboard chart is broken — where do I look?
> **Locus:** I anchored that task on the `dashboard` Surface and took its Closure —
> a 10-file Slice. The other 19 files (cohorts, reports, roster) are excluded.
> **Dev:** Could the bug be in a shared helper, though?
> **Locus:** Shared helpers in the Closure are still in the Slice — and `date.ts`
> changed recently, so the Recent signal floated it to the top.
> **Dev:** What if I describe something you don't recognise?
> **Locus:** Then I Widen — no confident Anchor means I return the whole loaded
> Repo rather than pretending a narrow Slice is sufficient. I also show which
> words were not found and offer real Repo terms you can add to the task.
