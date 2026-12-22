# Using Snipar

## Install locally

With Node 24, run `npm ci` and `npm run package` from the checkout. In Chrome or Chromium, open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, then select `dist/unpacked`. Open Snipar through its toolbar action. The ZIP is a verified archive of the same unpacked files. Installation requires a profile that permits unpacked extensions. For the separate premium-testing build, setup steps and verification checklist, see [Chrome Developer Mode test guide](MANUAL_TESTING.md).

## Compose and inspect

- Import PNG, JPEG, or WebP through **Import files**, paste an image, or drop files on the canvas. The first image fills an empty composition at its decoded size. Later imported images stay in the local image list. Use **Add layer** or route them to either inbox slot. Replacing an occupied slot asks for confirmation and does not erase the original.
- Use **Capture screen** to request the browser's consent picker. Snipar requests video only and attempts to import a single frame before stopping sharing. If unavailable or denied, use a file or paste. This capture path still needs interactive browser qualification.
- Right-click a supported web image and select **Send image to Snipar**. Snipar opens or focuses and imports the fetched bytes. If Chrome or the site denies access, download the image yourself and import the file.
- Drag an image or text layer to move it. Use a corner handle to resize or the handle above the selection to rotate. Shift snaps rotation to 15-degree steps. Select **Crop image** and drag an edge handle to trim or reveal the original source. The numeric properties are still available.
- Use **+**, **−**, **Fit**, or Ctrl/Cmd-wheel to zoom. Use **Pan**, Space-drag or middle-button drag to move the view. Double-click a text layer or press Enter with it selected to edit. Use Ctrl/Cmd+Z to undo, or add Shift to redo.
- Select a layer and enter its position, dimensions, rotation, flips, opacity or source crop. Apply changes with the form button. Use **Raise**, **Lower**, **Duplicate**, **Remove**, **Undo**, and **Redo** as needed. A locked layer can be unlocked through its properties. Text supports explicit line breaks, font size, color, and alignment.
- Import TTF, OTF, WOFF, or WOFF2 and select the installed face in a text layer's **Font** field. Use files you have rights to use.
- **Inspect** displays measured encoded properties of a local image and separately labeled estimates based on decoded pixels. Orientation appears when a supported EXIF orientation tag is present. Browser decoding applies orientation before the image reaches the canvas.
- All forms and actions support keyboard navigation. Drop is optional. The workspace follows the browser's light or dark color scheme.

## Export and preserve originals

- Choose lossless PNG, lossless WebP, lossy WebP, or lossy JPEG. Select original, canvas, or custom dimensions, then pick the fit and resampling method. The original-dimensions option uses the selected source. The quality input starts at 100 and applies to lossy encodes. When the browser returns a different encoding mode, choose another mode or quality explicitly.
- Rendered images use sRGB. PNG and WebP can preserve transparency. JPEG uses a white matte by default and supports a custom one. Export reports the encoded image's actual file size and dimensions. Upscaling changes sampling density and cannot recover detail missing in the source.
- Select a source and enable comparison to measure pixel differences against the actual file being downloaded. Pixel comparisons require matching dimensions and use coordinate alignment. The image's layers, transforms, or matte may intentionally increase the difference.
- Source metadata is stripped from rendered files by default. For PNG output, you can opt in to retaining just the selected PNG's print density. **Download original** saves the untouched bytes, including original color profile and metadata. It ignores composition changes and redaction.
- Redaction blocks cover final output pixels after resampling. Check their placement before sharing. Export a redacted image as PNG. Editable backups and original downloads can reveal everything behind a block.

## Recover and remove

Changes persist locally in the browser profile. Open a backup with **Restore** to replace the current composition and validate its embedded originals. You can undo a restore. A backup includes stored image and font bytes, so keep it private. Before uninstalling or clearing browser data, save and verify a backup. If another tab changes the workspace, select **Refresh** and repeat the edit. No account or checkout is required for the editor. Browser capture and platform limits can vary.
