# rc4.250 local functional candidate

Version v11.8.0-rc4.250. Generation 20261105T1055Z-v327. Source parent ef0fd8450f66b8415ae99eac721bf4f495c8080c, tree 579a21b90aca0c291ec2c35d73dcf90f62b75c17. Release Contract v2 requires one coherent candidate identity for functional runtime changes. The prior tracked candidate is rc4.249/v326, so the next unused identities are rc4.250/v327.

This candidate includes QB availability semantics, the local waiver research selection invalidation and the opponent FAAB presentation repair. The existing rc4.249 deployment is exclusively commit 1c9743faaff671cfdc349e9bf94ba9798d7edd22 at https://49d5688b.draft-companion.pages.dev. Historical inverse adapters support old regression expectations only. The new release binding checks current runtime hashes directly and records the deployed hashes separately.

PITTI policy distinguishes roster activity, weekly startability and conditional fantasy acquisition. The directory preserves status, active and injury_status. Explicit null, absence, empty strings and UNKNOWN remain distinguishable. Active with explicit null injury and active=true allows NO_KNOWN_AVAILABILITY_BLOCK. The documented provider shape with omitted active, Active status and explicit null is also accepted conditionally. No-play status or active=false wins. Missing, unsupported and contradictory evidence fails closed. Questionable, Doubtful and Probable remain uncertain. Locks, Bye and live-source freshness still apply. This stricter availability policy is scoped to QBs.

Provider references checked 2026-11-05: https://docs.sleeper.com/#fetch-all-players and https://support.sleeper.com/en/articles/3570017-injury-statuses-and-ir-eligibility. Operational eligibility is PITTI policy and does not guarantee game participation.

Validation: 23/23 focused scripts PASS, including 14 availability cases through actual transformation, eligibility and rendering, Worker field preservation, non-QB/lock/Bye/reserve checks, prior waiver/FAAB repairs and release contracts. Logs are retained under artifacts/availability-rc4250-20261105/. FULL_STRICT_REVALIDATION_REQUIRED. A current feasibility probe failed to create temporary .git/config with permission denied, matching the known sandbox restriction. The historic Strict result remains 416/421 with separate targeted follow-ups. No complete Strict PASS is claimed.

Next gate is independent exact-commit review in a new unforked context. Actual Hurts source ID/status and Windows acceptance are unverified. Publication, packaging upload and deployment are not authorized.
