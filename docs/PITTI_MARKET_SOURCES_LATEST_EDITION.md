# Boone latest-edition local candidate

## Bounded discovery correction — 2026-10-28

Review of commit 89b7f97defbf4cc8b55bbf978b9a177983783490 reproduced a complete older author index suppressing a newer complete edition on a configured news index. The source loop now visits all three existing indexes. Per-position candidates are deduplicated, ordered by edition and limited to two after each merge; old first-arrival entries no longer prevent newer links entering the pool. Existing article/body limits, two-seed limit, complete-edition validation and runtime gates remain unchanged.

Focused synthetic native-Worker cases cover the newer edition on another index with both old candidate slots occupied, invalid newer TE falling back to complete older charts without mixing, and failed news indexes retaining the older complete source. The old discovery assertions that required skipping remaining indexes are replaced by explicit checks that all three bounded indexes are visited; request-bound and negative assertions remain. No new source or exhaustive crawl was added. Current validation/closeout: artifacts/market-discovery-fix-20261028/REPORT.md. Independent final-commit review remains pending.

Resume checkpoint 2026-10-28. Base `9be008114a0da57abdd00709d47b09cd3841c811`, tree `97e905ac47087627691a26f71c0ef7f140acaf51`, branch `codex/p0-advisory-output`. No release/cache change, upload or publication. Existing rc4.247/v324 artifacts remain immutable and do not certify this local derivative.

## Implemented policy

New Boone snapshots explicitly use `LATEST_VERIFIED_REDAFT_EDITION`. Source week/publication/URL remain distinct from evaluation week and last successful check. The latest complete discovered same-season edition is selected; QB uses 1QB, skill positions HALF. Positions must agree on source week and original publication date. Mixed/incomplete editions do not publish mixed records. Previous complete editions can be retained; failed refresh preserves stored data and records a sanitized error separately. Atomic writes validate source records and reject edition/update rollback.

For this new policy `expiresAt:null` means a chart is retained until a verified replacement or failed validity check, not that its source has just been checked. Refresh cadence remains six hours; the UI discloses the last successful check and failed/overdue refresh. Continued use after a failed refresh is the explicitly requested market-chart policy. It is not proof that no newer publication exists. Existing legacy snapshots retain their original TTL until reacquisition. Weekly projections/game context keep their original freshness contracts.

Source, same season, format, chronology, exact name/position mapping, complete positional coverage and comparable editions remain mandatory. Missing numeric cells do not become zeros; ambiguous players receive no value. Existing trade evaluation, ownership, legality, throw-in and drop-value gates remain unchanged. The new regression exercises actual Worker ingestion and runtime evidence/target entry, not artificial trade generation.

Discovery remains bounded to the existing author/news surfaces, at most two candidates per position and two validated seeds. It is not an exhaustive search. Week-1 hardcoded URLs are used only for a Week-1 request; the present candidate also excludes newly discovering Week-1 articles during later weeks. An already verified latest-policy snapshot can survive the week transition. This conservative discovery limitation is explicit, not silently replaced by old Week-1 data.

## PeakedInHighSkool: BLOCKED, disabled

Prior read-only inspection of https://peakedinhighskool.com/fantasy-trade-value-chart/ and https://www.reddit.com/r/fantasyfootball/comments/1xbm8fr/market_adjusted_trade_value_chart_week_7/ established a public Half-PPR/1QB image link, https://imgur.com/a/lzxZhM7 . The provider advertises live spreadsheets/early access and extra league formats through Patreon. No free, permitted, reliably machine-readable source contract was established. No OCR, paywall bypass, purchase, guessed values or activation. `PEAKED_SOURCE_CONTRACT_NOT_VERIFIED` remains active.

Minimal alternative: provider-authorized CSV/JSON or independently checked user-provided transcription, with original source artifact, edition/date, scoring, complete row count and verified player mapping. Keep a separate value scale and namespace; never combine it with Boone by unverified averaging. No exact 10-team-specific adjustment is inferred from general Half-PPR/1QB charts.

Boone reference found in prior source inspection: Yahoo Week-7 chart published 21 October 2026, https://sports.yahoo.com/fantasy/article/2026-trade-value-charts--justin-boones-fantasy-football-tight-end-breakdown-for-week-7-150018094.html . Direct follow-up returned 429; no retry loop. Synthetic fixtures establish code behavior, not successful current Cloudflare acquisition.

## Evidence and closeout

Original revision-6/revision-8 exports from 27 October are still missing locally. Their summaries remain user-reported. Prior terminal runs showed PASS for latest-edition, Boone runtime/discovery/source contract, drop preservation, renderer consistency and trade research. No persisted full Strict result existed at resume; no previous full launch appears in the recorded work. Final new evidence and exact source hashes are retained under `artifacts/market-sources-20261027/`.

The release binding retains original packaged hashes and a reversible exact local patch. Historical release reconstruction is separate from new runtime tests. No authority promotion is implied. Final result and unresolved failures belong in that directory's `FINAL_REPORT.md`. Independent acceptance and any future packaging/publication remain separate gates.
