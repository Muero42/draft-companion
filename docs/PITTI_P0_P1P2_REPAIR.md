# P0 P1/P2 local corrective checkpoint

Date: 2026-10-15. Branch: `codex/p0-advisory-output`.
Parent/base: `0e3608cadbfa4377ead687db29367272b5676ee7`, tree `3b5ed5bc1e161989e6efef175e397ad464a3ce1d`.
Authority: `docs/PITTI_P0_INDEPENDENT_REVIEW_0e3608ca_2026-10-15.md` and the bounded P1/P2 repair authorization. The existing untracked review, design, logs and artifacts are preserved.

## P1: cooperative display-time validation

The original Trade WATCH helper ran up to six complete decisions synchronously after the cooperative target computation, outside its per-unit evidence cache. `seasonTradeAdvisoryWork` now yields before each eligible decision. The unchanged `seasonRunWork` executes at most one advisory decision per cached unit, discards that cache between units and checks revision, context and evidence deadline. The six-attempt / three-card cap and deduplication remain unchanged.

`renderTradeWorkspace` awaits both generation and advisory validation and checks the captured context, revision and original deadline before publishing. No partial card list is written. A context replacement in the promise-resolution continuation is also rejected. Both normal cooperative calls and the remaining direct caller use this route; the latter now awaits completion. No synchronous WATCH scoring remains in the rendering path. Prevalidated HTML is passed internally to the final synchronous DOM assembly.

Original legality, ownership, player identity, game-lock and evidence checks execute in each candidate's decision. As in the existing decision lifecycle, source/roster changes must invalidate the revision or replace context; no evidence cache is retained across a yield. A deadline captured before generation also protects earlier candidates from expiry while later candidates are computed. This does not introduce a new action-admission path.

## P2: truthful empty states

The Waiver renderer separates zero generated comparisons, comparisons lacking critical evidence/legal validity, and evaluated legal comparisons with nonpositive structural utility. Existing WATCH and admitted cards retain their original gates and wording. A mixed shortlist cannot claim that all utilities are nonpositive. Counts describe the stored selection, not an exhaustive market search.

The real FA generator/scorer/renderer in a synthetic current-roster fixture reproduces structural utility **-13**. Before: `KEINE BEURTEILBARE OPTION`. After: `STRATEGIE-HOLD · KEIN POSITIVER NUTZEN`, one legal comparison with utility <= 0. The same generated fixture with utility **+2**, composite **-4.5**, still displays non-executable WATCH. Missing evidence and no comparisons have separate tested headings. No positive score or recommendation is manufactured.

## Reproducible measurements and safety

Run `node tools/season-p0-repair-regression.mjs <new-output-path>` from repository root. It reads the exact parent helper from Git, compares it with the corrected actual renderer, and uses actual trade decisions with 24 relevant plus 1,400 unrelated synthetic evidence records and JSON-backed storage. Fixtures are simulations, not live fantasy advice or Android measurements.

Recorded focused counterprobe (`artifacts/p0-repair-20261015/counterprobe-final.json`):

| Measure | Parent | Corrected |
|---|---:|---:|
| Total local elapsed time | 374.56 ms | 53.27 ms |
| Storage accesses | 576 | 27 |
| JSON parses | 165 | 5 |
| Complete decisions per uninterrupted unit | 3 | at most 1 |
| Largest measured corrected unit | — | 10.29 ms |
| Timer sentinels before publication | 0 in synchronous helper | 3 |

WATCH HTML is byte-identical. Timing varies by host and is recorded rather than used as a flaky speed threshold. Deterministic assertions enforce one decision per unit, task-queue opportunities, reduced parsing, identical output and no stale publication. Tests reject revision/context replacement, ownership/game-lock/identity changes with invalidation, expiry during validation and replacement after promise resolution. Game lock, capacity and wrong ownership also reject advisories directly. A deliberate 30 ms synchronous solver delay confirms that yielding separates candidates but cannot preempt an individual solver call: **no absolute frame-duration bound is claimed**.

Focused tests passed: P0 positive/negative advisory regression; new repair counterprobe; decision engine (45 assertions); residual interaction; cold/warm decision lifecycle; rc4219 adversarial; rc4220 trade model; timer fairness; game-context equivalence. The mixed-result counterprobe first caught an overbroad negative heading in the initial repair; its correction and passing rerun are included.

The original decision, scoring, evidence, authorization, scheduler and queue functions are compared byte-for-byte with the parent by the final audit. Only `app.js` changes among the 18 runtime files. Existing test harness imports are adapted to the renamed work generator without removing assertions. Runtime binding inverse patches and coupled seal/checkpoint metadata are refreshed; they do not authorize installation.

The changed runtime/seal requires one full Strict execution after focused checks and staging the new seal-listed files. Its exact per-entry results are preserved in `artifacts/p0-repair-20261015/strict-results.json`, with the checked final summary and hashes in `final-validation.json`. Those receipts, not an assumed count, are the final execution authority before the corrective commit. The parent evidence remains **347/352 plus successful targeted counterchecks**, not a clean 352/352 run. No historical receipt is rewritten.

## Limits and next gate

This remains a **non-installable local derivative** of rc4.236, generation `20261013T1917Z-v313`; it is not the original preview artifact. No new release/cache identity or artifact is prepared. Android acceptance and unresolved expert rankings remain separate pending gates. The existing synchronous FA advisory helper and the cost of individual lineup solvers remain outside this bounded Trade P1 repair; no general performance claim is made. The shortlist remains capped and is not globally exhaustive.

Next gate: independent exact-commit review of this corrective commit, including P1/P2 counterprobes and the final validation receipt. Only after that review may distinct release/cache identity preparation and a separately authorized Android Preview route be considered. No push, PR, deployment, News activation, Watcher change or transaction occurred.
