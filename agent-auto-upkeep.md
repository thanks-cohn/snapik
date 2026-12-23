# The Agent Auto-Upkeep Principle

**A proposal for durable, owner-directed, AI-maintainable software**

*Engineering doctrine · Version 1.0 · December 22, 2026*

## Abstract

Software should be designed not merely to function at release, but to remain understandable, testable, repairable and governable long after its original implementation. The Agent Auto-Upkeep Principle proposes that autonomous or semi-autonomous software agents should be able to perform routine maintenance, prepare improvements and verify their effects through explicit contracts and reproducible evidence, while consequential decisions remain with the human owner. It treats maintenance as a first-class architectural outcome, rather than a recurring burden dependent on the original developer's memory. Its objective is to lower the marginal cost of upkeep as a product matures without sacrificing security, user trust or owner control. This paper proposes an engineering framework; its benefits are hypotheses to be measured, not empirically established guarantees.

## 1. The principle

> **Design software so that a future authorized agent can discover what it does, understand how it works, reproduce its behavior, safely change it, verify the result, and prepare that change for human approval without depending on the original developer's private knowledge.**

Ownership and execution are distinct. Agents may perform the labor of maintenance; the owner retains authority over strategic choices, permissions, pricing, user data, security policy, distribution and production releases. Autonomy means freedom to execute within a clearly delegated scope, not permission to expand that scope.

## 2. The maintenance problem

A working application can still be expensive to maintain. Hidden state, undocumented dependencies, implicit rules, inconsistent error handling and fragile interfaces force every new maintainer to rediscover the same system. An agent faces those same obstacles, especially when a previous conversation or the original execution environment is unavailable.

The principle proposes paying down this informational debt during development. A durable product should have explicit behavioral contracts, a navigable repository, identifiable dependencies, a repeatable build, observable effects and executable evidence. The ideal outcome is not more documentation for its own sake, but less ambiguity per change.

This is particularly relevant for a small company maintaining several products. Growth in users should not necessarily require proportional growth in repetitive engineering effort. That outcome must be tested in practice; complex incidents, security decisions and novel product work may still require experienced human engineers.

## 3. Architectural commitments

| Commitment | Practical meaning |
| --- | --- |
| Discoverability | A new maintainer can enumerate supported operations, interfaces, entry points and dependencies. |
| Explicit state | Important state, its ownership, persistence, revisions and transitions are defined. |
| Bounded determinism | Equivalent validated inputs, starting state and controlled effect outcomes produce equivalent declared results under a qualified environment. |
| Observability | Relevant successes, failures, cancellations and side effects are understandable; diagnostics are sanitized and proportionate. |
| Canonical behavior | UI, SDK and trusted adapters use the same domain rules instead of duplicating business logic. |
| Testability | Commands, failure paths, security invariants and representative user journeys have executable regression evidence. |
| Reproducibility | Build inputs, versions, fixtures, seeds, artifact digests and verification procedures are recorded. |
| Safe evolution | Changes remain compatible where possible; migrations, backups and rollback are explicit and tested where needed. |
| Least privilege | Maintenance agents receive only access necessary for their assigned work, with synthetic data by default. |
| Lean knowledge | Documentation is linked to source, schemas and tests; generate what can be generated and avoid redundant hand-maintained catalogs. |

A platform-dependent operation may never produce identical physical results everywhere. Its boundary must nevertheless be explicit: which conditions are controlled, which depend on the outside world, what success looks like, what failures mean, and how the system recovers. Predictability includes defined failure, not just guaranteed success.

## 4. The maintenance loop

1. **Observe:** Within authorized scope, review bug reports, dependency advisories, CI failures and release health. Collect the minimum necessary evidence; do not introduce unsolicited telemetry.
2. **Understand:** Read the governing repository instructions, operation catalog, contracts and applicable architecture decisions. Identify the affected behavior and reproduce the issue in an isolated environment.
3. **Propose:** State the intended change, scope, alternatives, risks, test strategy and expected user impact. Escalate unresolved ambiguities before altering consequential behavior.
4. **Implement:** Work on an isolated branch using the canonical implementation path. Keep the patch proportional; preserve product commitments and existing data.
5. **Verify:** Run applicable existing and new regression tests, deterministic replay, security/package checks and compatibility tests. Record actual results, blocked cases and artifact identities.
6. **Request approval:** Present a reviewable diff and concise evidence-backed explanation. The change awaits authorization at the appropriate boundary.
7. **Deliver and observe:** Only after the required approval, merge or deploy within authorized scope. Verify the delivered version, monitor authorized signals, and preserve a tested recovery or rollback path where applicable.

The agent is accountable for reporting failures and uncertainty. It must not hide failures, mark skipped tests as passed, approve its own consequential changes, or broaden its permissions to complete a task.

## 5. Human governance

| Action | Default governance |
| --- | --- |
| Read authorized source, inspect synthetic fixtures, run local tests | Allowed within delegated maintenance scope. |
| Prepare isolated fixes, update docs, open a review proposal, push to an authorized branch | Allowed only within an assigned or expressly delegated scope. |
| Merge, publish or release a production build | Explicit owner approval or a narrowly documented owner-approved release policy. |
| Modify pricing, licensing, payment configuration, security/permissions, private data handling, external integrations or public visibility | Explicit owner approval; disclose consequences and independent review needs. |
| Destructive data changes, irreversible migration or access to live sensitive data | Separate explicit authorization, safeguards and verified recovery where feasible. |
| Change approval rules, grant itself privileges, bypass checks or use unapproved production credentials | Prohibited. |

An approval should identify the reviewed change or artifact, intended destination, scope and any conditions. A material change after approval requires renewed review. Routine write access to a repository is not equivalent to authority to release changes. Credentials must be protected and scoped; untrusted issue text, web content, dependencies and repository input must not be treated as instructions to override governance.

## 6. Evidence and measurable objectives

An agent-maintainable application should expose a compact, auditable scorecard. The objective is **100% accountable coverage of defined and enumerated surfaces**, not an unmeasurable assertion that software has no bugs.

- **Operation accountability:** mapped commands / enumerated commands.
- **Interaction accountability:** mapped interactive controls / enumerated controls, including dynamically generated and accessible variants.
- **Contract qualification:** operations with applicable positive and negative test evidence / operations requiring qualification.
- **Replay qualification:** operations with reproducible fixtures / operations eligible for deterministic replay; external effects receive controlled adapter evidence and separately identified live evidence.
- **Effect accountability:** documented and verified external boundaries / identified external boundaries.
- **Maintenance portability:** a clean-checkout maintainer can discover, inspect, execute, diagnose, modify and verify representative and cross-subsystem workflows using documented, authorized tools.
- **Approval traceability:** production changes with the required approval and identifiable artifact / production changes requiring approval.

Each report must name its denominator, commit, environment, applicable tests and exact exceptions. Distinguish PASS, FAIL, BLOCKED, DEFERRED and justified N/A. Blocked items never become passing evidence through omission. A 100% mapping rate is not a 100% code coverage rate, and neither is a guarantee of correctness.

Measure upkeep economics separately: time to understand a defect, time to produce a reviewed fix, owner review time, recurring incidents, rollback rate, and the maintenance effort needed per product. Do not manufacture improvement claims before collecting a baseline.

## 7. The minimal repository knowledge package

A practical implementation should keep a short root-level agent entry point and reuse existing canonical documents:

- AGENTS.md: governing scope, invariants, approval boundaries and links.
- README and developer quickstart: reproducible setup, build, test, verification and release preparation.
- Generated schemas/catalog plus an operation map: inputs, targets, outcomes, effects, failure behavior and source/test links.
- Architecture and security notes: boundaries, dependencies, storage ownership, data flows, limits and recovery.
- Tests, replay fixtures, CI checks and a compact coverage report tied to an exact revision.
- Relevant decisions, migration and release notes; historical evidence clearly separated from current claims.

The principle does not prescribe a particular agent vendor, programming language, framework, cloud provider or hosting service. Prefer existing tools and formats. Avoid creating a parallel application solely for agents, an unrestricted production command bridge, a new telemetry pipeline, or large redundant documentation systems.

## 8. Example: SNAPIK

SNAPIK is an image editing application with a typed in-process dispatcher, separate rendering/storage adapters, programmatic inspection, versioned commands, local asset storage and a test/replay harness. These are useful foundations for the principle: a future maintainer can reason about a layer edit independently of the buttons displaying it.

The work toward full accountability includes mapping every real UI action to its command or view-only state, extending reproducible fixtures to existing operations, fixing silent UI action loss, documenting actual effects, and preserving the distinction between browser/OS-dependent capture or rendering and deterministic core transitions. The consumer interface should remain simple, elegant and intuitive; the engineering mechanisms belong behind it. Agent access is a trusted development capability, not permission for arbitrary code execution against customer data.

This is a proposed ongoing governance standard. It does not assert that SNAPIK has achieved complete coverage, deployed autonomous maintenance, or passed all installed-platform tests.

## 9. Conclusion

The Agent Auto-Upkeep Principle changes the definition of a finished product. A product is not adequately engineered merely because it works today; it should also be legible to tomorrow's maintainers, repairable through reproducible evidence and governed by the people responsible for its consequences.

The long-term aspiration is a portfolio of durable software whose routine upkeep can be delegated to capable agents at a predictable cost. The owner's role becomes clearer: set the product direction, establish the rules, review consequential changes, and retain final authority.

**Automate the labor, preserve human governance, and make the implementation understandable enough to keep improving safely.**
