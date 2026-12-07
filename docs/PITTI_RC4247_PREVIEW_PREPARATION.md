# rc4.247 local Preview packaging

Reviewed source d6f8b152009353c4ec1a2ac712c04cac7148de09, tree 2b24804d06d6165557f79fee4dd3d437bc64f08d. Same-session EXACT_COMMIT_PASS, not separately staffed review. Identity v11.8.0-rc4.247; generation 20261026T0651Z-v324; canonical predecessor rc4.246/v323. Runtime changes exclusively version literals in index.html, app.js, manifest.webmanifest and sw.js; other14 files unchanged. Exact inverse preserves the reviewed drop-selection diagnostic and all scoring/ownership/evidence/action gates.

Functional evidence reused: 400/406 Strict plus five targeted rechecks PASS; 7/7 focused and five review counterprobes PASS (not a clean 406/406 full run) on the reviewed source. No new full suite for release/cache-only packaging. Packaging evidence: focused release/cache/manifest/binding/seal checks, two fixed-metadata ZIPs from the final commit and full18-file Git/runtime/extraction parity. Receipts: artifacts/rc4247-preview-preparation-20261026/.

Pages/PWA input, not Android installer. No cloud isolation or physical acceptance asserted. Next gate: separately authorized read-only Cloudflare preflight, followed by separate upload permission. Existing artifacts and untracked files preserved. No Production, Watcher or News change. Abandon the isolated candidate if rejected; do not overwrite earlier preview artifacts.
