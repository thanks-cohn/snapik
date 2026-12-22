# Snipak product completion checkpoints

Base `d522ee5`, with the prior interactive implementation from `73f0ab8`. This is a developer preview. Earlier implementation evidence remains historical.

| Acceptance slice | Status | Evidence |
| --- | --- | --- |
| Baseline and renamed packages | PASS | Node 24, Linux Chromium 156. Baseline nine tests passed. The first checkpoint adds packaged boot diagnostics, strict generated inventories and byte-for-byte archive inspection. Storage identity and ZIP names are unchanged for compatibility. |
| Expandable editing canvas | PASS for automated coverage | Bounded viewport displays exterior artwork. Eight Canvas Size handles, numeric anchor sizing, fit bounds, one-step undo and persisted origin shifts. The Chromium test selects an image beyond the left boundary, expands top and left, undoes, fits and reloads. Export still rasterizes the document rectangle only. |
| Exact installed Chrome | BLOCKED on managed profile | Unpacked installation is blocked by administrator policy in this environment. Local-origin Chromium tests do not establish installed behavior. |
| Remaining product work | OPEN | See the active work order and the follow-up evidence below. |

Four LFS source archives were retrieved after initializing LFS locally. Local `git lfs fsck` passed and all four ZIPs passed CRC tests. The archive directories contain 100 distinct top-level candidates. This count does not establish font name, coverage or redistribution eligibility.

## Standalone drawing, capture path, and typography checkpoint

- PASS on local-origin Chromium. Twelve automated cases passed, zero advisories from `npm audit`, strict TypeScript passed, and deterministic replay matched the recorded Chromium 156 trace. Both packages passed ZIP parity and SHA-256 checks. The new tests use real pointer, keyboard, raster, and font APIs. They exercise rotated resize/crop, exterior viewport recovery, drawing/eraser and decoded PNG output, native-menu and capture adapters with test doubles, custom font denial/QA acceptance, hostile ZIP names, and offline preset loading/reload.
- PASS on source verification. Four owner archives match the work order’s byte lengths and SHA-256 values and pass CRC validation. All 100 owner family selections are included. Source Serif 4 and Atkinson Hyperlegible Next are pinned from Google Fonts commit `ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9`, making 102 distinct families and 150 primary faces. WOFF2 packaging checks identical character maps and font names. Catalog records include source hashes, character ranges, weight/style/axis data and original license notices. Redundant static copies of selected variable faces are omitted. This does not imply universal Unicode or script shaping coverage.
- PASS for automated free workflows. Local imports, paste and drop add image layers directly, with one project undo for placement. External intake fills an empty canvas and otherwise preserves the active composition and retains the source. Shapes and strokes are independent layers. The eraser operates only on its selected drawing layer. Layer adjustments and supported blends run through the same Canvas2D paint path as output. Redaction blocks are selectable and resizable with coverage confirmation; their opaque terminal export pass remains intact.
- BLOCKED for exact Chrome installation and global picker. Managed Chromium rejected `Extensions.loadUnpacked` with “Loading of unpacked extensions is disabled by the administrator.” Chromium’s `desktop_capture_api.cc` reviewed on 2026-12-22 requires a target frame for service-worker requests and registers short-lived stream IDs. The global command therefore opens a dedicated visible extension document, which requests consent and consumes its result in the same frame. No audio, offscreen permission, persistent stream ID, or companion is required. Real global activation, platform defaults and policy outcomes remain gated. Official policy pages were inaccessible from this environment; review before distribution.
- DEFERRED. Separate project management, drag layer-panel reordering/merge, lasso and elliptical selection, full free transform and typography controls for all variable axes, favorites and recents, wider adjustment gamut (levels, curves, de-noise, sharpen), target-size/batch consumer UX, high-bit-depth output, and platform/performance qualification remain incomplete. This is not a public release candidate.

## Exact manual next steps

1. On an authorized Chrome profile, load the package from the built directory and verify fresh and upgrade retention. Check shortcut assignment at `chrome://extensions/shortcuts`, the global key while an unrelated window has focus, approval/cancellation, the browser sharing indicator clearing, and the real menu and image origin failures.
2. Exercise multiplatform viewport, masks, copy/export, Unicode/IME, custom fonts and storage recovery using the [manual testing guide](MANUAL_TESTING.md). Measure cold startup and peak memory on an 8 GB-class machine with the full font catalog.
3. Continue from the latest pushed `product-completion` commit. Finish the deferred editor/consumer jobs and deep qualification in the work order before requesting distribution approval. Keep Chutey, Stripe and Web Store submission deferred.

## Selection and consumer quality checkpoint

PASS in the 14-case automated suite. Rectangular, elliptical and lasso selections are view state. A selection can constrain a composited-color flood fill or supply the bounds for a document resize. The fill produces a separate transparent image layer from a bounded 4-megapixel canvas. The test checks an exported fill pixel, the untouched corner of the ellipse, the untouched background, and document bounds after fitting to the selection. The eyedropper samples the flattened current canvas. Neither selection guides nor UI handles are rasterized.

Consumer quality tools provide gated PSNR/SSIM, target-size optimization, PNG profile storage/application, and a multi-format download batch. The batch takes a revision snapshot, limits retained encoded results, reports progress, and accepts cancellation before any output is handed to the caller. Automated QA tests check free denial, grant success, PNG/JPEG output and content, metric parity and profile application. Live commerce and long-running multi-project jobs are outside this preview.

The manifest and package source version are now 0.2.0. ZIP and storage names retain compatibility. The first full-font workflow uses Git LFS and a runner-installed Chrome when available, with a Playwright browser fallback. Workflow artifacts carry the audited standard and QA packages and checksums.

## Final local verification checkpoint

**PASS** on Linux Chromium 156.0.8078.79 with Node 24.22.3. The final 15 automated cases passed. `npm audit` reported zero vulnerabilities. Typecheck, deterministic replay against the prior evidence, standard and Local QA package audits, and both ZIP checksums passed. A new browser test creates, names, switches and reloads compositions, then confirms that an individual composition’s undo history survives. New external intake creates a separate composition when the active one contains artwork. Project names and histories share the existing storage identity and revision. The branch includes local font source licenses, reproducible WOFF2 preparation, and workflow artifact uploads.

| Local package | Bytes | SHA-256 |
| --- | ---: | --- |
| `dist/snipar.zip` | 21,618,086 | `99b83fb1eb8eefb1f44902a2c5c73cfaf8c2bf4dd0b829d7b915955a0c2a29e7` |
| `dist/snipar-dev.zip` | 21,619,282 | `555e8f6ed9833a2617fe86fb0876673f3b9e1557476836fe9c17f992cf95ed85` |

**BLOCKED** for real installed clean/upgrade tests, global capture from another app, consent picker and native image menu. The managed-policy denial leaves Windows, Linux windowing-system differences, protected content and actual screenshot stream redemption unqualified. Verify these using the manual checklist before calling this release-ready.

**DEFERRED** beyond the verified preview. Advanced levels/curves, color temperature and tint controls, clarity/sharpen/noise reduction, destructive document crop and layer merge, richer variable-axis editing and custom font metadata/favorites, keyboard and IME coverage, full project/archive management, broad ICC and high-bit-depth processing, and intensive concurrency, memory and accessibility qualification remain open. The simpler layer presets, selections, batch format export, and local project switching supersede their earlier checkpoint entries. Chutey integration, Stripe activation, a public release, and Chrome Web Store submission remain outside this checkpoint.

## Owner ZIP qualification follow-up

The actual `google-fonts-final.zip` uses 24 zero-padding bytes after its ZIP end record. The importer now permits up to 32 zero trailer bytes, checks the end record and central directory independently, and continues to reject nonzero trailer bytes, unsafe entries, bad CRCs and expansion-limit violations. The Local QA browser test imported all 40 faces from this exact owner LFS archive in 5.6 seconds in one run and verified they persisted after reload. The tests also verify free-mode import denial and that existing custom text remains editable when QA access is disabled. The application prevents adding a custom font to a new composition without a grant.

Final local checks passed with **16 automated tests**, zero vulnerabilities, strict TypeScript, matched deterministic replay, and ZIP file and member parity. The final ZIPs supersede the preceding `0.2.0` checksums.

| Final package | Bytes | SHA-256 |
| --- | ---: | --- |
| `dist/snipar.zip` | 21,618,352 | `e1d63ba28bffe8d24e71539a61ada57bd65650e667239cb267be4ac5926e79cc` |
| `dist/snipar-dev.zip` | 21,619,543 | `7ff27ab7b641206187fb6d9a240f887db732664c5bd4670f40be670034a7bc23` |
