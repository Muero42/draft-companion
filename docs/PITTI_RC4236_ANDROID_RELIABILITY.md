# RC4.236 Android reliability: local evidence and limits

Candidate v11.8.0-rc4.236 / generation 20261013T1917Z-v313, branch codex/android-decision-reliability. Parent main 309430900c32af7f2ae99b855bdd042aaf166bb7 (rc4.235). No publication or physical acceptance is implied.

## Proven findings and correction

1. `app.js:seasonUiYield` used a zero-delay timer for every cooperative work step. `seasonRunWork` yields after every generator step; trade enumeration can require about 1,701 such pauses for 6,804 evaluations. Nested timer clamping adds wall time independently of scoring. Native `scheduler.yield()` avoids most timer overhead; a real timer is still used at least after each 16 ms of elapsed scheduling time. A scheduler-only prototype failed the timer/navigation fairness experiment and was rejected. Browsers without that API retain the existing real-timer fallback. Work-unit size and scoring are unchanged.
2. `app.js:refreshSeasonDecisionSources` checked season identity before awaiting `prepareSeasonDecisionEvidence`, but not after it. An old-context preparation completing after context replacement then unnecessarily invalidated the replacement context. The actual acquisition harness reproduces an unwanted render on rc4.235 and no render on this candidate. A final identity check closes this race. Current-context source refresh, live roster refresh, genuine changes and expiry still invalidate normally.
3. `app.js:runSeasonSurface` now describes active FA/Trade computation as pending and non-actionable. The domain renderer still supplies its final HOLD/result; errors retain existing fail-closed clearing. Waiver explains that its final check is pending while Trade runs. No provisional results are authorized and stage ordering is unchanged.

## Reproduction and runtime impact

Offline Chromium, touch viewport 390x844, CPU throttling 4x, 300 identical calls to the actual `tradeBestLineup` DP solver on a synthetic 15-player roster:

| Measurement | rc4.235 | rc4.236 |
| --- | ---: | ---: |
| Wall time ms | 8377 | 623 |
| Result checksum | 52470.00000000028 | 52470.00000000028 |
| Heartbeats | 264 | 34 |
| Maximum heartbeat gap ms | 161.3 | 35.2 |
| Maximum solver unit ms | 8.1 | 6.8 |
| Navigation timer observed at ms | 91.8 | 61.4 |
| Scroll position reached | 500 | 500 |

This measures a scheduling bottleneck in a controlled browser fixture, not complete FA/Trade processing or physical Android latency. It does not prove the original 39.8-second FA pass was hung or that every source invalidation on Android was unnecessary. Raw paired live/source payloads are unavailable, so no semantic-equality shortcut or partial-stage reuse was added.

## Safety and adversarial examination

Revision, league/context identity, evidence deadlines, source freshness and cancellation checks before/after each `seasonReadUnit` remain byte-identical. No work cache crosses yields. rc4.235 semantic game-context equivalence, rc4.231 render queue and rc4.234 bootstrap diagnostics remain unchanged. News Bridge and all business rules remain unchanged. No source failure or expiry becomes actionable. Timer fallback remains an actual task, not a microtask loop. A native continuation cannot be cancelled directly; the existing work guard aborts on continuation. Single-unit CPU stalls and background browser suspension remain possible.

Only app.js has behavioral runtime changes. index.html, manifest.webmanifest and sw.js change the release identity only; the other 14 runtime files are byte-identical to main. Coupled authority/binding fixtures explicitly reconstruct the complete prior runtime and authority; the integrity seal binds the new files. Historical Production/device receipts remain historical and do not certify this candidate.

`FILTER_NOT_HONORED` remains an independent fail-closed provider-contract rejection (`season-decision-engine-v1.mjs:individualPayloadReason`). No raw response proves a safe parser correction, so no provider retry/acquisition, invented coverage or provider relaxation was performed.

## Verification and next gate

Focused lifecycle, asynchronous acquisition/context replacement, truthful loading/domain HOLD, native/fallback fairness, residual interaction, game refresh and binding regressions precede the single full strict run. Exact final results and package identity belong to the validation receipt created after that run. Android remains unverified. Next gate: review the tested local candidate and obtain explicit publication authorization. After authorized publication, physically test loading, navigation Waiver -> Trades -> Waiver, refresh, expiry and context switches. Do not activate News, Outbox or alerts.
