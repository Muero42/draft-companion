# P0 advisory output — local engineering checkpoint

Date: 2026-10-14. Branch: `codex/p0-advisory-output`.
Base/parent: `a83f7a8d43fb22ac813be8a67d27daf7be69e226`, tree `7c1cb7177c77318e116c8bd1b9dfca13e66eab3c`.

## Scope and identity

This is a LOCAL DEVELOPMENT DERIVATIVE, NOT an installable release and NOT the rc4.236 Android preview artifact. The original branch/commit and preview are preserved. Runtime version/cache identity and generation remain rc4.236 / `20261013T1917Z-v313` deliberately: no publication or replacement artifact is prepared. A distinct release/cache identity is required before any future package may be installed or deployed. Existing release-binding hashes and exact inverse patches bind the local changed bytes without pretending they equal the old preview. Production/device status is not promoted.

Design authority: local review `PITTI_EVIDENCE_UTILITY_DESIGN_REVIEW_2026-10-14.md`; its existing untracked copy is preserved. P0 changes only presentation/retention of already evaluated candidates. No acquisition, discovery expansion, expert-panel adaptation, News logic, scoring formula or authorization threshold changes.

## Root cause and observed difference

Previously `seasonTradeOfferWork` retained only `decision.actionable` offers. Fully evaluated, positive-utility packages with `ACCEPTANCE_UNSUPPORTED` were invisible outside the diagnostic funnel. Waiver filtered all HOLD pairs, including positive structural utility suppressed by the additional composite score.

Trades now retain at most three suppressed positive packages per existing target, separate from admitted offers. The visible board deduplicates and revalidates at most six such packages and shows at most three as WATCH. It explicitly gives the PITTI utility index, opponent weekly delta, missing plausibility condition, source/expiry, next trigger and **Freigabe: HOLD · nicht ausführbar**. No probability or send control is added. Every displayed package must still return `ACCEPTANCE_UNSUPPORTED` after the original decision function rechecks it.

Waiver shows at most three existing HOLD pairs only when their recorded reason is `NON_POSITIVE_COMPOSITE_SCORE`, their structural utility was positive, and current revalidation still confirms legal positive utility, relevance and current projections. These are comparisons, not ADD/DROP instructions or bids. Missing critical evidence does not produce a substitute score. Pair state and action are not modified.

Both views distinguish no generated comparison from evaluated/rejected comparisons. Waiver identifies the retained shortlist rather than claiming an exhaustive search. Trade reports evaluations and fully scored packages separately. Evidence, advisory utility and authorization are explicit separate fields in each new card. Aggregate availability is not represented as individual expert coverage.

## Safety and lifecycle

- Original `seasonTradeDecision`, `seasonAcquisitionDecision`, `seasonLegalDrop`, source validators and action-admission logic are unchanged.
- Advisory player IDs must be unique and present with matching position in the current player directory. Original authority/roster, active status, ownership, capacity, sole QB/TE and game-lock checks still execute.
- Original context-object binding rejects a prior context's retained results. Display-time reevaluation uses fresh original evidence gates; expired/conflicting/missing evidence suppresses advisory cards. Existing revision queue and expiry invalidation still clear the surfaces.
- New output never enters admitted offers, FA actions, FAAB calculation or any transaction path. No buttons/links execute actions. Source text and names are escaped.
- News, source acquisition, existing rc4.236 timer fairness, and game-context equivalence are unchanged.
- A bounded additional revalidation cost exists: up to six trades and three FA comparisons. No Android latency claim is made. Existing scoring units remain synchronous; this is not a performance project.

## Reproduced verification

`tools/season-p0-advisory-regression.mjs` uses the actual existing decision functions and actual trade generator with synthetic provider records and live-roster-shaped fixtures. A simulated Josh Downs package against an opponent WR has positive PITTI utility and insufficient opponent plausibility. It is excluded from admitted offers, retained separately, and rendered by the real trade workspace as WATCH/HOLD with no execution control. Stale evidence, conflicting projection, context replacement, wrong directory position and stale ownership suppress it. The FA fixture exercises the real structural decision and real Waiver renderer with an explicitly simulated composite-HOLD pair; it does not claim to reproduce a current real user's composite score. IR and owned-FA cases cannot surface. Empty generator wording is checked separately from evaluated trade wording.

Focused tests: P0 regression; decision engine (45 assertions); residual interaction (12,000 discovery rows / 2,400 FA scores / 6,804 trade package checks); cold/warm lifecycle; rc4219 adversarial; timer fairness; exact runtime/authority binding; guardrail. Historical VM fixtures load the new presentation helpers when present, preserving old-parent reproduction. No assertion was removed or weakened.

Validation receipts and simulated visible HTML are written under `artifacts/p0-advisory-20261014/`. Full Strict is required once because actual runtime and sealed release bindings changed; it is not a repetition of the old candidate audit. Final result and committed HEAD/tree are reported after execution, avoiding self-referential hashes. The historical rc4.236 PASS receipt does not certify this derivative.

Final validation: the single full run covered 352 entries and initially passed 347. Five failing entries represented four distinct checks: the cloud-foundation test appears twice and was blocked by sandbox Git writes; the rc4220 renderer fixture omitted the new helper; rc4229/rc4230 no-Git package fixtures could not copy newly created seal-listed files before they were staged. The helper was loaded without changing assertions, files were explicitly staged, and all four checks subsequently passed individually (cloud test with sandbox permission, 63 cases). Thus all 352 entries have passing coverage after targeted counterchecks, not a claimed clean second full-suite run. Runtime code did not change during these counterchecks. Original failing logs are retained.

## Remaining limits and gate

No live roster capture or Android acceptance. No new expert coverage, missing valuation remedy, future-week discovery or ROS model. Zero eligible advisory candidates remains possible and must remain truthful. Existing limited discovery and capped shortlist are unchanged. No automatic transactions or publication authority.

Next gate: independent exact-commit P0 review; then separately authorize release-identity/cache preparation and any publication/device route. This local commit alone is not deployment permission. Existing reports/logs/artifacts remain untouched; new review files only are added for this package.
