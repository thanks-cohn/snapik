# SNAPIK

**Design baseline v0.2 — 2026-12-21**  
Product: **SNAPIK** · Repository: `thanks-cohn/snapik` · Status: developer preview with the scoped usability update

SNAPIK is a local-first image capture, collection, composition, editing and export workspace, initially distributed as a Chrome Manifest V3 extension. Its full-page workspace can receive images without forcing the user to switch tabs; its independent editing core is designed to serve future UI, CLI and integration adapters.

**Capture. Create. Convert.**

## Active implementation handoff — ui-usability-polish

**Start with [CODEX_UI_USABILITY.md](CODEX_UI_USABILITY.md).** This branch continues the verified SNAPIK 0.2.0 preview at `0c4a0ac`. The focused follow-up requires immediate font application to focused text, direct redaction movement, visible left-side everyday editing tools, fewer unnecessary confirmations, responsive and accessible controls, the Import Image label, Delete-key removal and the exact owner-approved SNAPIK spelling. See the [usability qualification](docs/implementation/UI_USABILITY_STATUS.md) for what passed, blocked platform checks, and measured coverage.

## Prior implementation handoff — product-completion (reference)

**Start with [CODEX_PRODUCT_COMPLETION.md](CODEX_PRODUCT_COMPLETION.md)**, the preceding audited work order on `product-completion`. The previous `attempted-one-shot` requests and checkpoints are historical. Continue from the latest branch HEAD and preserve implemented features. Standalone editor and package qualification come first; Chute worker integration and live payments are deferred. The current order includes the updated font entitlement policy (100+ verified free preset font families, new custom imports premium-only; existing projects remain recoverable/exportable), risk register and acceptance gates. These are implementation targets, not claims that every feature is already present.

## Historical implementation handoff — attempted-one-shot

The original assignment is [CODEX_REQUEST.md](CODEX_REQUEST.md). This branch was created from main at `6c34ef6038825f86690900e5bff25e93038b1c03`. That assignment was to implement the extension itself with an agent-testable, reusable resource/destination/application API and centralized premium gating; actual $4.99 Stripe integration is a later authorized phase. See [integration API](docs/implementation/INTEGRATION_API.md), [Stripe readiness](docs/implementation/STRIPE_READINESS.md), [acceptance matrix](docs/implementation/ACCEPTANCE_MATRIX.md), [premium value matrix](docs/implementation/PREMIUM_MATRIX.md) and [continuation protocol](docs/implementation/CONTINUATION.md). No fixed architectural resource counts; workspace is the initial destination adapter, not a limit on future integrations.

## Product commitments

- Free is a complete editor: image intake, screenshots, direct-to-canvas intake with optional incoming-image library, cropping, transforms, image/text layering, 100+ verified offline preset font families (completion target), manual redaction, undo/redo, recovery and standard raster export with exact dimensions and quality controls. No artificial layer caps, watermarks or mandatory accounts.
- Premium is **$4.99 USD, one-time**, using the established ReDown-style Stripe Checkout, activation and recovery flow with a separate SNAPIK product identity. Premium must add capabilities, not remove existing free functionality or charge for basic privacy, accessibility, reliability or access to users' work. New custom font imports are a premium feature under the current work order; existing referenced fonts and projects remain recoverable and exportable. Candidate upgrades include batch conversion, reusable automation, OCR, advanced codecs, file-size optimization and expanded project organization.
- Images, projects and fonts remain local by default; no hidden uploads, monitoring or telemetry.
- Every operation is a documented, typed, versioned command or effect. The GUI is a client of the programmatic application, not a second implementation. An agent can discover commands, inspect safe state, create synthetic sessions, inject faults, simulate customers, replay traces, and verify outcomes through a headless harness. Real installed-browser parity is also a release gate.
- Immutable assets, explicit project revisions, transactional persistence, reproducible rendering profiles and documented migrations make long-term maintenance possible.
- Secure redaction is a flattened raster export with opaque coverage and no underlying source data or sensitive metadata. Editable files retain source assets and are not safe redacted disclosures.
- Chrome global shortcuts depend on Chrome running and platform support; desktop capture requires the browser's consent picker. A native companion is not a dependency of the initial release.
- The owner has selected the $4.99 one-time purchase format; licensing terms, commerce implementation/configuration, support policies and unvalidated performance claims are not finalized. An implementation baseline exists; public release and Chrome Web Store approval are not claimed.

## Design documents

- [Product requirements and interaction model](docs/PRODUCT.md)
- [Free and premium product covenant](docs/ENTITLEMENTS.md)
- [Stripe checkout, entitlement and recovery contract](docs/COMMERCE.md)
- [Agent-accessible application and simulation harness](docs/HARNESS.md)
- [Architecture and component boundaries](docs/ARCHITECTURE.md)
- [Stable data and programmatic contracts](docs/CONTRACTS.md)
- [Security, privacy and redaction](docs/SECURITY.md)
- [Quality, compatibility and release verification](docs/QUALITY.md)
- [Implementation roadmap and release gates](docs/ROADMAP.md)
- [Decision records and open questions](docs/DECISIONS.md)
- [Chrome platform constraints and sources](docs/PLATFORM.md)
- [Documentation and maintenance policy](docs/MAINTENANCE.md)

## Governance

Proposed decisions must be validated by technical spikes and recorded before implementation. Requirements and contracts are normative when accepted; examples are illustrative until schemas and conformance tests exist. Any breaking schema or command change requires an explicit migration, tests and release notes. Do not publish secret keys or customer data. No license to reuse product code is granted by this proposal; licensing and repository visibility require owner review before source implementation or distribution.

## Working implementation on attempted-one-shot

This branch includes a local MV3 workspace, a versioned command SDK, a browser-based agent harness and an image-quality engine. See the [user guide](docs/implementation/USER_GUIDE.md), [developer workflow](docs/implementation/DEVELOPER_GUIDE.md), [API reference](docs/implementation/API.md) and [implementation status](IMPLEMENTATION_STATUS.md) for verified coverage and remaining work. The design documents above describe the broader product target.

For ready-to-load builds, local premium testing and the manual verification checklist, see [Chrome Developer Mode test guide](docs/implementation/MANUAL_TESTING.md).

For maintenance, start with the [agent quickstart](docs/implementation/DEVELOPER_GUIDE.md#agent-quickstart) and the [Agent Auto-Upkeep Principle](agent-auto-upkeep.md).
