# SNAPIK usability qualification

The branch starts at owner work order `dce52a8`, with implementation ancestry at `0c4a0ac`. The 16-test baseline passed on Node 24.22.3 and Chromium 156.0.8078.79. Pricing, IndexedDB identity, archive schema v1, original resources, extension permissions, and Standard/Local QA isolation are unchanged. The product name is SNAPIK. Internal names such as `snipar-local`, `snipar.zip`, some fixture strings, existing message IDs and `snipak-preset-` are compatibility identifiers.

| Area | Result and evidence |
| --- | --- |
| Responsive layout and labels | **PASS** in controlled Chromium. Both packages were exercised in light and dark mode at 1920, 1440, 1024, 900, 899, 768, 550, 549 and 375 CSS pixels. No page-wide horizontal overflow, duplicated IDs, inaccessible primary actions or offscreen File popup in the tested matrix. The old font label produced two fragments at 1440, 768 and 720 CSS pixels. The revised label produced one in every measured row. The CI evidence includes before/after screenshots and geometry. 720 CSS pixels is a reduced viewport approximation to 200% zoom at 1440, so actual Chrome zoom and side-panel behavior remain **BLOCKED** on the managed profile. |
| Core editing and focus | **PASS** in controlled Chromium for prior pointer workflows, stage/layer identity checks, keyboard layer arrows, Delete and editable text focus, rapid font choice with pending text, and final decoded redaction pixels after drag. Redactions preserve their position in the secure terminal stack during edits. The old confirmation was removed only for routine redaction geometry changes. |
| Composition isolation and save | **PASS** for two live browser pages, stale-revision rejection, keeping drafts after synthetic quota failure, Save/Don't Save/Cancel and reopening a saved view, independent undo, and stable IDs through reload. Save is local IndexedDB acknowledgment, not portable backup. Browser unload warning and abrupt termination qualifications are **BLOCKED** for real installed profiles. |
| Screenshot routing | **PASS** with Chrome API substitutes for single popup creation, chooser cancellation before mutation, one consented video frame with no audio, track cleanup and successful durable capture before opening a distinct project editor tab. The actual Windows/Linux shortcut, native focus/picker, OS chooser and native image menu are **BLOCKED**. Managed Chrome explicitly rejected unpacked installation due to administrator policy. |
| Contract accountability | **PASS** for schema/catalog mapping and deterministic synthetic sequence replay. Command count is 31/31. Each command has one passing positive and one negative outcome in the sequence, including representative domain errors and schema rejection. Static interactive IDs are mapped 62/62, with 10 additional dynamic control groups and eight data/effect boundary groups described by the generated inventory. Sample fixtures cover cancellation, quota failure and controlled renderer/storage failure. This verifies mapping and the enumerated scenarios. Exhaustive operation-specific negative combinations, every dynamic reachable state, and systematic race/IME/device matrices are **DEFERRED**. |

## Agent maintenance and operating limits

Use the [agent quickstart](DEVELOPER_GUIDE.md#agent-quickstart), [API](API.md), [manual testing guide](MANUAL_TESTING.md), and [versioned sequence](evidence/ui-conformance-sequence.json). CI generates the schema-linked JSON report, command trace and package evidence for the exact checkout. Native chooser, file dialogs, clipboard, rendering, fonts and host responses have explicit external boundaries. Replay is qualified against the same synthetic inputs, controlled outcomes, schema, IDs/seed and Chromium profile. Stable local state is shared by IndexedDB revision, while each trusted view binds its own project ID. No production listener, diagnostic panel, telemetry, worker integration, Stripe activation, merge or release authority is added.

Remaining manual gates include authorized installed upgrade paths, Windows/Linux shortcut and native picker, original bytes and host denial on real websites, actual Chrome zoom and side-panel interaction, broader assistive technology, and native close behavior. Do not claim full installed qualification or treat representative measured coverage as exhaustive.

## Recorded local validation

The final build passed all **23** test cases, with zero skips or failures. Type checking, the dependency audit (zero reported vulnerabilities), both replay paths, both ZIP/member audits and SHA-256 verification also passed. The generated fixture observed 13 distinct error codes. The quota-failure UI test separately proves recovery from `STORAGE_FULL`.

| Package | SHA-256 |
| --- | --- |
| Standard `snipar.zip` | `232ddcbff46e69d99e3e891215bf6eea5925a23b0186925de3b23da6c6695377` |
| Local QA `snipar-dev.zip` | `408504618baf9e2e881c3da70e6b70c3bd3f7cdb04a93648e8fbc92ad81d5afe` |
