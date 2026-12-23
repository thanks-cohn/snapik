# Using SNAPIK

## Install locally

With Node 24, run `npm ci` and `npm run package` from the checkout. In Chrome or Chromium, open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, then select `dist/unpacked`. Open SNAPIK through its toolbar action. The ZIP is a verified archive of the same unpacked files. Installation requires a profile that permits unpacked extensions. For the separate premium-testing build, setup steps and verification checklist, see [Chrome Developer Mode test guide](MANUAL_TESTING.md).

## Compose and inspect

- Import PNG, JPEG, or WebP through **Import Image**, paste an image, or drop files on the canvas. The first image fills an empty composition at its decoded size. Later imported images stay in the local image list. Use **Add layer** or route them to either inbox slot. Replacing an occupied slot asks for confirmation and does not erase the original.
- Use **Capture screen** to request the browser's consent picker. SNAPIK requests video only and attempts to import a single frame before stopping sharing. If unavailable or denied, use a file or paste. This capture path still needs interactive browser qualification.
- Right-click a supported web image and select **Send image to SNAPIK**. SNAPIK opens or focuses and imports the fetched bytes. If Chrome or the site denies access, download the image yourself and import the file.
- Drag an image or text layer to move it. Use a corner handle to resize or the handle above the selection to rotate. Shift snaps rotation to 15-degree steps. Select **Crop image** and drag an edge handle to trim or reveal the original source. The numeric properties are still available.
- Use **+**, **−**, **Fit**, or Ctrl/Cmd-wheel to zoom. Use **Pan**, Space-drag or middle-button drag to move the view. Double-click a text layer or press Enter with it selected to edit. Use Ctrl/Cmd+Z to undo, or add Shift to redo.
- Select a layer and enter its position, dimensions, rotation, flips, opacity or source crop. Apply changes with the form button. Use **Raise**, **Lower**, **Duplicate**, **Remove**, **Undo**, and **Redo** as needed. A locked layer can be unlocked through its properties. Text supports explicit line breaks, font size, color, and alignment.
- Choose a free local preset in **Font family**. The Local QA premium grant also allows custom TTF, OTF, WOFF, WOFF2 and bounded ZIP import. Use only font files you have rights to use.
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

## Canvas, drawing, and shortcuts

**Canvas Size** changes the document boundary. Drag its cyan edges or corners, or enter dimensions and an anchor. **Fit canvas to layers** includes visible artwork and secure redactions. **Fit canvas to image** uses the selected image’s transformed bounds. Shrink the canvas to exclude exterior artwork from exports. **Show outside canvas** and **Fit all layers** help recover it without changing the document. Export dimensions can be set independently in the export dialog.

Choose **Brush**, **Pencil**, **Highlight**, **Line**, **Arrow**, **Rectangle**, or **Ellipse**, then drag on the canvas. Each mark is a separate layer. Select a drawing layer and use **Eraser** to remove pixels from that drawing only. Right-click an object for stacking and layer actions. Secure redactions stay above normal objects and ask for confirmation when moved or removed. **Copy image** copies the flattened canvas as PNG with the same redaction rules as export.

**Screenshot shortcut** shows the shortcut currently assigned by Chrome and opens Chrome’s remapping page. Chrome must be running, and the browser still asks you to choose a screen or window. If the OS or Chrome blocks it, use **Capture screen**, paste, or file import. A global capture creates a separate composition and opens it in a new editor browser tab after successful local storage. A web image may use an empty composition or land in a separate composition. The original is also available under Local images.

The preset picker uses bundled font files offline. Edit text on the canvas or in the side panel. Both edit the same text layer. The Local QA build can temporarily enable premium custom import. Existing project fonts still render after the QA grant is disabled.

Use **Rectangular selection**, **Elliptical selection**, or **Lasso selection** to limit a **Fill bucket** operation. **Set canvas to selection** sets the rectangular export boundary around the selection while preserving exterior objects. Fill and **Eyedropper** sample the current flattened canvas and support up to four megapixels. Fill creates a separate layer.

**Quality tools** provides local premium previews for PSNR/SSIM, target-size optimization, multiple output formats, and PNG profiles. These controls are testable with the Local QA grant. No checkout is connected. Standard Export and Copy Image remain free.

Use the header’s **Composition** picker to switch named documents, **New** to open a blank composition, and **Rename** to set its title. Each composition retains its own undo history. A global screenshot always opens a separate composition. A web image opens a separate composition when the current one contains artwork, leaving the previous composition in the picker. File imports, drop and paste are explicit layer additions to the selected composition. Backups export the current composition, so back up each important project separately before uninstalling or clearing storage.

### Direct artwork and text

Click artwork to select it or drag it in one movement. The bright outline tracks selection. Drag a corner to resize or the raised handle to rotate. Keyboard users can Tab to a handle and use arrow keys. Click empty canvas space to clear selection. Topmost visible artwork receives the hit. Locked artwork can be selected but cannot be transformed.

Add text starts editing in place. Double-click existing text to edit it. Type and select text using ordinary keyboard controls. Tab or click out to save the text group, use Ctrl/Cmd+S to save explicitly, or Escape to discard the unsaved typing. Typography changes appear through the selected text layer without Apply. When closing the last composition, the empty workspace stays open. Import Image and Add text create a composition, and File reopens saved work.

Rotating a full-canvas image fits the new orientation. In a layered composition, transformations can expand the canvas so existing artwork and redaction positions retain their relationship. Use Canvas settings → Canvas Size to adjust the document border separately from the artwork. After an automatic expansion involving redactions, review the coverage before sharing.
