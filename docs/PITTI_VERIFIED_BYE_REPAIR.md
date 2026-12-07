# Verified BYE — local repair checkpoint, 2026-10-25

Base: ec1cc29fea2e6da9a02cd43a890835a67535950c (rc4.245/v322). Local functional derivative, not the published rc4.245 artifact. Independent review and a separately authorized release remain required.

## Cause and bounded correction

The existing ESPN scoreboard endpoint returned HTTP 200 with season 2026, type 2, week 7, 14 events and explicit week.teamsOnBye: BUF/id2, LAC/id24, WSH/id28, JAX/id30. Existing normalization discarded this field. No new provider or extra production request is introduced.

Worker forwards only team ID and abbreviation from explicit week.teamsOnBye after existing season/type/week checks. The snapshot accepts bye records only alongside a valid full event snapshot, unique canonical teams, distinct provider team IDs, no game/bye overlap and complete 32-team coverage. BYE carries season/week/source/retrieval/expiry identity and is revalidated when consumed. Absent, partial, duplicate, conflicting, wrong-week or stale information is never inferred to be a bye.

The existing eligibility function treats verified BYE as not startable this week without poisoning the entire active-roster lineup. No provider points or ROS values are fabricated. Roster health and contextual text distinguish a confirmed bye; a BYE badge is shown. Existing lineup optimization, scoring, ownership, locks, capacity, Drop Value Preservation and action admission functions remain unchanged.

## Evidence and tests

Focused synthetic regression covers explicit BYE, aliases, absent metadata, incomplete/duplicate/conflicting coverage, source/week/season/expiry mutation, real Worker site/CDN routes, real acquisition recovery (+4), negative utility, IR/ownership/lock/wrong-week/expiry rejection. Site response shape was observed live; CDN propagation is a deterministic simulation, not a new live CDN validation.

Binding stores exact inverse runtime patches and current blob hashes, retaining reconstruction of the immutable reviewed parent. Historical display parity assertions use that inverse; assertions are retained. Final command receipts are recorded in artifacts/verified-bye-repair-20261025.

Final validation: 8/8 initial focused commands PASS; Drop Value Preservation additionally PASS (21 checks); isolated display counterprobe PASS (verified BYE does not fabricate a zero projection). One complete Strict run: **397/399 PASS**, not a clean 399/399. Two test-contract failures were causally identified and corrected without subsequent runtime changes:
- rc4230 acquisition contract compared the whole Worker literally to its historical source. It now applies the exact, blob-bound BYE inverse before the same equality assertion. All expert/acquisition/request-loop assertions remain intact; focused rerun PASS.
- Trade status test bypassed the real source validator by directly mocking status BYE, assuming BYE could never be supported. It now passes the same untrusted claim through the actual context API before eligibility and still asserts GAME_CONTEXT_UNAVAILABLE. Malformed snapshot rejection, original decision comparisons, ownership, counters and revision assertions remain. Verified positive BYE is separately covered in the new regression; focused rerun PASS.

Final focused command set 5/5 PASS includes both corrected tests, verified-BYE regression, rc4245 binding (18 runtime blobs plus exact parent reconstruction) and guardrails. Seal includes 353 files. No second full suite. This is split evidence, not a clean final all-PASS Strict run. Source remains a local derivative; the original rc4.245 deployment/ZIP receipts must not be attributed to these bytes.

## Limits

The four exported Waiver examples establish the first Antonio Williams blocker only; they do not establish all twenty outcomes. Additional evidence or long-term-value gates may still HOLD. Real PC/Android outcomes after this change remain untested. Old local cached snapshots have no bye metadata and stay unavailable until a normal evidence refresh. Existing 13-16-game completeness policy is preserved. Production, published ZIPs, release/cache identity and Watcher remain unchanged.
