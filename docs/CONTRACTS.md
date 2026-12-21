# Data model and programmatic contracts (provisional v1)

Normative once accepted. JSON examples are design illustrations, not implemented endpoints. Use JSON Schema 2020-12 (or compatible strict validator), generate typed interfaces and shared validation fixtures from one authoritative source. Reject unknown command fields; for future unsupported document versions open read-only or reject with recovery guidance, never silently drop fields. Schema version, command version, renderer profile and release version are independent.

## Document model

Example canonical project snapshot (coordinates in document pixels):

```json
{
  "schemaVersion": 1,
  "projectId": "p_01",
  "revision": 3,
  "canvas": {"width": 1080, "height": 1080, "background": "#ffffffff", "colorSpace": "srgb"},
  "viewport": {"x": 0, "y": 0, "width": 1080, "height": 1080},
  "layers": [
    {
      "id": "l_base", "type": "image", "assetId": "sha256:<digest>",
      "rect": {"x": 0, "y": 0, "width": 1080, "height": 1080},
      "sourceCrop": {"x": 0, "y": 0, "width": 1080, "height": 1080},
      "rotationDeg": 0, "flipX": false, "flipY": false,
      "opacity": 1, "visible": true, "locked": false
    },
    {
      "id": "l_title", "type": "text", "text": "Hello",
      "rect": {"x": 80, "y": 100, "width": 600, "height": 80},
      "fontId": "sha256:<font-digest>", "faceIndex": 0,
      "fontSize": 48, "lineHeight": 1.2, "letterSpacing": 0,
      "align": "left", "color": "#111111ff", "rotationDeg": 0,
      "opacity": 1, "visible": true, "locked": false
    }
  ],
  "redactions": [
    {"id": "r_01", "rect": {"x": 150, "y": 400, "width": 240, "height": 38}, "color": "#000000ff"}
  ]
}
```

- Layers array is ascending z-order (bottom → top); redactions are separate topmost export-only security masks, visibly previewed in editor. Allow interactive reposition/crop, but forbid transparency/blend or accidental occlusion in secure export. An explicit remove/disable operation warns; secure export requires nonempty active masks and preview confirmation where appropriate. Do not claim auto-detection or that all sensitive content is covered.
- Rectangles are finite, positive dimensions; positions may be negative for composition but clipped to canvas. Intrinsic dimensions decoded from assets, not trusted input. Normalize coordinates to quantized fixed precision (proposed 1/1024 pixel, angle 1/1000 degree) in canonical reducer; define overflow and rounding in schema before coding. Canvas dimensions are positive integers. Top-left origin, x right, y down; rotate clockwise about layer center after crop/scale/flip; transform text box and wrap semantics separately. No NaN/Infinity. sRGB hex RGBA with canonical casing; alpha 0–1; default normal source-over blend only.
- Assets are immutable decoded-source blobs with byte digest, sniffed mime type, dimensions/orientation, size and color handling metadata. Font record identifies bytes hash, family, style, weight/axis, face index, format and optional license provenance. Missing referenced asset/font = explicit resolution error, not silent substitution.
- Inbox collection is a map/list keyed by stable slot IDs. Entitlement controls allocating new slots separately from arbitrary storage schema. A slot has current asset reference, revision, optional recovery/pending references and intake source enum; URL/title omitted by default. Projects may share assets. View selection, zoom and pane state are separate settings.
- Canonical state excludes wall-clock timestamps, nondeterministic view properties and payment state; audit envelope may record timestamp separately. Ordered arrays preserve order; sort object keys using a specified canonical JSON algorithm (proposed RFC 8785 with normalized numeric precision). Hash UTF-8 canonical bytes. IDs generated at application boundary and carried in command, never generated inside reducer.

## Commands and processing

```json
{
  "apiVersion": 1,
  "commandId": "cmd_004",
  "projectId": "p_01",
  "expectedRevision": 3,
  "type": "layer.transform",
  "payload": {
    "layerId": "l_base",
    "rect": {"x": 20, "y": 20, "width": 1040, "height": 1040},
    "rotationDeg": 0
  }
}
```

Response on success:

```json
{"apiVersion":1,"ok":true,"commandId":"cmd_004","projectId":"p_01","revision":4,"changed":true,"warnings":[]}
```

Conflict example:

```json
{"apiVersion":1,"ok":false,"commandId":"cmd_004","error":{"code":"REVISION_CONFLICT","message":"Project changed in another workspace.","retryable":true,"details":{"expectedRevision":3,"actualRevision":5}}}
```

Command registry defines payload, version, authorization, deterministic normalization, validation, preconditions, state transitions and result; one implementation per action. Proposed command families: project.create/open/rename; canvas.resize/crop/background; layer.addImage/addText/updateText/transform/crop/setVisibility/setLock/reorder/duplicate/remove; redact.add/update/remove; history.undo/redo; inbox.accept/replace/clear; font.install/remove; export.plan/execute/cancel. Different domains have different target revisions; use envelope discriminators for non-project commands. No hidden state mutation or arbitrary command execution. Preview gestures can render transient draft; pointer completion emits one transform command. Undo groups explicit: undo/correct creates a new revision, never decreases revision; inverse operation or exact pre-state selected by design. Bounded local undo history must be documented; live asset references prevent premature garbage collection. Replay uses normalized committed commands and stable IDs; duplicate command with different payload fails ID reuse; duplicate with identical digest returns prior outcome.

## Export planning contract

A pure plan validates document snapshot, target dimensions, format, fit, quality, matte, profile, redaction policy and requested metadata. A side-effect executor uses exactly the planned revision and immutable inputs. Example:

```json
{
  "apiVersion": 1,
  "projectId": "p_01",
  "revision": 4,
  "output": {"format": "webp", "width": 1280, "height": 720,
    "fit": "contain", "quality": 90, "matte": "#ffffffff",
    "filename": "snipar-export.webp", "metadata": "strip"},
  "redaction": "flatten-opaque",
  "rendererProfile": "browser-preview-v1",
  "overwrite": false
}
```

Return plan digest, output bounds, effective settings and warnings. On completion report actual format/MIME, width, height, byteCount, output SHA-256, renderer/encoder versions and result handle. Profile label above is illustrative, not a deterministic cross-platform reference. No format fallback, unexpected quality change or implicit upscaling. Cancellation aborts pending job, discards partial bytes; never report success prior to actual durable outcome. Browser download completion may be distinct from encoded bytes ready. Premium target-size optimizer records tested qualities and actual sizes, selects by documented tie-break and reports impossible constraints. Never use unbounded retry.

## Portable project and font backups

Propose .snipar ZIP archive with manifest.json, document.json and content-addressed assets/<hash>, fonts/<hash>, optional history/ and versioned recipes. Manifest includes archive version, checksums, required minimum reader version, declared counts and bounded sizes; reject traversal, absolute paths, duplicate names, zip bombs and digest mismatches. No executable scripts, URLs auto-fetch, active HTML, secrets or license signing keys. Artifact is fully editable and can contain original sensitive pixels: obvious warning before export and import. Default backup is local; include custom font binaries only with explicit confirmation/legal rights. A font-only backup follows a separate manifest and same validation. Older version import requires explicit pure migration; retain original package/back-up until migrated state verified.

## Observable application command/effect contracts

All meaningful customer operations, not just document edits, require catalog entries with stable operation IDs, versions, request/result schemas, preconditions, explicit effects, transition outcomes, failure/cancel behavior, entitlement and safe inspection surfaces. Examples include intake, picker consent/cancel, settings, storage recovery, font installation, export, purchase quote/checkout/cancel and license activation/restore. GUI view-only actions (zoom, panel visibility, keyboard focus) are explicitly classified and covered by UI parity/accessibility checks. Domain commands execute through the same application dispatcher in production and harness; simulation substitutes ports, not rules. The development harness exposes deterministic scenario traces/replay bundles and a versioned operation/effect registry as described in [HARNESS.md](HARNESS.md). Commands that affect commerce follow [COMMERCE.md](COMMERCE.md); production never accepts test-mode credentials.

## Stable diagnostics

Error codes: INVALID_ARGUMENT, UNSUPPORTED_SCHEMA, UNSUPPORTED_FORMAT, PERMISSION_REQUIRED, USER_CANCELLED, CAPTURE_UNAVAILABLE, SOURCE_UNAVAILABLE, INBOX_CONFLICT, REVISION_CONFLICT, COMMAND_ID_REUSED, ASSET_MISSING, FONT_MISSING, RESOURCE_LIMIT, STORAGE_QUOTA, STORAGE_FAILURE, INTEGRITY_FAILURE, ENCODER_UNAVAILABLE, EXPORT_FAILED, ENTITLEMENT_REQUIRED, INTERNAL. Each code includes safe action and retriable flag; log underlying sanitized exception name, platform API, stage, version and correlation ID, never source pixels, URLs, user text, filenames, auth tokens or stack values containing user data. Maintain error catalog with examples. No generic failure masking actionable root error.

## Programmatic recipe draft

Declarative JSON recipe contains version, named typed inputs, ordered allowlisted commands and export specifications. Validation/dry-run uses synthetic or selected local inputs and returns plan, expected capabilities, permissions and predicted resource needs. Recipe interpreter cannot invoke arbitrary JS, fetch, shell, filesystem path or mutate outside selected workspace. Core single-document processing is free; premium multi-item scheduling and reusable advanced orchestration are distinct. Test vectors specify input blobs, expected state digest, errors and qualified pixel/byte digests. Contract changes require ADR and migration/conformance before merging.