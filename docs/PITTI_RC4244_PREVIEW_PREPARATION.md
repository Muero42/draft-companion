# rc4.244 local Preview packaging

Reviewed source 6af956fa040f6fe529e96f0b84c52b3acaf44854, tree 37a398c340313e6d3e1ba033d1dbebf06e5f111f. Exact-commit review PASS accepted. Identity v11.8.0-rc4.244; generation 20261023T1800Z-v321; canonical predecessor rc4.243/v320. Runtime changes are exclusively version literals in index.html, app.js, manifest.webmanifest and sw.js; remaining 14 files unchanged. Exact inverse preserves all reviewed Waiver renderer functionality, scoring, ownership, evidence and authorization.

Reuse 8/8 focused and Strict 387/389 plus separate 63/63 sandbox retry; not a clean full-suite PASS. New packaging evidence is separate: focused release/cache/manifest/binding/seal tests, two fixed-metadata ZIPs from the final commit, full 18-file Git/runtime/extraction parity. No full Strict rerun under explicit packaging scope. Receipts: artifacts/rc4244-preview-preparation-20261023/.

This is Pages/PWA input, not an Android installer. No remote isolation or device acceptance is asserted. Next gate: separately authorized read-only Cloudflare preflight, then separate upload authorization. Existing Production, Previews, untracked artifacts and Watcher remain untouched. Rollback is abandonment of the isolated Preview, never restoration of pre-News-guarded Companion. No News/Outbox/Push activation.
