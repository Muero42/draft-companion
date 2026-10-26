# Local drop-selection diagnostic — 2026-10-25

Functional base: f249d3ae470bd798ab45800adc891f1ce705da39 (rc4.246).
Local derivative only; deployed Preview and release archives remain unchanged.

The existing four-pair export could not explain why a particular HOLD drop won
against other drops. During the existing FA scan, record the winner, runner-up,
best non-HOLD and best HOLD comparison, action/utility/score/capital order and
the deciding comparator key. Record counts of evaluated/structurally excluded
drops and existing blocker reasons. Capture comparable market values from the
already performed retention check, with source/edition and delta.

No extra scoring or source request. Decision comparator and candidate membership
are unchanged. Records are non-enumerable metadata on the selected pair. Only
four pair samples are exported through the existing revision/context/ownership/
expiry binding. The scan remains capped at 160 FAs, each summary has at most four
comparison records. No provider payloads, credentials or headers are included.

This explains a future fresh calculation, not the historical Love samples.
Absent provenance stays null/UNKNOWN. Positive alternatives outrank HOLD;
HOLD research metadata never grants a transaction or alters rendering.

Regression covers exact parent decision parity, unchanged scoring-call count,
action/utility/score/tie selection, bounded samples and mid-run invalidation.
Existing real decision and stale-export regressions remain required. Final
test results and commit identity are recorded in
artifacts/drop-selection-diagnostic-20261025/.

Next gate after local completion: independent exact-commit review. No publication
or new package authorized by this diagnostic change.
