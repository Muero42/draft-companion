# rc4.245 local Preview packaging

Reviewed source 8c31f14ab21848206296fc0522cde465b836e594, tree 742572aeb28b4641303c8c4a94c0af76be2c2731. Exact-commit review PASS accepted. Identity v11.8.0-rc4.245; generation 20261024T1048Z-v322; canonical predecessor rc4.244/v321. Runtime changes are exclusively version literals in index.html, app.js, manifest.webmanifest and sw.js; remaining 14 files unchanged. Exact inverse preserves all reviewed Waiver renderer functionality, scoring, ownership, evidence and authorization.

Reuse functional Strict 390/394 plus separate 63/63 and two binding reruns; not a clean full-suite PASS. New packaging evidence is separate: focused release/cache/manifest/binding/seal tests, two fixed-metadata ZIPs from the final commit, full 18-file Git/runtime/extraction parity. No full Strict rerun under explicit packaging scope. Receipts: artifacts/rc4245-preview-preparation-20261024/.

This is Pages/PWA input, not an Android installer. No remote isolation or device acceptance is asserted. Next gate: separately authorized read-only Cloudflare preflight, then separate upload authorization. Existing Production, Previews, untracked artifacts and Watcher remain untouched. Rollback is abandonment of the isolated Preview, never restoration of pre-News-guarded Companion. No News/Outbox/Push activation.
