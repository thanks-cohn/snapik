# Checkpoint, documentation and continuation protocol

This branch contains the Codex work order; it is not evidence of implemented application or successful testing. First implementation checkpoint belongs to the next Codex development run.

## Checkpoint/handoff template (create/update actual IMPLEMENTATION_STATUS.md)

- Date, repository, branch and exact commit; clean/dirty state; baseline and environment (OS, Chrome, Node/package tool, permissions and available runtime).
- Checkpoint (M0/M1/M2/M3/M4/P01) and concise what genuinely works.
- Requirement IDs from ACCEPTANCE_MATRIX.md, code/schema/artifact paths, status, evidence/test proof scope; deficits, unsupported and blocked cases, error/failure trace and reproducible command.
- Exact commands run, exit codes, counts, failures/skip reasons, seed/schedule/fixture hashes, artifact package path/checksum (if produced). Record actual outcomes, no theoretical build instructions labeled verified.
- Architecture decisions: choices with reasons, alternatives and tradeoffs, evidence and reversibility, compatibility/invariants/migrations/security; link ADR and relevant contract version. If target unavailable, document requirement and real verification step.
- User documentation: actual installation/launch steps, features, keyboard settings/capture consent limitations, image & font intake, layering/editing, safe redaction/export, storage, backup/recovery, paid-feature locked state and troubleshooting. Use screenshots only when genuine; mark unsupported platforms/behaviors. Dev docs: clean-checkout commands, project layout, runnable API/schema examples, destination registration and harness discover/run/replay, permission/security/privacy, changelog and license notices. Every claimed feature maps to executable evidence.
- Remaining tasks with explicit ordering: next three concrete tasks, outputs/acceptance, dependencies or owner decisions; identify whether current checkpoint builds/tests, any work-in-progress code, and exact starting commit. Do not leave half-written placeholder APIs in a release package or hide a failing result.
- Real Stripe integration/test-mode and provider deployment are explicitly deferred; preserve compatibility seam. No live configuration, remote service or store submission authorized.

## ADR template

Create numbered ADR in docs/decisions/ with Title, Status (proposed/accepted/superseded), Date, Context + constraints, Alternatives considered, Decision + rationale, Implementation pointers, Evidence and verification, Consequences/tradeoffs, Security/privacy and compatibility/migration impact, Revisit trigger, Supersedes/related decisions. Update docs/DECISIONS.md index; never rewrite accepted history silently. Include choices for toolchain, schema/validation, state/routing, storage atomicity, browser capture, font/render profiles, entitlement adapter, integration contract and resource budgets.

## Copy-ready continuation request

> Open thanks-cohn/snapik on attempted-one-shot at the documented last verified commit. Read AGENTS.md, CODEX_REQUEST.md, design and implementation directives, and IMPLEMENTATION_STATUS.md plus actual evidence. Re-run the exact clean verification commands and reproduce any first failure with its recorded seed/schedule. Do not redo accepted architecture or delete working features, loosen security, gate free editing, or invent new payment configuration. Fix evidenced regressions first, then complete the next highest-priority unchecked free requirement or deliverable using the shared programmatic command/resource/delivery engine, harness, and centralized capability provider seam. Write the missing tests and docs, record ADRs for real decisions and clearly distinguish simulation from real installed-package results. Commit a known-good checkpoint, update status/next tasks, keep the branch reviewable. No merge to main, publishing, real payments, or live integrations without explicit authorization.