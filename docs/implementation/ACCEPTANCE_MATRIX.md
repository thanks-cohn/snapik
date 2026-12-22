# Implementation acceptance matrix — complete with evidence

All rows start NOT RUN. Codex must maintain actual implementation status and evidence paths (commit/build digest, test command/result, environment, replay ID). Status: NOT RUN, IMPLEMENTED-UNVERIFIED, PASS (with proof scope), FAIL, BLOCKED (reason and next action), DEFERRED (optional only). Simulation, unit, integration, installed Chrome and manual OS evidence are separate scopes. Never mark an untested required feature PASS. Free F1–F9 cannot be deferred while claiming complete free launch.

| ID | Customer outcome / verification | Required proof |
| --- | --- | --- |
| A00 | Clone-to-build, pinned dependencies, lint/types, packaged MV3 and documented runnable install | clean checkout, build digest, package audit |
| A01 | Discover schema/catalog, operations, capability/error definitions, inspect state, execute headless flow, replay deliberately failed scenario with exact seed and schedule | real CLI/SDK outputs, independent invariant, replay trace |
| A02 | resource/Destination/DeliveryIntent/placement independent from GUI; image + font route to workspace and alternate test sink; mismatch, focus failure, conflict and duplicate | contract/adapter tests; actual workspace parity |
| A03 | no hardcoded resource/slot/layer/destination cardinality; initial two slots configured; >2 slots and many layers in synthetic fixture; configurable safety policy with documented errors | schema/fixture, resource stress, policy checks |
| F1 | toolbar, explicit desktop/window or tab capture, global shortcuts, right-click, paste/drop/file import; canceled picker and denied host access safe | real Chrome + OS matrix, programmatic/error scenario |
| F2 | optional click-and-hold opted-in origin, cancel by scroll/movement/early release, no arbitrary mouse monitoring | real supported webpage tests + headless transition |
| F3 | two default intake destinations; occupied slot conflict, retry, durable commit and no silent overwrite; configurable open/focus/background | actual UI, storage restart/collision tests |
| F4 | reusable full-page workspace; local project persistence, worker restart, conflict, autosave/recovery | real IDB/installed extension and failure harness |
| F5 | canvas/per-layer crop, resize/flip/rotate/transform, numeric/keyboard controls, immutable originals, undo/redo | pure geometry, fixture pixel test, GUI parity |
| F6 | multiple independent image and text layers; reorder, duplicate, delete, opacity, visibility, lock, no artificial editing layer caps | state reducer, UI action parity, golden fixtures |
| F7 | bundled licensed fonts; premium validated custom font import and free offline text editing; weight/style/size/color, missing/removal behavior | real FontFace + reload, malformed input and export checks |
| F8 | solid opaque redaction, transform-aware final-output coverage and metadata removal, editable archive warning | independent pixel/metadata canaries, actual exported raster, GUI parity |
| F9 | PNG/JPEG/WebP qualified, dimensions, explicit fit/quality/matte/alpha, saving/clipboard, accurate format/bytes | decode actual output, format/size/digest checks, real Chrome |
| A04 | project and font backup/import, integrity, migration, no path traversal or silent data loss | schema/archival negatives, IDB restart and upgrade tests |
| A05 | free editor offline, app gate centralized; lock actual premium features; test grants only through injected resolver; no live checkout | direct dispatch + GUI and job authorization, downgrade data retention, package audit |
| A06 | future ReDown-style commerce seam, authoritative quote/pending/verify/recovery DTOs, distinct environment/product/identity, simulated status, no configured Stripe | mock effect + contract tests; explicitly not provider qualification |
| A07 | operation/resource/destination catalog stable; examples, versioned external endpoint projection and typed errors; no GUI/Chrome dependency in core | schema + independent adapter tests; future transports marked not enabled |
| A08 | model-based customer journeys; bounded concurrency, virtual faults, seed replay/trace minimization, actual counts, coverage denominator and raw evidence | synthetic runner; blocked/failed explicit; no real charges |
| A09 | security/privacy: permissions, no remote code or arbitrary executable scripts, sanitized diagnostics, no unwanted network/secret/test bypass, explicit external access scope | actual package inspect + negative tests |
| A10 | polished accessible original design; keyboard, focus, contrast, zoom/narrow layout, load/progress/error; no dead controls | installed browser/a11y + manual evidence |
| P01 | implemented premium batch/recipes/multiple output value, per-item report/cancel/retry and no withholding standard export | premium test-only resolver + free denied parity; actual outputs |
| P02 | optional target-size, advanced format, templates/organization and additional capabilities; no fake advertising | qualify each enabled feature; deferred explicitly otherwise |
| Q01 | independent clean-agent test, curated and seeded journeys, worker termination, fault recovery, corruption/quota, restart, installed-package and prior-version upgrade | manifest, reports, exit codes, fixture hashes, first failure |
| Q02 | actual user guide, installation/shortcuts/capture limitations/font/layers/redaction/export/backup/recovery/settings and API/developer docs | independently execute documented commands |
| Q03 | ADRs, architecture/API/contract map, error catalog, permissions/data/third-party notices, migration/change log, known gaps and continuation prompt | docs tied to tests; no false readiness claim |

For every row record implemented code locations, contract/operation IDs, actual test names, test profile/runtime/tool versions, outcome, evidence path and unresolved coverage. A release gate requires explicitly passing relevant required rows in actual scopes (not simply a green headless run). Owner's initial task is app development, not production store or Stripe authorization. P01 is prioritized after free stability; P02 optional; real Stripe integration deferred by scope.