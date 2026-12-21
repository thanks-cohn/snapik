# Agent-accessible application and simulation harness

**Owner-required design baseline v0.2** — not yet implemented. The application must be operable and verifiable by Codex, any compatible automation agent, and human developers without reverse-engineering GUI internals. This is an engineering architecture requirement for the initial release, not a premium feature. Real user-facing automation is a separate product surface; the internal test harness is never shipped as an unrestricted privileged interface.

## 1. Architecture: one application, multiple adapters

```mermaid
flowchart TD
  CLI[Agent CLI / test runner] --> DISPATCH[Typed application dispatcher]
  GUI[Chrome GUI / capture actions] --> DISPATCH
  DISPATCH --> DOMAIN[Pure state transitions / policy / invariants]
  DISPATCH --> EFFECTS[Explicit effect ports]
  EFFECTS --> REAL[Real Chrome rendering storage purchase adapters]
  EFFECTS --> SIM[Seeded fake clock scheduler effects faults]
  DOMAIN --> INSPECT[Safe snapshots / transition records]
  EFFECTS --> INSPECT
  INSPECT --> EVIDENCE[Assertions / coverage / replay artifacts]
```

No duplicate business rules in test mocks, DOM click handlers, development-only implementations or simulated payment services. A single command dispatcher invokes the real application handler; substitute effect adapters only at the boundary. The core reducer remains pure, domain policy separate from acquisition/platform effects. Model external effects as explicit intents with correlation IDs, inputs, preconditions, outcomes, deadlines and recovery states. The GUI renders observed state and dispatches the same commands as the headless runner. GUI-only concerns such as pointer focus, rendering controls and accessibility are separately enumerated/tested; not everything should be forced into persistent state. Actual Chrome API mediation and user consent remain required.

## 2. Discoverability and semantic coverage

Versioned machine-readable catalog in a proposed `agent/` directory with JSON schemas and stable IDs. Generate or verify it against actual command registrations, effect handlers, reducers and test inventory. An agent starts with a single entry point, without needing memory of this conversation or private source context.

- `describe`: project identity, build/schema/API versions, test profiles, available capabilities, adapter mode and documented limitations.
- `catalog`: every in-scope operation and state transition, effect, invariant, required permission/entitlement, allowed payloads, preconditions, output/errors, expected side effects, responsible module, implementation evidence, tests and support state.
- `inspect`: read-only sanitized snapshot of an explicitly selected synthetic session, project revision, layer/inbox/font/job states, command history digests, entitlement status, settings, storage usage, adapter health, pending effects and state hashes. Separate data from view state; expose no raw private images/text, file paths, secrets or live user profile by default.
- `plan`: validate scenario inputs and show expected actions, effects, required fixture assets, seed, resource/time budget, and capability requirements before execution.
- `run`: execute allowlisted scenario in disposable environment, capture actual observations and compare to oracle; support single operation, journey, suite and seeded generator.
- `replay`: verify input build/fixture hashes; replay recorded command sequence, seed, initial snapshot, virtual clock and ordered external responses/fault schedule; emit divergence at first mismatch.
- `check` / `coverage`: evaluate declared invariants; report mapped/implemented/covered/qualified/blocked operations, transitions, error outcomes and effects; no ungrounded percentage or mark of proof.
- `diff`: compare safe snapshots, canonical hashes, traces, artifact output and performance across runs or versions; distinguish intended migration from unexplained drift.

Use a semantic relationship map (requirements → capability → operation → transition/invariant → module → effect → test → evidence → incident/fix). Keep stable semantic IDs even if file names change; coverage can be partial/unknown and must say so. File addressability alone is not behavioral qualification. A command or meaningful branch missing from the catalog fails CI or requires a recorded review exception. Avoid a separate manually maintained graph that drifts; generated registration inventory and reviewed relations have explicit provenance. Do not copy private implementation from other products.

## 3. Proposed developer CLI and contract

Illustrative names, not runnable until implemented and documented in CONTRIBUTING.md. A single local executable should run in ordinary CI with standard JSON outputs and human-readable summary; no LLM, network, browser account or payment required for headless simulation.

```sh
snipar-test describe --json
snipar-test catalog --kind operation --json
snipar-test plan scenarios/first-export.json --json
snipar-test run scenarios/first-export.json --seed 421 --report out/run-421
snipar-test generate --profile customer-journeys --seed 421 --sessions 10000 --budget-ms 900000
snipar-test replay out/run-421/replay.json
snipar-test coverage --json
snipar-test qualify --profile installed-chrome
```

Package scripts may wrap this CLI. No remote RPC, arbitrary script eval, shell execution within scenario, arbitrary filesystem operation or unrestricted browser automation endpoint. Run modes: offline simulation, local integration with real IndexedDB or rendering, fresh installed Chrome, isolated Stripe test mode, manual OS/consent steps. A mode never silently substitutes mocks when it claims live verification. Results contain PASS/FAIL/BLOCKED/SKIPPED/UNSUPPORTED and correct nonzero exit status for failing or unqualified required gates. Dry-run never mutates. Test UI can display scenario results in developer builds, but production packages must not include fault injector or test secrets.

## 4. Deterministic simulation engine

Inject explicit clock (monotonic and wall-time), seeded PRNG, ID generator, scheduler, effect executor and environment capabilities. Real entrypoints supply production adapters; test composition root supplies virtual ones. No Date.now/Math.random/uncontrolled timeout in deterministic domain logic. Persist the random seed **and resolved choices/order**; replacing generator/toolchain must not change archived concrete replay. Explicitly advance virtual time, deliver/hold/duplicate/reorder events, and model cancellation, before/after transaction commit, worker termination, startup, reload, browser shutdown and recovery. Simulate long durations without wall-clock waiting, but measure actual system latency only in real integration. Bound per-session commands, memory/disk, generated count, effect timeout and total runtime; support continuous repeated seeded runs and overnight soak until configured budget or explicit cancellation. Stop on critical invariants, preserve artifacts and shrink counterexample without changing reason. Resource limits tested, not bypassed.

Customer model includes first install, returning user, busy multi-workspace user, offline user, device resource limits, new installation/recovery, free user, premium purchase and refunded/revoked state. Synthetic user sessions are independent unless explicitly connected by a scenario; they have IDs, seed, settings, fixtures and storage namespace. Test a fresh and upgraded data schema, returning sessions after restarts, concurrent commands from two workspace clients, and conflicting delivery order. Distinguish deterministic reducer from nondeterministic real browser effects; observed real effects record sanitized outcome and timing for supported replay, not fake OS behavior.

## 5. Scenario format (illustrative v1)

```json
{
  "scenarioVersion": 1,
  "id": "intake-restart-export",
  "seed": 421,
  "profile": "simulated-chrome",
  "initial": {"install": "fresh", "entitlement": "free", "fixtureSet": "synthetic-v1"},
  "steps": [
    {"op": "intake.request", "args": {"slotId": "slot-1", "source": "fixture-image"}},
    {"effect": "storage.commit", "fault": "interrupt-before-commit", "occurrence": 1},
    {"lifecycle": "worker.restart"},
    {"op": "intake.retry", "args": {"slotId": "slot-1"}},
    {"assert": "inbox.durableExactlyOnce"},
    {"op": "project.createFromInbox", "args": {"slotId": "slot-1"}},
    {"op": "redact.add", "args": {"rect": {"x": 4, "y": 4, "width": 16, "height": 8}}},
    {"op": "export.execute", "args": {"format": "png", "width": 256, "height": 256}},
    {"assert": "export.opaqueMaskAndNoSourceMetadata"}
  ]
}
```

Actual operation registry names, DTOs, target IDs, command IDs, expected revisions, and assertions must be defined by corresponding executable schemas. Scenario may refer to prior output handles through a restricted typed reference resolver rather than code; omitted contextual fields explicitly resolved by deterministic harness and recorded in trace. Scenario authoring never executes arbitrary strings. Step order, error expectation, deliberate permission/consent effects, deadlines and required assertions are explicit. Fault injection must occur at the named effect boundary and occurrence, not unspecified mocks.

## 6. Journey matrix and adversarial schedules

| Journey | Variations/failures to simulate | Mandatory invariants |
| --- | --- | --- |
| Install, onboarding, return | no network, stale settings, update, clean/reset/migrate, abrupt close | free ready without account, defaults observable; no data loss |
| Acquisition | capture shortcut slots 1/2, foreground/background, denied/cancelled picker, expired token, lost encoder, unsupported URL, duplicate intake, occupied slot, hold cancellation | capture only after consent; no overwrite/duplicate asset commit; terminate tracks |
| Editing | 1/many images, crop layers/canvas, text, font missing/malformed/add/remove/reload, resize, reorder, opacity, undo/redo, simultaneous sessions | originals immutable; valid revisions, lock semantics, exact undo/replay, no paid cap |
| Export | format/resolution/matte, redaction, cancel, memory/codec failure, invalid settings, partial write, filename collision | no hidden downgrade; correct pixels/metadata/profile; no success on incomplete output |
| Recovery | quota, corrupt/missing asset, interruption at each await/effect boundary, migration failure, restart/retry, duplicate delivery | transaction atomicity, explicit error, prior durable data available, bounded retries |
| Checkout | quote 499 USD cents, cancel, duplicate clicks, lost response, failed/delayed verification, pending payment, retry/restore, backend unavailable, invalid signature and cross-product receipt | no real charge in harness; no early/double entitlement; canonical quote; free unaffected |
| Premium lifecycle | offline cached entitlement, reinstallation, expired/revoked/refund, old receipt, recovery mistaken key, two devices, queued job failure | safe downgrade, standard project export/backup preserved; no test issuer accepted in production |
| Adversarial input | malformed image/font/project, huge dimensions, invalid commands and messages, archive traversal, stale versions | bounded resources, deny unauthorized effects, no untrusted execution, actionable errors |
| Long-running sessions | repeated acquisitions/edits/deletes, restart loop, seeded random sequences, full queue/backpressure, low disk | no leaks/excess growth, no stuck jobs, no unexplained state changes |

Combine curated end-to-end journeys, model-based state machine generation, property-based command sequences, pairwise boundary combinations and finite-state exploration of deliberately bounded critical submodels (intake/commit, export, purchase/recovery). For critical concurrency race combinations enumerate bounded schedules rather than depend on luck. Build independent invariants/oracles; identical implementation and test oracle is not independent validation. Include mutation tests or intentional injected defect examples to prove that tests actually fail when redaction, permission, transactional or entitlement invariants break. Generate both valid and invalid actions, explicit rejection semantics and recoverable sequences. Counterexample minimization must preserve failing invariant and event schedule.

## 7. Evidence and proof scopes

Every run produces `manifest.json` (build commit/digest, toolchain, profile, adapters, versions, fixture digests, seed and budget), `scenario.json` (resolved steps), `events.jsonl` (ordered command/effect/result IDs, logical time, correlation, errors), `before.json`, `after.json`, `assertions.json`, coverage summary with unmapped/unqualified cases, artifact checksums, and `replay.json` with exact concrete sequence and fault schedule. Friendly Markdown summary must link machine-readable records. Retain failing counterexamples as regression fixtures with sanitized synthetic data, not real customer content. Preserve prior failure evidence and independent retest; don't delete failing evidence to turn a dashboard green. Distinguish state equivalence vs pixel/byte equivalence, real installed package vs browser fixture vs pure simulation, detected issue vs inferred risk. CI reports duration, attempts, first failing transition and exit codes. No “100% tested” claim unless scope and denominator are explicit; no finite test suite proves absence of all bugs.

## 8. Mandatory release gate and minimum targets

These are proposed test budgets/acceptance targets, measured and adjustable only through documented evidence/owner review.

1. Every declared v1 operation, supported transition and error class maps to executable tests or explicit blocked status; zero unsupported/unqualified required capabilities at launch. Every mandatory free/premium journey has at least success, cancellation/failure and restart/recovery coverage wherever relevant.
2. All changed deterministic domain tests, schema checks, state-machine invariants and command/effect registry checks run locally and in CI; seed reproducibility demonstrated across clean environments. Critical pure submodels have enumerated bounded schedules; critical error paths tested, not merely happy-path line coverage.
3. Fast PR suite + deeper nightly seeded generation (initial target ≥1,000 synthetic sessions nightly, ≥10,000 for release candidates across profiles; record actual completed counts, runtime and coverage, choose resource budgets after M0/M1). Configurable indefinitely repeated runs are supported, not unbounded per-run execution. Fixed corpus plus novel seeds; retain minimal failing sequences for subsequent runs. Long-duration soak/fault churn and real latency measurements require separate evidence. No retrying flaky mandatory tests until green without recording failure and remedy.
4. Run GUI-to-dispatcher parity on actual unpacked and packaged Chrome extension with synthetic profile. Verify each required workflow across supported OS/browser matrix; permission dialogs and true global shortcuts need real/manual evidence when automation cannot provide it. Real platform capture, media, fonts/renderer, IDB, download, restart and update behavior are never considered verified solely by simulation.
5. Commerce: deterministic fake adapter tests without live charges; separate Stripe test-mode qualification of actual integration and recovery; production issuer cannot accept test tokens. No production Stripe transaction or publication from agent harness. Run high-volume synthetic sessions only against local fakes, not Stripe's sandbox or a live service.
6. No open critical/high security/data loss bug or required failing/blocked/replay-divergent gate. Evidence includes unsupported/skipped paths and owner sign-off for genuine optional deferrals. A clean independent agent must be able to follow docs, run tests and inspect/replay a deliberately failing scenario using only cloned source, pinned tools and synthetic fixtures. This independence test belongs in M1 before GUI growth and at every release candidate.

## 9. Engineering implementation order

M0: write command/effect schema, proof-level taxonomy, fault/clock adapter contract, state-machine scope and example synthetic journey; validate CLI feasibility and browser evidence method.
M1: minimal runner, registry, inspector, deterministic simulation, fake adapters, trace/replay, independent invariant and failure-minimization; add actual test commands before editor. Establish one headless acquisition→composition→export vertical slice and duplicate/restart fault regression.
M2/M3: each new feature delivers GUI command integration and catalog/scenario additions simultaneously; parity tests demonstrate no core logic hidden in GUI. Add model-based generation against supported registry, persisted session/recovery and failure tests.
M4: install/package qualification, browser matrix and CI launch gate, reproducibility evidence, clean-agent test.
M5: checkout/restore simulation and Stripe test-mode qualification, premium operations, batch scheduling/fault tests. Free launch never requires live payment. No partial implementation advertised as complete.

This design makes behavior systematically inspectable and testable. It cannot guarantee literal exhaustive testing of arbitrary real-world combinations, drivers, websites, browser changes or future users; those require ongoing validation and documented compatibility.