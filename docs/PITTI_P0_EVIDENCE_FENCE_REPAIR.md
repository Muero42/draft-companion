# P0 WATCH evidence publication fence

Date: 2026-10-15. Branch: `codex/p0-advisory-output`.
Base: `2cf863a7f4b1739df070fb2fc6776908b5a4a241`, tree `3afaa04cc8680dd1e4b58524eec3a6e87a3fec07`.
Authority: bounded repair authorization and `PITTI_P0_P1P2_REVIEW_2cf863a7_2026-10-15.md`.

## Root cause and correction

The projection-stage and final Weekly snapshot writes preceded ranking/game awaits. Revision invalidation occurred only after those awaits. A Trade advisory retained before an intervening write could therefore be published under unchanged context/revision despite now missing evidence.

Both production writes now call the existing synchronous `queueSeasonRerender(false,'weekly')` immediately before `api.atomicWrite`. This increments revision and clears Trade, Waiver and the other dependent decision surfaces before replacement bytes become observable. The existing queued runner yields before consuming data; the synchronous writer completes or throws before that continuation can run. The late redundant success-path invalidation is removed. Failure recovery remains bounded by the existing catch/queue behavior; failed writes retain the prior atomic snapshot and do not authorize a transaction.

This is the linearization boundary: invalidate/clear -> synchronous atomic persistence -> returned authoritative snapshot -> cooperative consumers. Both intermediate projection publication and final publication are covered, including quota fallback. Existing queued/running semantics coalesce pending work; no polling, delay or new scheduler is introduced.

Trade generation and final WATCH publication additionally bind the exact decoded Weekly snapshot contents, checked after target generation and immediately before synchronous DOM assembly, alongside the original context, revision and deadline. Snapshot IDs alone are insufficient because both builds can share a millisecond timestamp. A same-ID content replacement or an otherwise unnotified write cannot publish old work. This bounded serialization occurs at the three surface boundaries, not inside each scoring operation; it does not reuse evidence across yields. Original per-candidate validation and all action-admission functions remain unchanged.

Synchronous Waiver validation cannot interleave with a same-thread atomic write; existing displayed Waiver results are cleared by the same pre-write fence. Existing P2 headings and negative utility handling are unchanged. Context/ownership replacement and expiry continue to use the established lifecycle guards.

## Reproduction and tests

`tools/season-p0-evidence-fence-regression.mjs` loads the exact parent's renderer for the before case and the corrected renderer for the after case. Actual Weekly validators, chronology checks, atomic writer, evidence consumer and Trade decisions operate on synthetic source rows/storage. Same-ID replacement after the first card: parent publishes **one stale WATCH**; corrected code rejects publication with **zero stale cards**. Original review files are preserved.

Additional assertions cover actual synchronous queue clearing, repeated writes, two overlapping consumers, missing/conflicting/expired per-player evidence, recovery to valid WATCH, and replacement in the final promise continuation. Both production write sites are structurally checked. Existing producer quota regressions now assert invalidation before each atomic write. Their old one-rerender assertion failed as expected: these intentionally incomplete lane fixtures produce two pre-write fences plus their existing degraded-recovery notification (three); all original persisted-byte/status assertions remain.

The P1/P2 regression still passes: utility -13 remains strategy-HOLD, +2 structural/-4.5 composite remains non-executable WATCH, one decision per work unit, cancellation under context/revision/ownership/game-lock/identity/expiry, and identical advisory HTML. Recorded synthetic benchmark in `artifacts/p0-evidence-fence-20261015/performance.json`: old synchronous helper 380.19 ms versus cooperative 44.96 ms total, largest decision unit 10.59 ms. This fixture stores its large evidence set in the legacy lane; these numbers do not benchmark a large Weekly snapshot's added serialization or Android.

Focused evidence includes original P0 advisory tests, producer persistence/quota/retry tests, decision engine, cold/warm lifecycle, residual interaction, timer fairness and game-context equivalence. Exact execution logs, the new counterprobe, the required single full Strict result and final hashes are retained under `artifacts/p0-evidence-fence-20261015/`. `final-validation.json` records the actual full-run result before commit; no historical receipt is overwritten or reinterpreted.

## Scope and remaining gates

Only `app.js` changes among the runtime manifest files; regression/report/checkpoint/seal/inverse-binding changes are coupled local maintenance. Original acquisition payloads, source acceptance, identity/legality, utility/scoring, News, action admission and transactions are unchanged. The timing of invalidation is intentionally changed.

Residual risks: individual synchronous solver steps and exact-snapshot serialization are not preemptible; no universal frame-time bound is claimed. Existing FA advisory cost remains outside this repair. No live roster recommendation or physical Android acceptance is inferred from simulated fixtures. Expert rankings remain unresolved/fail-closed.

The candidate remains a non-installable rc4.236/v313 local derivative. No release identity or artifact is prepared. Next gate: independent exact-commit review of this evidence-fence correction, especially same-ID replacement, write failure and overlapping publication. No push, PR, deployment, Watcher change, credential change or News activation is authorized or performed.
