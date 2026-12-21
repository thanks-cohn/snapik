# Resource routing and future integration API — implementation directive

The owner requires an evolvable, standardized, predictable application infrastructure. Snipar is the initial product lens, not a restriction on possible future applications. Define contracts before creating GUI-bound feature implementations. This directive refines ARCHITECTURE.md and CONTRACTS.md; wire the in-process interface now and define versioned external transport semantics. Endpoint examples below are **proposed contracts**, not live addresses or implemented services until conformance evidence exists.

## 1. Separate resource, destination, placement and presentation

```
acquire input → validate / normalize → immutable resource repository
       → typed DeliveryIntent → destination registry / adapter
       → precise placement outcome → optional UI presentation effect
```

A resource is a typed entity with stable ID, schema/media type, verified byte identity, declared metadata and reference policy. First resource categories are image assets, font faces, editable documents, export artifacts and validated recipes. Content-addressed bytes stored independently from inbox/view. New resource kinds are introduced through versioned registered validators/codec/migrations, not arbitrary untrusted dynamic code. Do not encode resource ownership as one GUI window. Never force a font into an image slot or derive code behavior from file extension only; validate supported data.

Destination descriptors are stable typed references, not raw paths or arbitrary URLs. Initial adapters: workspace inbox slot/collection, workspace project/layer, workspace font library, local export/save/copy as applicable. Future adapters: a separately approved extension/native app, window, workspace, object store, local file destination, authenticated service or other application defined by compatible registry entry. The core must neither know Chrome window IDs nor hardwire two inbox slots. Default product config provisions two intake slots, free workspace behavior, default image and font routes, foreground/background/open-if-absent; it is data, not a fixed count/closed future destination. A registered destination advertises accepted resource kinds, valid placement schema, supported focus behavior, needed permissions/capabilities, inspection and retry semantics. Product routing policy resolves defaults and checks eligibility; adapters own navigation/location/permission-specific effects. Separate source import, placement, and delivery acknowledgement. A duplicate/failed/cancelled delivery must be observable and idempotent; do not lose durable resource merely because an optional window focus failed. Fonts go to font library + selector, not a special-case in capture logic.

Proposed conceptual schema:

```json
{
  "apiVersion": 1,
  "intentId": "delivery-example",
  "resource": {"kind":"image", "id":"asset-example"},
  "destination": {
    "kind":"workspace.inbox",
    "id":"inbox-default",
    "placement":{"slotId":"slot-1"}
  },
  "presentation":{"focus":"foreground"},
  "expectedDestinationRevision": 2
}
```

Return explicit delivery receipt: destination/type, actual placement, revision, status, safe error/conflict, recoverable handle, optional presentation outcome. Atomic write/CAS where local; external deliveries cannot pretend atomic across destinations, use explicit durable pending state, idempotent retries/acknowledgment and compensating user-visible outcomes. No silent replacements or best-effort success masking.

## 2. Stable programmable interface

Adopt one authoritative versioned schema registry and runtime validation, derive typed SDK, machine-readable operation catalog and reference documentation from it. Public product API semantics independent of transport, UI, Chrome version, rendering implementation and future monetization. Application dispatcher validates operation schema, authorization/capabilities, target existence, expected revision and idempotency key before any side effect. Pure reducers and storage interfaces preserve deterministic replay. UI, headless SDK/harness, future CLI, native messaging, external browser integration and later authenticated API transports invoke same application service. Never put API logic in DOM or make external users automate mouse clicks.

Illustrative endpoint projection for a future REST-compatible adapter; implement equivalent in-process operations now and document actual schema examples and errors. Do not require a network listener for initial Chrome product, but do not architecturally forbid listeners, HTTP, native messaging, or external app integrations. The owner may approve and add any qualified transport later. Browser extension cannot be assumed to function as an arbitrary HTTP server; qualify browser/native/server choices before exposure. Routes are descriptive protocol paths, not preconfigured services.

| Method / resource | Operation intent | Output and safeguards |
| --- | --- | --- |
| GET /v1/capabilities | Discover supported resource types, operations, formats, destinations, schema versions and current availability | Machine-readable capability descriptors, no secret or resource contents |
| GET /v1/operations | List operation definitions, effects and schema refs | Versioned catalog, explicit availability |
| GET /v1/destinations | Enumerate authorized destinations and placement metadata | Only caller-authorized handles; no arbitrary privileged discovery |
| POST /v1/resources | Import explicit selected file/image/font/stream | Validated immutable resource ID, MIME/digest/dimensions; bounded transfer; explicit ownership |
| GET /v1/resources/{id} | Inspect resource metadata | Scoped, sanitized metadata; body delivery separate |
| GET /v1/resources/{id}/content | Read authorized resource bytes | Explicit read grant, bounded transfer and correct media type |
| POST /v1/deliveries | Route resource to an authorized destination/placement | Idempotent delivery receipt or pending job/conflict; presentation separate |
| POST /v1/projects | Create project | Project ID, revision and schema version |
| GET /v1/projects/{id} | Inspect authorized project state | Versioned snapshot/revision; capability-scoped |
| POST /v1/commands | Execute catalog command/effect with target/revision/idempotency | Typed envelope, explicit committed outcome or job ID, appropriate error |
| POST /v1/exports | Plan/execute explicit raster export | Plan/job/result handle and actual format/dimensions/hash; no hidden upload |
| GET /v1/jobs/{id} | Inspect pending/terminal result, progress | Immutable terminal outcome, retry state |
| POST /v1/jobs/{id}/cancel | Request cancellation | Explicit cancellation/too late outcome |
| GET /v1/events?cursor=… | Read authorized ordered state events | Cursor contract, bounded pagination, recover/expired cursor handling; no raw private content by default |

Do not implement network server merely for this table. Implement executable catalog and operation semantics, adapters and contract tests independent of transport; design transport adapter to translate request status (e.g. 400 invalid, 403 unauthorized, 409 revision/idempotency conflict, 422 unsupported, 429 resource limit, 503 unavailable) to stable typed errors. Version envelopes, schema references, content types and machine-readable API specification (e.g. JSON Schema; OpenAPI projection when HTTP adapter approved). Request/response examples run in conformance harness. Async jobs expose explicit pending/running/committed/failed/cancelled states instead of ambiguous synchronous success. Add pagination/streaming as capacity demands; no hardcoded finite application cardinality. Configurable/measured per-job safety limits, timeouts, backpressure and scopes remain necessary; report details and remediation. Do not conflate safety budgets with paid limits.

## 3. Evolvability and compatibility

- Stable semantic operation/capability/destination IDs and typed schemas; meaningful changes use versioned contracts, migrations and explicit deprecation policy. Additive optional fields are compatible when schema discipline permits; unsupported versions/types get explicit errors, no silent field discard. Data schema, command API, adapter protocol and renderer profile versions are independent.
- Document canonical serialization, ordering, request idempotency, revision conflicts, time/IDs, durable effect receipts, duplicate delivery/errors/cancellation, ownership/visibility scope and byte transfer. Preserve unknown future documents safely; verify archive integrity. No hidden inference of destination/placement, export output quality or permissions.
- Adapter registration is static trusted code at composition root initially; dynamic third-party executable plugins require separate security review, not an arbitrary uploaded script. New adapter implements descriptor and transport/effect methods plus conformance fixtures; swapping/removing GUI adapter leaves core usable. Write a synthetic alternative image/font destination (e.g. test sink) and prove routing both there and to real workspace via same contract; this is a required architectural test, not a shipped integrations claim.
- Versioned headless interface can be used by any agent or other application with synthetic fixtures or authorized resources. Provide actual public API docs, runnable examples and capability catalog; mark external routes not enabled currently. Keep test harness local/dev and distinct from product integrations, no dependence on one AI vendor.
- Gate premium at application dispatch/capability authorization for every transport; transport-neutral error and free alternatives. Never embed fee logic in resource routing, renderer, file schema or core reducer. API clients must not bypass authorization through direct domain-internal calls.

## 4. External integration security without architectural lock-in

Future interoperability is expressly permitted by architecture. A user may explicitly authorize another app to receive selected images/fonts/projects or results, including a network service if appropriate. Privacy-first means **user-controlled** access, not permanent isolation. No unsolicited upload, broad third-party reads, permanent anonymous remote execution, or silent screen capture. Each adapter must specify pairing/authentication, origin/app identity, granular read/write/delivery capabilities, scope by project/resource/destination, expiry/revocation, data minimization, consent/confirmation for sensitive operations, quotas/rate limits, sanitized audit and error behavior. Separate browser internal messages, optional allowlisted external extension messaging, optional native messaging or authorized HTTP transport at composition root. Third-party input is untrusted; verify origin/sender and schema, protect against confused-deputy, replay and unauthorized destination access. Do not route arbitrary URL/path from content scripts or expose test/debug bypasses. Verify permissions and current platform APIs before actual exposure. No server, live external service or open socket required for initial Chrome work order; later implementation may add one without replacing core, subject to owner-approved deployment and security qualification.

## 5. Acceptance

Programmatic import image and font, query capabilities, deliver both through the user workspace adapters, then route selected synthetic resources to a separately registered test destination without changes to core reducer/document schema. Demonstrate focus modes, occupied slot, unsupported resource/destination mismatch, registry failure/permission denial, duplicate delivery, CAS conflict, cancellation, recovery, adapter swap, and authorization + premium parity through shared dispatcher. Docs give exact executable local examples, schema/operation versions, extension points, supported vs proposed external transports, and a migration test. Core has no magic fixed destination counts/paths, UI/window or hardwired vendor dependency. This is architectural readiness, not proof every future adapter works.