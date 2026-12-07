# rc4.248 local Preview packaging

Reviewed source 45354c955de9be4ef81791d87b3b7d6d9ba262a8, tree fb3098246a5ea065a1ab3cef432326cd37fc110d; REVIEW_PASS artifacts/market-review-45354c95-20261028/REVIEW.md (same-session independent path review, not separately staffed). Identity v11.8.0-rc4.248; generation 20261028T1719Z-v325; predecessor rc4.247/v324. Runtime diff is limited to version literals in index.html, app.js, manifest.webmanifest and sw.js; all other 14 runtime files unchanged. Exact inverse preserves the Boone fix and scoring/ownership/evidence/action rules.

Functional evidence reused: 411/411 Strict PASS, exact reviewed-source byte binding verified. New focused packaging/cache/manifest/binding/seal checks and two independent deterministic ZIP builds from the final packaging commit are required. See artifacts/rc4248-preview-preparation-20261028/FINAL_REPORT.md for actual results and hashes. No full Strict rerun for release-only substitutions.

Pages/PWA input, not an Android installer. No cloud isolation or device acceptance asserted. Production and prior preview artifacts remain unchanged. PeakedInHighSkool remains disabled. Next gate: separately authorized read-only Cloudflare preflight; upload requires separate permission.
