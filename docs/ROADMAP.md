# Implementation roadmap and gates

No implementation is claimed. Prefer vertical, tested slices over giant feature drops. Each phase produces evidence and ADR updates; dates/estimates depend on qualification and owner priorities.

## M0 — architectural feasibility (before feature coding)

- Confirm product identity and repo visibility/license policy; owner reviews docs and free covenant.
- Spike desktop capture from global commands in Chrome with browser minimized and on real Windows/Linux X11/Wayland; picker cancellation, one-shot stream transfer and lifetime; confirm actual pressed shortcut and support boundaries.
- Spike context menu image retrieval and opt-in hold under narrow permissions (authenticated and cross-origin failure behavior).
- Prove IDB transactions/revisions with forced worker termination; font import/FontFace across restart; raster export/metadata strip and secure mask geometry.
- Evaluate Canvas2D preview vs candidate UI library; qualify deterministic software renderer/codec approach with small cross-runtime golden set. Decide build tool, package manager, schema validator, required Chrome version, supported font subset and budgets. Record actual measured limitations.

Exit: documented spikes, supported platform matrix, selected interfaces and data schema ADR; unresolved critical feasibility prevents proceeding with that feature, not permission weakening.

## M1 — stable headless core and persistence

- Repository skeleton, strict types, contracts, canonical serialization, pure commands/reducer, geometry, assets/fonts repositories, portable schema, migration harness.
- Establish the agent harness from M1: machine-readable project/command catalog, safe state inspector, deterministic scheduler, injected effect adapters, state transition oracle, synthetic scenarios, reproducible fault traces and CI evidence. Prove clean-checkout CLI usage and replay an intentionally injected failure before growing the editor. See [HARNESS.md](HARNESS.md).
- Documented developer commands: install, lint, typecheck, test, build, conformance, integration, package, catalog, inspect, scenario/seeded-run/replay (actual invocation documented after tooling decision).
- Implement scratch fixtures for projects and test deterministic replay; CAS transactions, jobs and error catalog; backup/import validation, storage recovery; headless integration test independent of Chrome.
- Base render pipeline and standard export profile, dimension/format validation; secure opaque mask conformance.

Exit: an independent agent can discover all introduced commands and their contracts, run realistic synthetic customer journeys, programmatically create/import/compose/redact/export/replay a project, reproduce a fault with an archived seed/schedule, and inspect expected state/output/profile evidence. Fault injection preserves saved data. No UI shortcut to bypass domain contracts.

## M2 — browser intake and slots

- MV3 service worker, two global named slot capture commands, toolbar, right-click, local paste/drop/import, permission settings, optional per-site hold.
- Reusable full-page workspace launch modes, pending occupied-slot handling, durable asset commits and visible progress/error. Use common intake interface; no screenshot session beyond requested frame.

Exit: all intake workflows covered by discoverable model-based sequences and individually reproduced on support matrix, cancel/token expiry/worker restart tests; offline local import; no silent overwrite or unauthorized capture.

## M3 — free editor

- Original accessible workspace UI with layer list, toolbar, canvas, numeric properties and export panel.
- Canvas/per-layer crop, transforms, text and image layers, font library, redaction, undo/redo, precise export dimensions/sizes/formats, settings and autosave/recovery. Keyboard alternatives to every drag interaction. Preset semantics and errors documented.
- All GUI product actions wired to the same application commands/effects; test against headless equivalents and maintain operation-coverage evidence. No GUI-only domain behavior. Validate every F1–F9, no artificial layer cap.

Exit: free usability test, full workflow capture → compose → safe export, project backup/restore, no server/purchase dependency. Free feature completeness is release requirement.

## M4 — release engineering and store readiness

- Build package deterministically where qualified; version stamp, dependency inventory, license notices, permissions and network disclosure, privacy policy/terms reviewed with owner.
- Publish user manual, troubleshooting, supported platforms and known limitations, release verification evidence; make reviewer instructions straightforward.
- Manual installed-package tests, clean profile and update/migration, accessibility, stress/quality/security. Owner explicitly signs store launch and final free/premium messaging.

Exit: release candidate evidence, no blocked required features, submission authorized. Approval is not guaranteed.

## M5 — premium value (after free core is stable)

- First implement batch scheduler, reusable allowlisted recipes, multi-output exports and report manifests; prove performance and genuine convenience relative to manual operation.
- Implement owner-approved $4.99 USD one-time ReDown-style Stripe Checkout through Snipar-specific configuration; qualify simulated and real Stripe test-mode journeys, webhook/verification, activation/recovery, offline and restore/refund behavior. Owner approves production configuration, refund/update policy, privacy and reviewer flow; offer premium only when actual additional functionality works. Existing free users retain F1–F9.
- Later evaluate target-size optimization and advanced codecs; OCR and segmentation only after offline model license, resource and accessibility review.
- Add project collection/slot scale UI and saved named workspace organization without changing core schema. Native/CLI distribution only after explicit native threat model and compatibility tests; use same canonical project format and commands.

## Definition of done (every feature)

Requirement mapped to command/contract; acceptance and negative tests; no silent or destructive fallback; privacy/permissions reviewed; UI accessible; documentation/examples updated; migration/rollback strategy if persisted state changes; performance/resource limits measured and reported; explicit status/error; no new uncontrolled dependency. Feature flags cannot advertise unimplemented behavior.

## Development practices

Small diffs, separate code/format migrations, ADR before fundamental changes, clear commit messages. Prefer reviewable PR and green CI rather than pushing untested code to stable. No broad permissions, accounts, telemetry or backend required to start. Build steps and release process are scripted, reproducible, versioned and documented. Rollback: support prior exported archives and retain original before migration; do not restore old extension binaries against newer incompatible storage without backup/reader compatibility. Track open design questions with owner and acceptance criteria.