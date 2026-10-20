# rc4.240 local Preview packaging

Reviewed source 82e2e602412d041ab96e06e9cee216a54b88f589, tree c922e4f49e95ed1957811a89dc8a0e2a529fc0eb. Identity v11.8.0-rc4.240; generation 20261020T0645Z-v317. Canonical predecessor rc4.239/v316; no local identity collision found. Scope: version literals only in index.html, app.js, manifest.webmanifest, sw.js; other 14 runtime files unchanged. Binding regression proves exact reverse to source. Trade diagnostics, scoring, ownership, evidence and authorization remain unchanged.

Product priority is recorded unchanged in docs/PITTI_USER_PRIORITY_RESEARCH_UTILITY_2026-10-20.md and referenced from current handoff metadata. No new product behavior is implemented by packaging.

Required validation: focused release/cache/manifest/guardrail/diagnostic tests, one final Strict run for changed sealed runtime, two independent fixed-metadata ZIPs from final commit, all canonical runtime/extracted files matching Git blobs. Actual receipts and full diff: artifacts/rc4240-preview-preparation-20261020/. Historical source 367/367 is separate from new packaging evidence. Artifact is Pages/PWA input, not an Android installer.

Next gate: current read-only Cloudflare isolation preflight, then separately authorized isolated upload if safe. Proposed target draft-companion / rc4240-android-acceptance-<packaging-short-head>. No target availability or remote isolation is asserted here. Preserve Production and earlier Previews. Rollback is abandonment of the isolated test Preview, never restoration of a pre-News-guarded Companion. No News/Outbox/Push activation. Device acceptance remains PENDING; bounded diagnostic samples do not reconstruct the historical four calls or prove supported Trade suggestions.
