# Snipar implementation checkpoint

Implementation started from `60c071d` on `attempted-one-shot`. This branch provides a functional local-first editing workspace and a browser-based programmatic path. The design documents and acceptance matrix remain the broader target. Shipping or sales readiness still requires separate qualification.

## Interactive editor sprint

The canvas supports direct image and text selection, dragging, resize and rotation handles, interactive image source cropping, direct text editing and view-only pan and zoom. Commit paths use the existing revision-checked `layer.put` command. Geometry previews share the existing rasterizer. The Chrome image menu routes fetched source bytes through shared intake. Zod is pinned to 4.6.7 for GHSA-mrhx-c7xc-m3w5. No API versions or project representations changed.

Verification on Linux Chromium 156.0.8078.79 includes real pointer and keyboard interaction in the packaged workspace, rotated resizing/cropping, one-step undo and redo, Ctrl+V from the browser clipboard, file drop, and image-menu worker intake with the Chrome API replaced by a test double. The menu test verifies byte-identical download and explicit failure on denied and malformed input. The managed Chrome administrator still blocks unpacked installation, so actual menu registration and cross-site behavior require the [manual checklist](docs/implementation/MANUAL_TESTING.md).

The final sprint run passed `npm audit` with zero reported vulnerabilities, `npm run typecheck`, all nine `npm test` cases, both packaging audits, and deterministic replay against the existing Chromium 156 evidence. ZIP SHA-256 values:

| Artifact | SHA-256 |
| --- | --- |
| `dist/snipar.zip` | `550fc21be8297b2660973a0e95372a368a104eb2cdbf6d9c6f039106d110b05f` |
| `dist/snipar-dev.zip` | `2846dd93fed7da4d79d50dd38d3e58ac71f06bfac45ab270bf2de45f02310c84` |

## Developer Mode build follow-up

The standard and Local QA variants are built and packaged separately. The QA variant uses an opt-in, session-local entitlement fixture in the existing policy and a panel for running the implemented premium commands. The standard bundle excludes the fixture and panel. The toolbar uses Chrome runtime contexts to open or focus the workspace without added permissions. Capture waits for the first presented frame and stops all sharing tracks before encoding and importing the PNG.

Six automated tests passed in Chromium 156.0.8078.79 and Node 24.22.3. They include packaged workspace editing, standard/QA isolation, session-grant denial and acceptance, fidelity and optimization, profile save and reload, mocked picker cancellation and track cleanup, and toolbar API calls using a test double. Both ZIP audits passed. An unpacked installation attempt returned Chrome’s administrator-policy denial. The automated checks did not exercise real toolbar events or the system picker. See the [Chrome Developer Mode test guide](docs/implementation/MANUAL_TESTING.md) for the manual checklist.

## Delivered

- Typed command and resource schemas, discoverable in-process API, a pure reducer, IndexedDB compare-and-set transactions, durable mutation receipts, sanitized events and validated backup restore. Workspace and alternative synthetic destination use the same resource delivery contract.
- MV3 toolbar entry and workspace with local file, paste and drop intake, configurable destination registry with two presented slots, source image layers, numeric placement and transforms, source cropping, layer order, visibility, opacity and lock, multiline text, local font import, undo/redo, and opaque manual redactions. The consent-picker capture path is present and still awaits live qualification.
- Free PNG and WebP lossless modes, JPEG and WebP lossy modes, exact output dimensions, original download, nearest-neighbor or browser smoothing, and actual artifact inspection. Encode options retain transparency where supported. Rendered files use sRGB. PNG print density is the only opt-in source metadata carried into edited output. Redacted exports flatten opaque masks in PNG and strip source metadata.
- Free metadata and estimated spatial analysis, exact artifact size, source-versus-output comparison, and trial encodes through the same API. Premium-only metric computation, finite optimization and save/apply profiles are exercised through a synthetic verified entitlement. All ordinary editor and output operations remain free.
- Reusable scenarios, replay, a package audit and CI configuration. See [ADR-001](docs/implementation/ADR-001.md), [ADR-002](docs/implementation/ADR-002.md) and the [API reference](docs/implementation/API.md).

## Verified on this machine

Linux Debian 13, Node 24.22.3 and Chromium 156.0.8078.79. `npm run typecheck`, `npm test`, `npm run package`, scenario recording and replay passed. Three browser test cases ran and passed. They exercise the packaged workspace, decode synthetic output, check 16 opaque redaction pixels and a metadata canary, verify density retention, replay an interrupted IndexedDB commit and exercise restore, access policy, cancellation and encoding constraints. The quality test includes seeded texture, deliberately blurred input, repeated JPEG encoding, alpha, WebP lossless detection, PNG pixel parity and JPEG quality-level comparisons. The downloaded file from the workspace was checked for exact dimensions. Package ZIP integrity and expected manifest and file contents passed. Two package runs produced SHA-256 `8cdc222a70e63bfbe874a7629a80c541255bbaa35149cdf4dcf29b5e7e0f37bb` for `dist/snipar.zip`. Hosted CI has been configured and has yet to run for this commit.

The workspace UI test served the packaged assets over an intercepted local origin. Exact MV3 installation was blocked by managed Chromium policy, which reported that unpacked extension loading is disabled by the administrator. A Playwright browser download was also denied by egress policy. The toolbar event, desktop picker, shortcut and window-specific behavior require an authorized interactive profile. Nothing in the package changes browser policy.

The 5.184-megapixel real-file benchmark used a locally installed wallpaper. PNG and VP8L each reproduced the exact compared pixels. Maximum-quality JPEG changed 103,492 pixels versus the decoded source. Import took 141 ms and estimated analysis took 459 ms in one observed run. These timings include browser and hardware effects and do not establish throughput guarantees. The real input is not redistributed. See [benchmark measurements](docs/implementation/evidence/chromium-156-benchmark.json) and [scenario evidence](docs/implementation/evidence/chromium-156-scenario.json).

## Remaining scope

1. Install the exact ZIP in authorized clean and upgrade Chrome profiles. Verify toolbar, capture, cancellation and the native image menu on supported platforms, then add shortcuts and opt-in site gestures. Exercise paste, drop, ICC/orientation edge cases, real font faces and accessibility journeys on those profiles.
2. Extend the editor with interactive document-wide crop, richer typography, clipboard export, font removal, complete settings and project management. Qualify large files under memory pressure, split IndexedDB blob and receipt stores, and provide a tiled or streaming high-bit-depth renderer with explicit ICC profiles. Canvas2D currently preserves only the supported 8-bit sRGB result in edited files. See the API reference for resource budgets and metrics limitations.
3. Extend simulation with generated scenarios, general replay inputs, systematic concurrency and fault schedules, and batch analysis/jobs with bounded memory. Add source/target profile detail, profile management UI and robust comparative metrics on licensed photo/ICC/EXIF fixtures. Batch processing capability is reserved. Future Stripe commerce requires owner-approved product-specific configuration and separate test-mode qualification. The app build contains no provider or live payment flow.

## Resume request

Continue on `attempted-one-shot` from this checkpoint. Run the developer workflow and use an authorized unpacked-extension profile to qualify the package and screen capture. Prioritize free editor and fidelity gaps, add realistic font and image fixtures, and implement bounded batch quality analysis behind the existing policy. Record actual fixture and platform evidence, preserve source bytes, and commit verified progress on the same branch.
