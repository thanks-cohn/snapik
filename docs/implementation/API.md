# SNAPIK in-process API v1

Build with `npm run build`. The SDK under `dist/sdk` is for trusted local adapters. Import `Application`, provide a `Storage` and `Media` adapter, register destination descriptors and optionally attach a `QualityPort`. Import the example browser adapters from the SDK or use the source interfaces under `src`. The SDK is not an HTTP service. A future authorized transport must scope resource reads, commands, project access and destination handles. Nothing exposes an extension messaging bridge.

```ts
const app = new Application(
  new IndexedStore(), browserMedia, workspaceDestinations(['slot-a', 'slot-b']),
  undefined, browserQuality
);
const state = await app.inspect();
const response = await app.dispatch({
  apiVersion: 1, commandId: 'resize-1', expectedRevision: state.revision,
  type: 'canvas.set', payload: {size: {width: 2400, height: 1600}, background: null}
});
```

`discover()` lists versioned commands, capability IDs, formats and destinations. `inspect()` returns the project, revision, resource metadata, inbox, fonts and history counts. It omits source bytes. `events(after, limit)` returns committed operation IDs and revisions. `backup()` and `resource.original` are explicit trusted calls that expose source bytes. JSON Schema files for command, resource, project and archive are generated into `dist/sdk`. Runtime refinements additionally validate relationships, resource digests, safe IDs and budgets.

Mutations compare the expected aggregate revision and store the normalized command fingerprint and receipt atomically with state. Repeating the same mutation returns the original receipt. Reusing its ID for a different command yields `IDEMPOTENCY_CONFLICT`. An outdated revision yields `REVISION_CONFLICT`. A failed mutation leaves state and receipts unchanged. Read effects use a checked snapshot and do not commit receipts. A delivery adapter is a trusted transaction callback. Its intent separates resource, destination, placement and presentation preference. The current workspace tab supplies presentation. External delivery needs an outbox before callbacks can perform nontransactional side effects.

The current project uses one IndexedDB aggregate and an archive v1 containing the current composition and original resources. Restore validates all included bytes and references. Unknown structural versions are rejected. Inbox placements, history and quality profiles are workspace-local. There is no migration from an earlier shipping schema. Compatibility changes must preserve old schemas or supply and test explicit migrations.

## Quality operations

| Operation | Inputs and measured result | Capability |
| --- | --- | --- |
| `image.inspect` | Imported image ID. Decoded dimensions, megapixels and encoded byte count plus inspected container method, channel depth, orientation, transparency signaling and known metadata markers. | Free |
| `image.analyze` | Imported image ID. Spatial gradient, high-frequency residual and excess horizontal energy at 8-pixel boundaries over opaque neighborhoods. These estimates cannot separate texture, sharpening, noise and encoder artifacts reliably. | Free |
| `image.compare` | Source ID and second resource ID or explicit export settings. Requires identical dimensions and compares matching pixels. Returns changed pixel count and normalized mean absolute error. | Free |
| `image.compare` with `fidelity: true` | Adds PSNR and an 8×8 pooled RGBA SSIM variant. Identical images report `psnr: null` with `identical: true` to represent positive infinity in JSON. | Fidelity metrics |
| `export.render` | Dimensions, format, quality, fit, matte, resampling, color and metadata policy. Encoded bytes and digest. Optional `compareSourceId` measures the exact returned file. | Free |
| `export.estimate` | Same render parameters. Measures a real trial encode and returns actual bytes, container inspection, digest and profile. | Free |
| `export.optimize` | Explicit format and quality candidates, dimensions, minimum metric, optional byte budget, and smallest or highest-fidelity objective. Returns best submitted candidate, actual file, metric and trial measurements. | Compression optimization plus fidelity metrics |
| `quality.profile.create` | Version 1 profile ID, name and export options. Saves immutable settings by ID. | Quality profiles |
| `quality.profile.apply` | Profile ID. Resolves its explicit options for a subsequent export. | Quality profiles |

Pixel comparisons use browser-decoded sRGB channels with premultiplied alpha, and include alpha in metrics. The SSIM variant pools RGBA samples within each nonoverlapping 8×8 block, uses population moments and averages the block scores. It is not interchangeable with published luminance Gaussian-window SSIM. Differences are affected by scaling, alignment, color conversions, transparency, text, edits and encoder implementation. The container reader reports profile signaling and presence of ICC bytes without identifying the ICC profile. It does not estimate an original JPEG quality setting. Metadata values other than orientation are not exposed through inspection.

`CONSTRAINT_UNSATISFIABLE` means no tested candidate meets the constraints. Other failures include `INCOMPARABLE_DIMENSIONS`, `ENCODING_MISMATCH`, `UNSUPPORTED_FORMAT`, `REDACTION_METADATA_UNSAFE`, `RESOURCE_LIMIT`, `CANCELLED`, and `ENTITLEMENT_REQUIRED`. Pass an AbortSignal as the second argument to dispatch. Pixel loops yield every 64 rows. Native browser decode and encode can only be abandoned cooperatively. Authorization is evaluated before effects, with default free access and no checkout dependency. The reserved batch analysis capability has no execution handler yet.

## Browser backend limits

The current Canvas2D and aggregate-storage profile guards a 64-megapixel working set, a 24-MiB individual source, 64 MiB of original bytes per workspace and up to 24 candidate encodes per optimizer request. These are present implementation budgets shared across tiers. The raster port accepts a configurable working-set budget. The browser can reject allocations or dimensions earlier. Requests that cannot be honored fail explicitly, without downsampling or changing formats. Tiled processing, streaming blobs, per-device pressure signals and disk-backed queues are next steps for larger files. Canvas2D provides 8-bit sRGB output today. Lossless compression preserves the rendered raster supported by that path, including alpha where supported, while the explicit original download preserves the source encoding and data.

## Canvas gestures and browser intake

Canvas hit testing and drag math use inverse rotation and a view transform that is separate from project state. Pointer updates are preview-only. A completed move, resize, rotation, source crop or text edit submits one existing `layer.put` command. Source crop adjusts both the source rectangle and the layer bounds so the retained pixels stay aligned in rotated or flipped layers. Zoom and pan issue no application commands. No schema migration is required.

The native context-menu adapter starts only from the extension menu's explicit image click. It uses `contextMenus`, temporary `activeTab` authorization and isolated-frame `scripting.executeScript`. A bounded fetch reads the clicked image URL without redirects and sends the original response bytes to the existing `resource.import` and `resource.deliver` commands. It also uses existing `canvas.set` and `layer.put` commands when populating an empty composition. Credentials follow same-origin fetch behavior. There are no host grants, background fetch proxy, screenshot fallback or public messaging endpoints. The worker sends a status enum to the workspace without sending the source URL. If a later intake command fails after import, the original may still be present in Local images.

This keeps the command and delivery contracts available to future Chutey worker adapters. The sprint adds neither a Chutey connection nor any new external execution surface.

## Additive standalone commands

- `canvas.bounds` takes new `size` and integer `x` and `y` offsets relative to the previous origin, plus optional `background`. It shifts layers and secure masks together, preserves off-canvas artwork, and commits one undo snapshot. Preview pan and zoom are outside project state.
- `layer.placeImage` takes a stored image ID and layer ID. It sizes an empty composition and adds the layer atomically. `emptyOnly` protects an existing composition from unsolicited intake.
- `layer.reorder` accepts `front`, `back`, `forward` or `backward` for unlocked ordinary layers. Secure masks remain terminal. `layer.put` accepts drawing geometry, reversible erasures, supported blend modes, adjustments and typography fields. Existing image and text payloads retain their meaning.
- `font.importBatch` accepts checked font bytes after local ZIP validation and publishes the validated batch in one transaction. `font.remove` rejects library removal when live or historical layers reference the face. Both require `custom-fonts`. Direct resource import independently enforces the grant for new font bytes. Archive restoration reconstructs project resources without enrolling them into the library.

`export.batch` is gated by `batch-export`. It takes two to eight export option sets and runs them on one checked immutable snapshot with the same terminal redaction policy as single export. Results are bounded to 48 MiB total. The optional third dispatch argument receives an interim `{done,total}` count. Cancellation or a failed output returns an error without publishing a partial batch.

`project.create`, `project.open`, and `project.rename` manage named compositions on the existing local storage identity. `Application.listProjects()` returns names, IDs, and the active selection. Project switches park the current document and both history stacks in the same revision-checked transaction. `project.create` can atomically initialize a separate document from an already-validated image ID. Existing databases need no reset or migration action. The local project budget is 24 concurrent compositions, with original bytes shared by digest. Current portable backups export the active composition and its available resource bytes, and do not reconstruct the entire project list. `layer.placeBefore` reorders a dragged layer relative to an existing ordinary layer in one undoable update. Secure masks remain in the independent final coverage pass.

## Scoped workspace views and durability

`Application.forProject(id)` returns a trusted local view. It resolves the composition on every read and inside every write transaction, while keeping the existing aggregate, global revision and compare-and-set behavior. The legacy active pointer and root dispatcher remain compatible. The view’s command receipt fingerprint includes the scope. A scoped view rejects `project.open`; switch by binding a different verified ID. New editor tabs carry their composition ID in the local extension URL. Named view changes do not change a stored composition or create history.

Save means an acknowledged editable-state write. Existing discrete actions save transactionally. Pending property and text drafts remain local to the view until Apply or Save. Conflicts and quota errors preserve the draft and report failure. A clean Save creates no history. Closing hides the view without deleting the saved composition. Don't Save discards only pending drafts. Native close uses a best-effort browser warning while there is a real uncommitted draft or transaction.

The local aggregate still includes history (up to 50 snapshots per composition), shared originals under the 64 MiB original-source budget, legacy inbox slots, profiles, and command receipts. Receipts remain retained without automatic eviction. Sending multiple files or importing through a browser effect can persist an original before delivery or placement fails. Local Images is the recovery location. Editable backups retain shared original bytes and the scoped composition, so they may disclose redacted content. Copy and secure PNG export use final opaque coverage and strip source metadata. The runtime contains no external agent bridge, telemetry or checkout provider.

### Atomic artwork transform and canvas accommodation

API v1 `layer.put` accepts optional envelope field `accommodateCanvas: true`. Its payload is still exactly a stored Layer. Omit the flag to retain the original edit behavior. A rotation of a lone image whose prior bounds fill a mask-free document fits its new axis-aligned bounds. Other visible rotations and dimension changes extend the old document to contain the transformed artwork. When the origin shifts, the canonical bounds transition translates all layers and redactions by the same offset. Existing pixel and coordinate checks reject the entire command if the bounds are unsupported. Accommodation and the layer update have one revision, receipt and undo entry. Source asset IDs, crops and raster bytes are retained. The flag is part of the normalized command fingerprint and is never persisted as a layer property. The workspace opts in for rotation and artwork resize. Moving and source cropping retain the existing pasteboard behavior.

A canvas gesture binds its starting composition ID, target layer and geometry. At commit, the workspace may use a newer aggregate revision after checking that its scoped composition matches the displayed one. A changed target or same-composition change causes a refresh/rejection, with no overwriting. Headless callers still supply their own explicit expected revision. See the [incident qualification](CANVAS_INTERACTION_ROOT_CAUSE.md).
