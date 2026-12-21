# Snipar

**Design baseline v0.1 — 2026-12-21**  
Product: **Snipar** · Repository: `thanks-cohn/snapik` · Status: proposal, not implemented

Snipar is a local-first image capture, collection, composition, editing and export workspace, initially distributed as a Chrome Manifest V3 extension. Its full-page workspace can receive images without forcing the user to switch tabs; its independent editing core is designed to serve future UI, CLI and integration adapters.

**Capture. Create. Convert.**

## Product commitments

- Free is a complete editor: image intake, screenshots, two independent inbox slots, cropping, transforms, image/text layering, local custom fonts, manual redaction, undo/redo, recovery and standard raster export with exact dimensions and quality controls. No artificial layer caps, watermarks or mandatory accounts.
- Premium must add capabilities, not remove existing free functionality or charge for basic privacy, accessibility, reliability or access to users' work. Candidate upgrades include batch conversion, reusable automation, OCR, advanced codecs, file-size optimization and expanded project organization.
- Images, projects and fonts remain local by default; no hidden uploads, monitoring or telemetry.
- Every edit is a documented, typed, versioned command. The GUI is one client of a browser-independent core; local programmatic automation is a first-class foundation.
- Immutable assets, explicit project revisions, transactional persistence, reproducible rendering profiles and documented migrations make long-term maintenance possible.
- Secure redaction is a flattened raster export with opaque coverage and no underlying source data or sensitive metadata. Editable files retain source assets and are not safe redacted disclosures.
- Chrome global shortcuts depend on Chrome running and platform support; desktop capture requires the browser's consent picker. A native companion is not a dependency of the initial release.
- The proposal does not choose final pricing, licenses, backend services or unvalidated performance claims. No implementation, published extension or Chrome Web Store approval is claimed.

## Design documents

- [Product requirements and interaction model](docs/PRODUCT.md)
- [Free and premium product covenant](docs/ENTITLEMENTS.md)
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
