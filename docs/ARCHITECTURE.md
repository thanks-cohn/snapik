# Architecture — long-lived local-first system

Status: proposed architecture; implement only after milestone 0 feasibility tests. Prefer a modest modular TypeScript codebase, strong contracts and replaceable adapters over a large framework stack. No rewrite avoidance can be guaranteed; minimize change propagation through boundaries and compatibility.

## Dependency graph

```mermaid
flowchart TD
  UI[Workspace / settings / popup] --> APP[Application services]
  SW[Chrome service worker and intake adapters] --> APP
  CLI[Future CLI or native adapter] --> APP
  APP --> CORE[Pure document and command core]
  APP --> PORTS[Storage, raster, fonts, clock, IDs, entitlement ports]
  PORTS --> ADAPT[IndexedDB / worker / codec / platform adapters]
  CORE --> CONTRACT[Versioned schemas and errors]
  ADAPT --> CONTRACT
```

Arrows represent compile-time dependencies; interfaces and dependency injection invert implementation dependencies. Core imports no browser globals, DOM, storage, UI library, network, random/time or payment SDK. A renderer adapter is a consumer of validated immutable snapshots. CLI/native client is future deliverable, but conformance tests run the core without Chrome in v1.

## Proposed repository structure

```
apps/chrome/           manifest and platform wiring, popup, settings, workspace
packages/contracts/   JSON schemas, stable IDs, validators, error catalog, compatibility
packages/core/        pure reducer, geometry, invariants, inverse/replay
packages/application/ intake, document orchestration, export planning, entitlement policy
packages/persistence/ repository ports and IDB adapter; migrations, package import/export
packages/render/      deterministic reference rendering interface, preview adapter, fonts
packages/codecs/      pinned encoder/decoder adapters and capabilities
packages/testing/     fixtures, generators, harness, conformance helpers
packages/simulation/ deterministic clock, scheduler, fault/effect adapters, reference model
packages/diagnostics/ safe state inspection, semantic graph, structured trace and evidence
tools/                headless agent CLI, scenario runner, schema generation, reproducible build
tests/                integration, E2E, golden images, fault injection, accessibility
docs/                 normative contracts, ADRs, architecture, user/developer guides
```

Avoid premature microservices. Use strict TypeScript, workspace package boundaries, lockfile, lint rules against forbidden imports, one build tool and unit runner selected after spike. Consider a canvas library only as UI selection/preview adapter; its proprietary object serialization may not be the canonical document. Evaluate Canvas2D preview first versus Fabric/Konva under adapter. Renderer profiles must explicitly declare fonts, decoding, layout, resampling, color/alpha, encoding and versions. No dependency selected solely by popularity.

## Runtime contexts (Chrome MV3)

1. Service worker: top-level event registration, context menu and command dispatch, permission checks, inbox status, coordinator and recoverable operations. Assume termination at every await. Never depend on worker-global caches for truth.
2. Full-page extension workspace: user-facing editor and accessible settings. One reusable workspace per browser profile by default; multiple windows use shared revision conflict protocol. UI keeps ephemeral selection/zoom separately from document state.
3. Offscreen document or authorized visible extension page: narrowly scoped media acquisition and DOM/font APIs when required; prove stream ID handoff, lifetime, offscreen reason and cancellation on real browsers before committing adapter design. Close offscreen context when idle; no keep-alive hacks.
4. Dedicated processing workers: bounded decoding/render/encode jobs and optional local inference, progress and cancellation, queue backpressure. Use transferable data where practical; do not send base64 image blobs through extension JSON messages. Persist job ID and blob reference; rehydrate rather than assume worker lifetime.
5. Opt-in content script: only detects a user's qualifying hold gesture and obtains permitted target metadata; forward validated, narrowly typed request to trusted context. No read of arbitrary page content, keystrokes, history, persistent page scanning, external message bridge or arbitrary fetch proxy.

## Source of truth, persistence and concurrency

IndexedDB (extension origin) stores immutable content-addressed original blobs and fonts, JSON project snapshots/revisions, command journal, inbox pointers, jobs, and storage accounting. Use transactional pointer + metadata updates; stage blobs before validation, attach within a transaction and garbage-collect only unreferenced blobs after recovery scan. Verify content hash on import and integrity checks. chrome.storage.local stores small user settings or license receipt; IDB owns critical transactions. No synchronous localStorage or duplicated project truth. Cross-store preference changes are idempotent; never require impossible cross-store atomicity.

Use monotonically increasing project revision; compare-and-set expected revision in same transaction as new state/journal. Multi-editor stale writes get CONFLICT with actual revision and refresh/retry. Delivery is at least once; commandId/dedup outcome persisted atomically to achieve single logical application. Pending jobs use explicit states and retry policies; a worker restart never creates duplicate committed intake. On startup inspect incomplete jobs and staged assets, report recoverable errors. If autosave fails, retain dirty draft in session/UI, show blocked saving and allow explicit export/backup when possible; never claim saved until transaction completes. Browser quota/eviction, uninstall, profile deletion and disk failure mean local data is not a guaranteed backup: document portable backups, estimate usage, quotas and recovery.

## Rendering and determinism

Logical determinism: same validated snapshot/commands, same schema/version and explicit IDs yield same state; canonical serialization/hash excludes UI view, timestamps not part of semantics. Pixel determinism: promise exact pixels only against a qualified reference renderer profile with pinned decoder, shaper, font bytes, transforms, compositing, color conversion, resampler and fixtures. Browser Canvas2D native font rendering, GPU, OS and browser versions may differ; preview can be approximate and must display profile differences. Byte determinism requires pinned encoder build/options and metadata ordering, not merely equivalent pixels. Do not market cross-platform byte identity until a software/WASM reference backend passes the same golden hashes; before that, guarantee explicit settings, logical state and measured profile-specific output. Keep renderer profile IDs versioned; older profiles supported or explicitly migrate with preview differences.

Reference pipeline: sniff/validate → decode with explicit orientation once → normalize supported color to declared sRGB working space (verify ICC handling; reject/warn on unsupported profiles) → clip/crop and transform ordered layers → rasterize text with font bytes → composite in specified order, blend and alpha rules → draw all export redaction blocks at final output pixel resolution, clipped and conservatively rounded outward → fit final dimensions and apply matte as appropriate (redaction applied after any resampling) → encode with explicit options → strip metadata by generating new file from rendered pixels → inspect actual output. Keep source snapshot and render profile digest in a separate optional export receipt, never embed sensitive asset IDs or project content in raster.

## Programmatic access

The agent-accessible application is a foundational architecture deliverable. Model capture, intake, settings, edits, export, recovery and commerce as typed commands, explicit effects and observable state transitions. Use injected clock, IDs, scheduling, storage, sources, payment and environment adapters, enabling deterministic synthetic sessions and recorded failure replay against the very same application services used by the GUI. Test harness packages and simulators are development-only; no unrestricted privileged remote endpoints or production test switches. [HARNESS.md](HARNESS.md) defines discovery, scenario, fault injection, conformance, coverage and evidence requirements.

Core and application SDK have a typed in-process command API, schema-validated JSON envelopes, executable conformance tests and structured operation manifests. Same handler for GUI and future CLI (no clicking UI to automate). Free supports one-document command execution and a versioned project/recipe data format. Advanced premium multi-document recipes are a policy layer. V1 developer harness exercises operations headlessly; user-facing local command import/dry-run supports documented safe commands only, explicit approval of file operations. No remote RPC, localhost listener, eval, browser debugger, externally_connectable or arbitrary scripts. Future native messaging or CLI requires explicit install/consent, schema compatibility and separate threat model; not necessary for Chrome launch.

## Operational principles

Default offline; no server dependency for acquisition except user-requested source image, optional approved licensing endpoint. Typed errors with actionability and sanitized diagnostics. Dependency/toolchain pinning, SBOM, license notices and unpacked package audit. Product flags describe actual capabilities; don't ship placeholder menu actions, hidden behavior or remote feature code. The owner selected ReDown-style Stripe Checkout and entitlement recovery at $4.99 USD one-time. Reuse the verified commerce pattern through a separate Snipar adapter/configuration; never expose shared private implementation or credentials, accept cross-product receipts or make free operation depend on another product. See [COMMERCE.md](COMMERCE.md).