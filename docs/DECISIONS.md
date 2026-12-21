# Architectural decisions register

Status terms: proposed (review needed), accepted (owner/engineering sign-off), superseded (link replacement), rejected. Product constraints below reflect stated direction; engineering decisions remain proposed until spikes. Never present proposed technology as implemented.

| ID | Decision | Alternatives/tradeoff | Status / validation |
| --- | --- | --- | --- |
| ADR-001 | Browser-independent typed reducer and app ports; Chrome adapter first | UI-centric editor quicker initially but couples automation, storage and migrations | Proposed; headless vertical slice M1 |
| ADR-002 | Versioned own document schema rather than canvas library serialization | Direct library serialization saves initial code but risks incompatible future versions | Proposed; round-trip across renderer adapters |
| ADR-003 | Content-addressed immutable assets + IDB revisions/transactions | In-memory blobs, localStorage or direct overwrite are fragile; IDB adds migrations | Proposed; worker interruption and CAS spike |
| ADR-004 | Logical state determinism, profile-qualified raster/byte determinism | Native browser raster fast but OS-font/codec variation; pinned software/WASM adds size and implementation cost | Proposed; cross-platform goldens and documented profile |
| ADR-005 | Secure masks distinct from ordinary layers; raster export after scaling | Visual overlays/blur attractive but may retain underlying sensitive content | Required product security design; negative and pixel tests |
| ADR-006 | Two initial intake slots, arbitrary count in model; unrestricted normal editable layers within device budgets | Hardcoded two-item schema simpler but forces migration and premium pressure | Required product design; >2 synthetic fixture and >5 layer project |
| ADR-007 | Free essentials, privacy, backup, basic programmatic command interfaces; premium breadth/scale | Artificial limits/remote checks threaten adoption and long-term trust | Owner direction; ENTITLEMENTS.md |
| ADR-008 | Local-first, explicit permission and data access; no remote code | Broad host permission easier but dangerous and review friction | Required; real-browser feasibility and network audits |
| ADR-009 | Local font bytes/FontFace with content identities; bundle curated licensed faces | System fonts or remote CSS may vary or require network; font package size | Proposed; font format/license verification |
| ADR-010 | Declarative commands and recipes, no arbitrary code/remote RPC | A generic JS scripting console is flexible but unsafe under extension policy | Proposed; strict schemas and dry-run tests |
| ADR-011 | Native companion and broader browsers deferred, ports already independent | Native-first broad capture but more installation/publishing overhead | Proposed; prove Chrome restrictions, revisit only with evidence |
| ADR-012 | Release QA on installed packages plus reproducible evidence | Mocks alone miss Chrome/OS/service worker failures | Required quality discipline |
| ADR-013 | $4.99 USD one-time purchase through ReDown-style Stripe Checkout and activation/recovery; product-specific identity | New purchase architecture adds unnecessary rework; shared credentials/entitlements risk cross-product access | Owner-approved product direction; qualify actual integration before launch |
| ADR-014 | Agent-first executable application interface, deterministic simulation, model-based journeys, fault injection and trace replay | Retrofitted UI automation cannot cover all meaningful state/fault transitions, and mock-only tests miss real platform behavior | Owner-required; HARNESS.md, headless M1 before UI feature growth |

## Decisions needing owner approval

1. Final brand **Snipar**, repository currently `snapik`; name/trademark/domain check and whether to rename repository later. Do not rename without owner approval.
2. Repository is public. Whether executable source should be private/proprietary or publicly licensed; this proposal does not establish a source license or permission to redistribute. Decide before committing product code or third-party assets; no secrets in repository.
3. Initial UI visual language, exact bundled font set and accessibility review.
4. Launch platforms/minimum Chrome version: qualify Windows/Linux and macOS only where actually tested. Scope of default keyboard shortcuts and hold opt-in.
5. Premium functionality launch order; $4.99 USD one-time and ReDown-style Stripe purchase/restoration are approved. Exact Stripe product configuration, entitlement policy, refund policy, covered updates, tax handling and any recurring service separation remain to be qualified/approved.
6. Exact resource and history budgets, supported file/codec matrix, performance reference machine and qualified deterministic renderer versions.
7. Whether future public user-facing CLI/native companion and automatic direct Google Fonts download is warranted; foundation supports adapters but feature commitments require a review.

Record each confirmed decision as a standalone ADR with context, options, decision, consequences, status/date, compatibility impact, evidence and revisit trigger. Add deprecation timeline and replacement for superseded decisions. Do not silently rewrite design history.