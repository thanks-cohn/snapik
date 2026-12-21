# Documentation, development and long-term maintenance

The objective is understandable software that remains maintainable when a future developer or automation agent has no historical context. Documentation is a required part of each feature rather than an afterthought.

## Documentation map and authority

README is entry point; PRODUCT records owner-approved requirements; ENTITLEMENTS records free/premium boundaries; ARCHITECTURE and ADRs define dependencies and reasoning; CONTRACTS defines programmatic behavior; SECURITY, QUALITY and PLATFORM provide implementation constraints; ROADMAP defines completion evidence. If documents disagree, raise a conflict before coding, review owner requirements and update linked material together. Once implementation begins, machine-readable schemas and conformance fixtures are canonical contract artifacts; generated reference docs must not drift. Version docs alongside code. Never claim a proposal is shipped.

## Before implementation

Add CONTRIBUTING.md with exact supported development environment, setup/build/lint/test/format/conformance/extension-load/release commands, directory ownership and review workflow; actual commands must be runnable from clean checkout. Add an AGENTS.md explaining no remote executable code, no broadened permissions without review, pure command core, storage transactions, redaction requirements, preservation of free features, docs/ADR changes and required verification. Add CHANGELOG.md (user-visible and breaking changes), SECURITY.md (public reporting contact chosen by owner, supported versions, disclosure expectations), docs/user/ for intake, keyboard shortcuts, editor, export, fonts, backups and privacy, docs/developer/ for schema API, examples, migrations, diagnostics, release instructions and troubleshooting. Do not invent support contact or final policies. No license/template copied from another product without owner approval.

## Programmatic developer experience

Publish (within repo/distributed docs as appropriate) machine-readable JSON schemas, command catalog with example request/result/errors per command, capability table, project/recipe archive spec, renderer profile IDs, deterministic fixtures and headless test runner. Stable SDK access uses a documented typed API independent of GUI. Every command example should execute against conformance harness, with expected output and error case; test docs examples in CI. Provide scriptable local single-project operations and export manifests; advanced batch orchestration should reuse same mechanism. Maintain a versioned machine-readable semantic/operation catalog and scenario runner, safe state snapshots, seeded generators, explicit effect/fault controls, coverage matrices, and replay bundles. A clean environment must be able to discover and run tests without reading the entire GUI source. See [HARNESS.md](HARNESS.md). No unauthorized remote interface or arbitrary JS. Clearly label internal unstable API vs public supported API and compatibility guarantees. Document install-specific Chrome shortcuts as user configuration, not guaranteed key binding.

## Compatibility and releases

Use semantic versioning for public interface (pre-1.0 unstable only with explicit migrations); track independent persisted schemaVersion and command apiVersion. Compatibility policy proposal: preserve reading prior supported project versions, never silent downgrade. Migrations must be small pure functions, tested with historical real fixtures and malformed data, idempotent or explicitly version-marked; verify backup and migration before destructive cleanup. On unknown future version preserve original and show supported reader versions, do not load and save incorrectly. Keep human-readable changelog, deprecation note and migration guide. Define minimum supported Chrome/browser and OS after qualification; document tested environments not merely intended targets. Archive release source commit, manifest, dependency lockfile, SBOM/license notices, submitted artifact digest and test evidence; never store secret signing keys or user logs.

## Dependency governance

Prefer platform APIs and small audited dependencies; no framework chosen before spike. For each dependency record purpose, exact version, maintenance health, license, binary footprint, fallback strategy and update tests. Bundle permitted executable code in reviewed package, no CDN runtime imports. Remove unused code and dependencies. Security update cadence: review alerts promptly; triage severe vulnerabilities per documented supported versions; do not blindly auto-merge dependency upgrades that alter renderer outputs. Pin renderer/codec/font and schema versions; golden changes reviewed, new profile ID where output behavior changes. Archive old profile compatibility or document migration without falsely promising pixel equality.

## Troubleshooting and transparent diagnostics

User-facing errors explain failed step, safe cause, next action and whether existing data survived. JSON support report is local and opt-in, previewed before share: app build/commit, platform/Chrome version, stage/error name/code, permission/capability statuses, measured storage usage, sanitized diagnostics and timestamps as appropriate. Omit assets, fonts, text, filenames, URLs, tokens, browser history and full raw stack by default. Include correlation ID, deterministic reproduction command with synthetic fixture. Document how to verify global assignment, running browser, picker cancellation, protected capture, denied host permission, missing fonts, quota, storage recovery, mismatch or encoder unavailable. Never advise disabling security or clearing all data as default troubleshooting. No unrequested network telemetry.

## Change checklist

- Link requirement(s), ADR and issue; explain behavioral/compatibility impact and rejected alternative.
- Update typed schemas, validators and conformance examples; test failures as well as success.
- Preserve free covenant and existing project data; permissions/network/entitlement changes require owner review.
- Verify installed package on representative platform for affected behavior; report what was not tested.
- Add docs, changelog, migrations/recovery and support instructions; attach build/test evidence.
- Review accessibility, performance budget and dependency/licensing.
- No merge/release with hidden failing gates or stale docs. Prefer small reviewable commits and reproducible artifacts.

## Longevity principle

Design seams to accommodate future web/native/CLI/render backends while implementing only demonstrated v1 needs. A stable model, tests and migration discipline reduce expensive redesign; no architecture can honestly guarantee zero future rework. Favor explicit, inspectable choices over clever implicit behavior or undocumented shortcuts.