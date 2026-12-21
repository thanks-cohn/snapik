# Snipar repository instructions

This is a design-stage repository. Read README.md and all linked design documents before implementing. Do not mistake proposed examples for executable schemas or shipped capabilities.

## Required behavior

- Treat docs/PRODUCT.md and docs/ENTITLEMENTS.md as the product baseline. The normal editing, multiple layers, font import, manual secure redaction, capture/intake, standard export, backup and reliability features are free. Premium adds capability/scale, not artificial degradation. Two inbox slots are not a layer limit.
- Use a browser-independent pure typed core; all UI editing goes through versioned commands. Persistence, browser, font, codec, renderer and entitlement mechanisms are replaceable adapters. No browser/global dependencies in core.
- Preserve original assets and user projects. Version persisted formats; review migrations and backup/recovery before writing. Do not clear databases to hide failures or silently overwrite user data.
- Default to local processing, least permission, no hidden uploads/capture, no remote executable code, no arbitrary recipe scripting and no default telemetry. Obtain actual Chrome consent; do not bypass security or broaden permissions to make tests pass.
- Manual redaction must use opaque final pixel coverage and strip source metadata; editable project archives retain originals. Do not claim a mask detects all sensitive information.
- Use explicit deterministic contracts: stable IDs, revisions, canonical data and qualified render profiles. Never claim universal byte-identical images from browser canvas without evidence.
- The owner-approved premium price is $4.99 USD one-time using the ReDown-style Stripe flow. No price change, licensing change, repository rename, source publication decision, new external service or major product-scope change without owner review. Do not touch live Stripe settings or credentials as part of implementation/testing.
- Perform architectural feasibility milestone M0 before committing to unverified Chrome behavior or renderer/codec libraries. Document ADRs and actual measured results.
- Build the headless, agent-accessible application/harness concurrently with features. Every meaningful customer action and state transition has a documented command/effect, deterministic scenario fixtures and observability. Read docs/HARNESS.md; never introduce a GUI-only domain rule, arbitrary command execution, or privileged production simulation route.
- For changes, update relevant docs, semantic operation map, tests, conformance examples and migration notes; verify real installed package behavior where applicable. Report failed, skipped and unsupported tests honestly. Never label a plan as a completed implementation.

## First implementation task

On attempted-one-shot, read and execute CODEX_REQUEST.md and docs/implementation/{INTEGRATION_API,STRIPE_READINESS,ACCEPTANCE_MATRIX,PREMIUM_MATRIX,CONTINUATION}.md in addition to the design baseline. Latest owner direction: app construction only, future Stripe-ready centralized capability gates, extensible resource/destination/placement contracts, documented stable APIs and no hardcoded architectural counts. The current window is one destination/presentation adapter; future externally authorized adapters must be possible. No live purchases or deployed services in this implementation task. Follow docs/ROADMAP.md M0 and build the minimum discovery/inspection/scenario harness in M1 before full GUI vertical slices. Establish actual build, test, lint, conformance and packaging commands only after tooling choices are documented and runnable; add developer and user guides as the software is implemented. Keep feature changes small and reviewable.