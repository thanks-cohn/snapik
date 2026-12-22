# Product requirements — Snipak (proposal v0.1)

## Purpose

Reduce the time between acquiring an image and producing a useful finished image. The single product purpose is image intake, composition, editing and export. Target creators, students, support staff, developers, researchers and ordinary desktop users. Optimize for the familiar workflow: acquire → collect → compose → export. No advertising, watermarks, forced registration, remote image processing or unsolicited capture. The free workflow remains independent of payment services; premium is a one-time $4.99 USD Stripe purchase for additive capabilities only. Do not turn Snipak into a browser monitoring product, general-purpose productivity suite or heavyweight photo editor.

## Required free scope (F1–F9)

| ID | Requirement | Observable acceptance |
| --- | --- | --- |
| F1 | Image intake | Right-click supported image, user-triggered tab/desktop capture, paste in workspace, drag/drop, local file chooser and toolbar actions all use the same intake pipeline. |
| F2 | Configurable click-and-hold | Off by default; explicitly granted per supported site; visible activation/cancel feedback; no interception of interactive controls, form inputs or text selection. |
| F3 | Inbox | Two independent reusable intake slots; no silent replacement or loss. An item can be added to a composition or exported without removing the slot. |
| F4 | Workspace | Full extension page; opening/focusing behavior configurable; independent projects and images survive ordinary updates/restarts. |
| F5 | Editing | Canvas and per-image crop; resize, constrained/free transform, rotate, flip, position, zoom and pan; undo/redo; originals immutable. |
| F6 | Composition | Multiple image layers and editable text overlays; reordering, lock, visibility, duplication, removal, opacity, resize and alignment; no artificial paid layer limit. |
| F7 | Typography | Bundled default fonts, font family/style/weight/size, color, line spacing, alignment, optional basic outline/shadow; New custom TTF/OTF/WOFF/WOFF2 and font ZIP imports require premium. Existing referenced fonts remain usable and recoverable. |
| F8 | Redaction | User draws opaque rectangles, adjusts position and size, can undo; secure raster export flattens redactions above all visible content. |
| F9 | Export | PNG, JPEG, WebP, original/custom dimensions, aspect handling, transparency or explicit matte, quality when applicable, preview and local file saving/copying. |

The first public production release MUST meet these requirements; small internal development builds may expose subsets. Do not label incomplete capabilities as shipped. Manual redaction and basic image compression never become premium-only.

## Intake interaction contract

- Context menu: image → Send image to Snipak. Populate an empty canvas directly or keep the source in Incoming Images until the user adds it to an existing composition. For failed/unsupported remote retrieval, explain and offer manual paste/download/import. Do not bypass origin access or scrape the page.
- Global capture: two named commands, suggested Ctrl+Shift+1 and Ctrl+Shift+2 where supported (actual assignment controlled through Chrome shortcuts). Command identifies destination slot, then requests desktop/window or tab capture; picker and platform authorization remain visible. Cancel leaves prior state untouched. A dedicated visible-tab action may use tab capture where authorized.
- Toolbar: open workspace, inspect slot status or start explicit capture.
- Click-and-hold: configurable duration (proposed 600 ms; validate UX), trigger only on eligible images on opted-in origins, use movement threshold and cancel on pointer release before threshold, scrolling, navigation, second pointer or Esc; never capture globally outside supported pages. Provide alternative context-menu/keyboard workflow. Do not intercept ordinary downloads, text selections or clicks on controls.
- Workspace: clipboard paste only on user action; import/drop explicit file(s); reject unsupported formats with specific reasons. No global clipboard surveillance.
- Intake settings: `focus-workspace` (open or reuse then focus), `background` (persist without opening or focusing), and optional `open-if-absent` (create a background workspace when none exists). If browser does not support the requested behavior, report the actual result. Do not silently change user preference.
- Busy/capture states: idle → requesting permission → selecting source → acquiring → validating → pending conflict or committed → done/cancelled/error. Only transition to committed after bytes and slot pointer are durable. End screen-sharing stream promptly after one frame; no audio requested.
- Slot occupied: default prompt with Replace / Choose other slot / Cancel; background mode uses a visible pending-conflict record without overwriting either slot. Explicit preference may support replace with recovery; record it. No invisible eviction. Bounded pending queue, clear overflow action. Slot removal does not delete assets still referenced in projects.

## Full-page workspace information architecture

Top bar: project name, undo/redo, intake indicator, export, settings. Left: inbox and tools (select, crop, text, image, redact). Center: document canvas with clear bounds and zoom. Right: z-ordered layers and contextual properties; accessible numeric fields mirror drag/resize. Responsive layout can collapse panels into labeled drawers; preserve keyboard workflow and canvas focus. Use an original, restrained visual identity, no imitation of existing proprietary software. Light/dark theme, high contrast and reduced-motion support. Avoid decorative text and inaccessible tiny targets.

Inbox slots are acquisition destinations, not limits on composition. Layer selection, keyboard nudging, Shift aspect lock, pointer drag, alignment, explicit width/height/rotation, and reorder commands all mutate the same document model. Text is Unicode; editing uses safe text nodes and explicit font selection, not HTML. Store font identity by bytes/hash, family and face, not by system font name alone. Missing fonts produce an actionable warning and require explicit substitution before reproducible export.

## Crop and transform semantics

Canvas crop defines output viewport without mutating source assets; per-layer crop is a local source rectangle. Resizing changes layer scale or canvas dimensions by distinct commands; fit/fill/stretch are explicit, never inferred. Rotation center and transform order are documented. Canvas resize anchors content using selected anchor (center default, proposed). Text supports independent layers and point/px controls (document pixels authoritative). Distinguish width/height text box wrapping from geometric scaling. Show current source and output dimensions together.

## Font management

Settings → Fonts: bundled family list, installed custom fonts with preview and face details, multi-file import, duplicate hash detection, favorites, remove and storage usage. Suggested bundled faces: Inter, Poppins, Roboto, Playfair Display, Pacifico, JetBrains Mono, subject to dependency size and actual license/notice review; ship the qualified offline owner selection, test fallback. A link to Google Fonts lets users download and import font files; direct network gallery integration is optional future work, not a prerequisite. Use local FontFace loading, preserve offline usage, and place exact font bytes in portable projects only when rights permit. Removal must detect referencing projects; keep referenced font bytes or require an explicit substitute. User-selected font data is untrusted and validated. Provide library backup/import before uninstall/reset.

## Export workflow

User selects output size, aspect-fit mode (contain/cover/stretch), background (transparent where supported or solid matte), format, quality, filename and metadata policy. Presets may include 1920×1080, 1080×1080, 1080×1920, 1280×720 and user-defined numeric values. Preview always displays effective size, format, color policy and warnings; output result displays measured bytes, dimensions and digest (advanced details). JPEG requires a matte. PNG is lossless; quality control only for supported formats. Never silently upscale, downgrade codec or overwrite a local file. No remote upload. Explicit saved editable project is separate from ordinary flattened export; warn that originals remain recoverable in editable projects.

## Settings

Behavior (intake mode/default slot/collision policy/hold duration), shortcuts (report actual assigned keys and open Chrome shortcut settings), capture choices, font library, appearance and accessibility, export defaults, data/storage/backup/delete, diagnostics, privacy, license/entitlement state. Validate settings, show defaults and reset impact before confirmation. No ad or unrelated settings. Future expansion of slots and additions to tools MUST follow the contract/migration policy; never hardcode two items in storage or core. 

## Programmatic product parity

Every customer action (including settings, capture selection/cancellation, intake conflict, layer operations, fonts, export, backup/recovery and premium purchase/restore) must be represented by a typed command, a permission/effect request, or an explicitly classified UI-only view action. All meaningful product behavior is discoverable and testable through the isolated application harness. GUI and harness use the same application handlers and validation; cross-client equivalence is tested. See [HARNESS.md](HARNESS.md).

## Non-goals

Automatic persistent screen sharing, circumventing DRM/protected capture, extracting hidden page assets without consent, global OS mouse monitoring, remote API server, third-party plugins executing arbitrary code, cloud sync, AI generation, native companion, cross-device account or team collaboration are not v1 commitments. Such features need distinct review.