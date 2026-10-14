# RC4.236 timer-fairness correction — local candidate only

This report supersedes the timer-fairness claims in PITTI_RC4236_ANDROID_RELIABILITY.md and the validation receipt PITTI_RC4236_LOCAL_VALIDATION.json for commit 2123df204a27709a68129bdae7568c9b8b5cae26. That receipt remains historical, not a certificate for the corrected bytes. The new results are recorded in PITTI_RC4236_TIMER_VALIDATION.json.

## Identity and scope

Parent: 2123df204a27709a68129bdae7568c9b8b5cae26; parent tree: 03855a460d1b434fe12d682168acf6505e09c89e. Branch: codex/android-decision-reliability. The unpublished rc4.236 candidate and generation 20261013T1917Z-v313 are retained for this scoped correction. Canonical runtime baseline remains rc4.235 / 309430900c32af7f2ae99b855bdd042aaf166bb7. The existing rc4.236 binding and seal are refreshed for the corrected bytes. No new Production identity or authorization is claimed.

## Root cause and exact correction

app.js:seasonUiYield used Date.now() for its 16 ms scheduling interval. A backward clock correction made elapsed time negative, allowing native continuations without a periodic timer checkpoint. The blocked parent reproduces this both deterministically and in Chromium.

Only that function changes behavior: performance.now() measures elapsed scheduling time. The native path requires a finite, nondecreasing reading and an existing finite checkpoint. A first call, missing/invalid monotonic API, or missing scheduler.yield uses a real timer. Browser native performance.now() is suitable for elapsed intervals in this document; no cross-navigation timestamps are stored. The checkpoint remains ephemeral on the function object. It is not evidence, persistence or authorization state.

The complete affected work loop was checked: seasonRunWork and seasonRenderPassCurrent still use Date.now() for absolute evidence deadlines, which must remain compatible with source timestamps. Their revision, context and freshness rules are unchanged. The render queue remains serialized and uses the corrected yield. No News, business rule, status message, callback guard, evidence or authorization logic changes in this correction.

## Deterministic coverage

season-timer-fairness-regression.mjs extracts actual runtime functions and separates wall and monotonic clocks. Twelve scenarios cover forward/backward wall-clock jumps, native/fallback scheduling, revision cancellation and context replacement. Due task hooks execute and generators close on cancellation. Additional tests cover missing/invalid monotonic clocks, forward-jump evidence expiry, and the timer checkpoint after a long work unit. The blocked parent performs only one timer checkpoint versus six for the corrected function in the backward-clock reproduction. Existing status, acquisition, lifecycle, residual-interaction, game-context, News and release-binding tests also pass.

## Independent browser counterprobe and performance

The browser probe uses real Chromium task queues, separately from the deterministic VM pump. It overrides Date.now only inside the test page, never changes the machine clock, and uses the actual runtime function:

| Case | Due timer during 180 ms loop |
| --- | --- |
| Blocked parent, -60 seconds | No; 43,379 continuations |
| Corrected candidate, -60 seconds | Yes, 16.0 ms |
| Corrected candidate, +60 seconds | Yes, 16.1 ms |
| Corrected candidate, no native scheduler | Yes, 0.1 ms |

A 100 ms synchronous unit prevents timer execution during the unit; the next yield services it at 101.3 ms. Thus 16 ms is a cooperative scheduling target, not a hard response-time bound. Long individual work, background suspension, timer throttling and OS load remain explicit risks. No work-unit splitting or speculative refactor is included.

The existing offline mobile-viewport/CPU4 profile executes 300 real lineup-solver calls on identical synthetic inputs. rc4.235: 7,238.6 ms; corrected candidate: 1,581.8 ms. Maximum heartbeat gap: 108.5 / 41.2 ms; navigation timer: 79.8 / 61.8 ms. A separate same-run comparison against the blocked rc4.236 parent measured 567.8 / 537.2 ms. Every checksum was 52470.00000000028. The difference between runs demonstrates environmental variance; there is no precise Android speedup claim and no evidence of an added scheduling cost in the direct comparison. These probes are newly executed counterchecks, not an external reviewer or physical device acceptance.

## Remaining gate

The final validation receipt binds focused checks, the single full strict run, package verification and tested file hashes. Final Git HEAD/tree are reported after the local commit to avoid self-referential hashes. Exact-commit publication review and explicit authorization remain pending. Physical Android completion, touch navigation, background/resume and source freshness acceptance remain separate. Missing expert provider coverage remains unresolved and fail-closed. No push, PR, deployment, News, Outbox or alert activation.
