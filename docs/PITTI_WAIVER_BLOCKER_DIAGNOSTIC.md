# Waiver blocker diagnostics — local derivative

Base 9aced3bfe850dc8ab6fa6bd41c5b7035e66ed80f. Version/cache unchanged; not the deployed rc4.242 artifact.

Previously, seasonAcquisitionDecision discarded BEFORE/AFTER lineup blockers and returned its generic evidence reason. Additive diagnostic fields now retain the first failed lineup's first bounded blocker, map GAME_CONTEXT_UNAVAILABLE to CURRENT_GAME_CONTEXT_UNRESOLVED, and distinguish earlier legality, ownership and lock gates. Unknown provenance stays UNKNOWN. Existing result fields, evaluation order, scoring, FAAB, WATCH and action admission remain unchanged; regression compares original decision fields against the exact parent function.

Existing season-data export gains waiver. Up to four stored selected comparisons, not every attempted comparison, include Add/Drop IDs, first blocker/status, affected ID/cause and phase. The selection scope and omitted count are explicit. Collection-start context/revision, evidence content, ownership, league and expiry bind the export. Superseded/expired work emits no samples. IDs and codes are bounded allowlists; internal evidence binding is not exported. No credentials or raw source bodies. One binding at collection start and one on export; no new external requests, per-comparison source parsing or rescoring.

Synthetic free-sim -> downs and free-sim -> wr2: valid utility +4; missing unrelated QB game context yields BEFORE_LINEUP / CURRENT_GAME_CONTEXT_UNRESOLVED / player qb. This is instrumentation proof, not a root-cause claim about the user's historical 20 real pairs. Tests include legality-before-lineup, ownership, locks, AFTER_LINEUP, unknown diagnostics, revision/context/source/ownership/expiry, bounded selection and collection/publication wiring.

Validation receipts: artifacts/waiver-blocker-diagnostic-20261021/. Full Strict required once after focused PASS due to material runtime/seal changes. Next gate: independent exact-commit review; obtaining real pair diagnostics requires a later separately authorized Preview. No release, deployment or Watcher action.

Strict first run: 377/382 PASS. Historical JSON parity exposed enumerable diagnostic metadata; metadata is now non-enumerable and exported only through the explicit allowlist. Existing render-diagnostic and rc4222 data-completeness VMs load the two new real dependencies without changing assertions. Two archive-based tests initially omitted untracked new files; scoped staging includes them. Targeted reruns recorded separately; do not claim a clean 382/382 full run.
