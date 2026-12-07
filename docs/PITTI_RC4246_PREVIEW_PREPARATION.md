# rc4.246 local Preview packaging

Reviewed source 8a2248011aa241891961acd51b0028d0a5e4958d, tree d1e03ed41dce6a99063d7e17beb36919bb7ce9c6. Same-session EXACT_COMMIT_PASS, not separately staffed review. Identity v11.8.0-rc4.246; generation 20261025T1658Z-v323; canonical predecessor rc4.245/v322. Runtime changes exclusively version literals in index.html, app.js, manifest.webmanifest and sw.js; other14 files unchanged. Exact inverse preserves the reviewed BYE conflict/equivalence fix and all scoring/ownership/evidence/action gates.

Functional evidence reused: 401/401 Strict and 9/9 focused on the reviewed source. No new full suite for release/cache-only packaging. Packaging evidence: focused release/cache/manifest/binding/seal checks, two fixed-metadata ZIPs from the final commit and full18-file Git/runtime/extraction parity. Receipts: artifacts/rc4246-preview-preparation-20261025/.

Pages/PWA input, not Android installer. No cloud isolation or physical acceptance asserted. Next gate: separately authorized read-only Cloudflare preflight, followed by separate upload permission. Existing artifacts and untracked files preserved. No Production, Watcher or News change. Abandon the isolated candidate if rejected; do not overwrite earlier preview artifacts.

Precommit validation: 15/15 focused packaging and relevant regression commands PASS. Reviewed functional runtime retained exactly except version substitutions in the four named files. Two archive receipts and final SHA-256 will be recorded from the final packaging commit in the artifact directory; no earlier ZIP receipt applies to this candidate.
