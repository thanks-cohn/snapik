# Free product covenant and premium strategy

This document implements the owner's direction that everything already described as normal image editing is free; premium capabilities must justify payment independently.

## Free foundation — permanent product commitment

All F1–F9 in PRODUCT.md remain available without paying. Free includes the offline preset font catalog, multiple text and image layers constrained only by documented device/safety budgets, adjustable crop/transform, manual secure redaction, normal raster export, undo/redo, local autosave/recovery, keyboard access, local data backup/import, readable diagnostics and basic local programmatic commands. Do not charge for removing watermarks (none), basic quality, privacy, security, exporting existing user work or restoring backups. Do not deliberately slow free operations or degrade free image quality. Free never requires an account or periodic network check. Two independent intake slots are the proposed starting product configuration, not two layers or a restriction on projects in the data schema.

## Premium candidate catalog (not all v1 obligations)

| Capability | Why someone pays | Proof of valuable differentiation |
| --- | --- | --- |
| Batch image transforms and exports | Saves repetitive manual work | Multi-file queue, per-item report, aggregate progress and cancellation; no UI automation hack |
| Versioned reusable recipes | Repeat a composition/export process consistently | Declarative typed steps, dry-run, named parameter schema, audit result |
| Multi-output generation | Produce several target sizes/formats in one job | Independent named outputs and manifests, explicit fit policy |
| Target byte-size optimizer | Meet portal/email upload limits | Reports if target impossible at requested constraints; shows size/quality tradeoff |
| Advanced codecs | Professional workflow interoperability | Packaged, license-reviewed AVIF/TIFF and other verified encoders with capability checks |
| Advanced local OCR | Select or extract image text | Offline language models where feasible; recognized vs original content clearly differentiated |
| Assisted redaction | Save time locating potential sensitive text | Suggests candidate blocks; requires confirmation; never guarantees complete detection |
| Local segmentation/background removal | Reusable creative compositing | Explicit inference on selected assets; report model/version and uncertainty |
| Workspace organization | More inbox slots, named collections, search | Better large-project organization; no removal of existing free projects |
| Templates and history | Reuse design consistently across repeated work | Portable templates, parameterized text/image placeholders, opt-in longer revision history |

Prioritize batch + recipes + multi-output exports first; these share the deterministic core, offer clear time savings, and avoid ongoing inference infrastructure. Defer OCR/segmentation until measured local hardware feasibility and model redistribution notices are established. Core command APIs, project import/export and one-document scripts are free; advanced premium multi-document orchestration may be monetized. Do not make the public contract inaccessible to free users.

## Owner-approved business model

Snipak Premium costs **$4.99 USD, one-time** through the established ReDown-style Stripe Checkout and license activation/recovery format, with separate Snipak product, price and entitlement identity. Actual Stripe configuration, tax handling, refund terms, update coverage, support and distribution terms require qualification and owner approval before launch. See [COMMERCE.md](COMMERCE.md). Do not promise lifetime future services with recurring costs. If later offering a genuinely server-backed optional service, give it separate explicit pricing, consent, privacy policy and graceful independent operation. No subscription requirement for local editing. No fake urgency or misleading conversion claims.

## Custom fonts

New custom font imports, custom ZIP imports and global library management require the `custom-fonts` grant. Existing referenced fonts, ordinary text styling, preset selection, exports and backup restoration remain free. A restored resource is available to the layers in its project without automatic enrollment in the custom font library.

## Entitlement contract

Product capability IDs are separate from document, renderer and persistence schemas. A local entitlement resolver exposes explicit states: free, verified premium, unknown (temporarily unavailable), invalid, revoked/refunded (if policy and implementation support it). An operation declares required capability before starting; a denied operation returns structured error and free alternatives. No license check inside pure reducer or deterministic renderer. Never erase, corrupt, lock out or withhold exports of previously created projects after a downgrade, refund or offline period; preserve readable documents, ordinary editing and standard export where supported, and allow user to remove/replace unsupported advanced objects. For expanded inbox slots preserve excess items and surface recovery/export, not deletion. Document any limited offline grace policy before selling.

Use the ReDown-style quote → explicit Stripe Checkout → verification → activation/recovery flow. Qualify reuse of the existing signed entitlement mechanism (public verification key packaged in app, signing private key server-side only), explicit purchase/restore UI and no image/font/project data in authorization requests. Offline local receipt validation; honest disclosure of revocation limitations and that client-side licensing is not unbreakable DRM. Premium processing modules must be packaged in the reviewed extension, not downloaded executable code. Implement through the isolated test commerce adapter first; do not configure production purchases until owner approves reuse details, data retention, refund and platform compliance. Provide review/test entitlement without a real payment using scoped, non-production credentials or supported review procedure; no universal production bypass. All normal/free functionality must work without a license server.

## Verification

Entitlement matrix tests cover fresh install, offline, invalid/expired receipts, upgrade/downgrade, refund handling, server outage and existing premium-origin documents. No paid check in paths for backup/recovery/redaction. Public listing, purchase screen, privacy policy and actual capability matrix must match. Reevaluate each premium feature using user outcomes and maintenance cost, not arbitrary paywalls.