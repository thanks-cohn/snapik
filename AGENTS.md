# Snipar repository instructions

This is a design-stage repository. Read README.md and all linked design documents before implementing. Do not mistake proposed examples for executable schemas or shipped capabilities.

## Required behavior

- Treat docs/PRODUCT.md and docs/ENTITLEMENTS.md as the product baseline. The normal editing, multiple layers, font import, manual secure redaction, capture/intake, standard export, backup and reliability features are free. Premium adds capability/scale, not artificial degradation. Two inbox slots are not a layer limit.
- Use a browser-independent pure typed core; all UI editing goes through versioned commands. Persistence, browser, font, codec, renderer and entitlement mechanisms are replaceable adapters. No browser/global dependencies in core.
- Preserve original assets and user projects. Version persisted formats; review migrations and backup/recovery before writing. Do not clear databases to hide failures or silently overwrite user data.
- Default to local processing, least permission, no hidden uploads/capture, no remote executable code, no arbitrary recipe scripting and no default telemetry. Obtain actual Chrome consent; do not bypass security or broaden permissions to make tests pass.
- Manual redaction must use opaque final pixel coverage and strip source metadata; editable project archives retain originals. Do not claim a mask detects all sensitive information.
- Use explicit deterministic contracts: stable IDs, revisions, canonical data and qualified render profiles. Never claim universal byte-identical images from browser canvas without evidence.
- No licensing change, repository rename, paid price, source publication decision, new external service or major product-scope change without owner review.
- Perform architectural feasibility milestone M0 before committing to unverified Chrome behavior or renderer/codec libraries. Document ADRs and actual measured results.
- For changes, update relevant docs, tests, conformance examples and migration notes; verify real installed package behavior where applicable. Report failed, skipped and unsupported tests honestly. Never label a plan as a completed implementation.

## First implementation task

Follow docs/ROADMAP.md M0. Establish actual build, test, lint, conformance and packaging commands only after tooling choices are documented and runnable; add developer and user guides as the software is implemented. Keep feature changes small and reviewable.