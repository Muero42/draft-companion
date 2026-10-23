# P0 Renderer Decision Consistency

Base: 061573f5df21553755d00919dec14d79d11fc61b. Local functional derivative, no new release/cache identity or publication.

Root cause: renderer consumed only the new structural decision's non-HOLD flag but presented old action, composite score, horizons and reason. Current scoring now produces a bounded local shortlist (maximum 20 stored pairs) once per render. It is separate from lastPostDraftPairs, which remains historical diagnostic input. Positive list cards, summaries, empty state and advisory/research cards consume that same current shortlist. Advisory rendering reuses the fresh structural result rather than recalculating it. Context/revision/deadline are checked before main publication. Standalone advisory calls refresh their own shortlist. Existing detail/QB paths already call the authoritative acquisition function and filter HOLD. No scoring, retention, ownership, lock or capacity rules changed.

The review reproduction is covered by season-waiver-render-consistency-regression: stored CLEAR ADD/utility10/score4, fresh structural WATCH/utility1/composite HOLD/score-5 produces no CLEAR ADD, ACTIONABLE or old score. A current, explicitly non-executable P0 WATCH advisory may still show +1 with HOLD, as the existing product contract permits. Missing/expired/negative long-term evidence blocks positive cards; research remains available where permitted. Valid positive comparison and recovery still render. Revision replacement during market presentation clears the surface. One full scoring invocation per pair is asserted.

Existing P0 positive-advisory fixture now supplies a genuinely current nonpositive composite (FA weekly7 versus drop5, panel ranks200 versus1); original assertions retained. Test VM loaders add actual scoring/current-shortlist dependencies. No fabricated provider facts: all fixture values are labelled simulations.

Eight focused checks PASS before the one required Strict run: renderer consistency, value gate, P0 advisory/repair, Waiver diagnostics, lifecycle, release binding and guardrail/seal. Final full-run result and exact commit identities are recorded separately under artifacts/renderer-consistency-20261023; no historical full PASS is transferred to this derivative.

Remaining limits: bounded synchronous shortlist refresh is not an Android latency guarantee; no new performance project. Physical Android and independent exact-commit acceptance remain pending. Older rc4.243 ZIPs remain unchanged and cannot package this derivative. Next gate is independent exact-commit review, not publication.

Final validation: 8/8 focused PASS and one complete Strict run 389/389 PASS (exit 0). No strict rerun. Exact final Git identity and committed-blob receipt are in artifacts/renderer-consistency-20261023/FINAL_RECEIPT.json.
