# Quality, compatibility and acceptance

Quality is release gating, not aspirational polish. Record exact test environment, build digest, toolchain versions, fixture digest and result. Proposed targets below must be qualified; do not claim performance or support before evidence.

## Agent-accessible verification is mandatory

[HARNESS.md](HARNESS.md) is the normative proposed test architecture. Every in-scope customer action maps to a catalog entry, scenario, tested outcomes and reproducible evidence. The same application handlers execute in pure headless, simulated integration, real browser and installed-package contexts; do not conflate these proof levels. Required gates include discovery/coverage drift, model-based generative journeys, deterministic fault-schedule replay, long-duration stress, GUI-to-command parity and checkout simulation plus Stripe test-mode end-to-end qualification. Continuous seeded runs are configurable; finite test results never prove every possible journey. No release may claim a blocked, skipped or mock-only mandatory live check passed.

## Test layers

| Component | Required verification |
| --- | --- |
| Schema/contracts | Positive and negative fixtures; unknown version/field, missing assets, invalid numbers, duplicate IDs, canonical hashes, portable round-trip |
| Core | Pure reducer unit/property-based tests; same input/commands = same canonical result; transform order, crop/resize, text wrap, locks, reorder, undo/redo, revision and replay |
| Storage | Browser integration on real IDB; compare-and-set conflict, transaction abort, duplicate request, worker termination before/after commit, missing/corrupt blobs, quota, interrupted migration, backup import |
| Intake | Context menu, opted-in hold, toolbar, paste/drop/file, both slot commands, foreground/background/open-if-absent, occupied slots, cancel, rejected access, offline, inaccessible images, window closed |
| Font handling | Valid and malformed TTF/OTF/WOFF/WOFF2 (qualified subset), duplicates, families/weights, reload/offline, missing/deleted font references, import/export rights warnings, font-load readiness |
| Render | Golden tests for source crop, transform/flip/rotation, alpha compositing, Unicode text/font faces, alignment, pixel boundaries, gradients, DPI/scaling, EXIF orientation, ICC handling |
| Export | Decode produced PNG/JPEG/WebP, dimensions/mime, alpha/matte, actual bytes, explicit fit/quality, deterministic profile, failure/cancel, overwrite safeguards, metadata strip |
| Redaction | Mask geometry at fractional coordinates, output scaling/rotation/crop, overlapping content/layers, alpha and matte, masks last, source metadata canaries, archival warning, output sniff/decoded pixel inspection |
| Entitlements | Free no network, invalid/license offline/downgrade/refund, no basic feature paywalls, project portability and no data loss, reviewer flow |
| UI/a11y | Keyboard-only operating and editing, focus return, ARIA labels, screen reader, zoom, keyboard rebind, contrast, reduced motion, no accidental destructive action |
| Security | Dependency audit/SBOM, static scan package CSP/remote code/external resources, message/permission negative tests, malformed files, archive bomb/traversal, resource limits, no unexpected traffic |

## Golden rendering and deterministic conformance

Reference fixtures include tiny hand-calculated pixel grids, multiple image layers, transformed text, local font bytes, alpha PNG, oriented JPEG, crop with negative position, redaction containing synthetic secret, high-DPI capture. Compare canonical state SHA-256 across runtime adapters. Record pixel digest + encoded bytes only for qualified reference renderer/encoder profile; browser preview tests may use documented tolerance and platform-specific baseline. Golden changes require reviewer explanation, new digest and compatibility notes; never regenerate baselines to conceal regression. Keep exact font/asset license and origin notices for synthetic test files. End-to-end tests compare actual downloaded file (or user-visible generated blob) rather than checking only button clicks.

## Support matrix

Initial target: current tested Chrome stable on Windows 11, mainstream Linux X11 and Wayland (include KDE/Garuda representative configuration), and macOS if qualified. ChromeOS global command unavailable according to official docs; other browser behavior is unpromised. Document minimum supported Chrome version after spikes (offscreen/media lifecycle capability), architecture (x64/ARM if tested), supported formats and feature deviations. Test Chrome stable and next/beta during release qualification; Edge/Chromium derivatives/Firefox are future validation, not automatic support. Cover monitor vs window choice, multi-display/mixed DPI, scaled desktops, browser minimized and another application focused, shortcut conflicts/remapping/disabled, browser process terminated, restricted internal pages, private windows and DRM limitations. If unsupported, degrade transparently to visible tab/file workflows.

## Proposed performance/resource budgets (qualification targets, not promises)

Measure on mid-range reference laptop with 8 GiB RAM, integrated GPU and specified OS/Chrome; also run lower-resource stress profile.
- Full workspace cold interactive ≤ 2 s for empty state; p95 pointer interaction ≤ 50 ms under representative 1080p composition; no UI freeze > 200 ms due to decode/export; show progress for jobs > 500 ms.
- Under reference 1080p 5-layer project: normal PNG/WebP export ≤ 3 s p95 after decode/font ready. Benchmark separately at 4K and 20 layers; disclose verified impact rather than silently lower quality.
- Initial guardrails: proposed imported file max 50 MiB, decoded asset max 32 megapixels, max canvas 8192 per dimension / 32 MP, decoded working-set budget 256 MiB per job, two concurrent processing jobs, bounded font and archive sizes (proposed 10 MiB per font, 200 MiB archive uncompressed). Adjust based on qualification and document caps. Device memory/per-job limits apply equally free and premium, not monetization. Validate worst-case allocation accounting; no intentional large-image allocations prior to header/limit checks. Bound job time and cancellation latency.
- MV3 idle worker not pinned awake; no persistent capture or polling. Idle memory/CPU measured, not marketed without evidence.
- Storage estimate and configurable capacity warnings; bounded transient pending intake and GC. No silent deletion under quota; prompt recovery/backup.

## CI and reproducible release gates

On each change: format/lint/typecheck, forbidden dependency boundaries, schema drift detection, unit/property tests, build package, secret scan, dependency and license audit, deterministic fixture checks. On PR: integration with unpacked extension, targeted E2E, accessibility automated and manual checks for changed flow, package diff. Release candidate: clean pinned install/build, generate SBOM and SHA-256 digest, exact manifest permissions audit, manual OS/Chrome capture matrix, network log audit for offline/default use, reviewer package instructions, verify migration from prior stable, fault injection, redaction release signoff. Repeat build from identical source/toolchain and compare normalized package; deterministic ZIP timestamps/order if packaging supports. Version/commit identity must be visible in local diagnostics. Test actual submission ZIP in fresh profile and existing-data upgrade profile. A laboratory-only pass does not establish real platform behavior.

## Release acceptance

All F1–F9 pass; harness discovery, state inspection, deterministic replay, scenario/fault evidence and required real-browser parity are green; no open critical/high security or data-loss bugs; no undocumented failure modes, hidden permissions, dead controls or unsupported claims. All listed platform support demonstrated. Verify free entitlement, offline path, redaction, backups and recovery without payment, network or existing cache. Record results and known issues in release evidence. If an unsupported capability is not ready, remove its public claim and either delay release (required free scope) or explicitly defer optional enhancements. Owner approves any accepted deviation; no self-certification based on passing mocks alone.