# Chrome Developer Mode test guide

## Choose a build

| Build | Load unpacked directory | ZIP |
| --- | --- | --- |
| Standard SNAPIK | `dist/unpacked` | `dist/snipar.zip` |
| SNAPIK Local QA | `dist/unpacked-dev` | `dist/snipar-dev.zip` |

If you have a ZIP, extract it into a permanent folder and select the directory containing `manifest.json`. To build from source, use Node 24 from `.node-version` and run:

```sh
npm ci
npm run package
npm run package:dev
```

Load only a built directory. The raw `extension/` folder is missing bundled JavaScript and will report `workspace.js net::ERR_FILE_NOT_FOUND`. If startup stalls, check **Errors** on the extension card and confirm the selected directory.

The source packaging commands require `zip` and `unzip`. The prebuilt ZIPs need only an archive extractor.

1. Use Chrome 140 or later in a local profile that permits Developer Mode and unpacked extensions. Test with disposable data in a separate browser profile.
2. Open `chrome://extensions`, turn on **Developer mode**, select **Load unpacked**, and choose one of the directories above.
3. Open Chrome’s Extensions menu and pin **SNAPIK** or **SNAPIK Local QA**. Click its toolbar icon.
4. Verify the workspace opens at a `chrome-extension://…/index.html` URL, and the extensions page reports no errors. Use **Reload** on the extensions page after rebuilding. Keep the same directory to retain the extension’s local data. Back up before moving directories or removing the extension.

Both profiles declare `contextMenus`, `activeTab` and `scripting` for explicit image-menu clicks. The global screenshot command adds `desktopCapture` in a visible, same-frame picker and capture page to transfer one consented frame to the local editor. They declare no broad host or optional permissions. Capture uses the browser’s display picker after a click on **Capture screen** and requests video only. Grant any required operating-system screen recording access through normal system settings. If the profile blocks unpacked extensions or capture, use a profile where testing is authorized. File import, paste, and drop remain available when capture is unavailable.

## Standard workspace checklist

Record Chrome version, OS, build checksum and pass, fail or blocked for each item. Use non-sensitive test files.

| Area | Test | Expected result |
| --- | --- | --- |
| Toolbar | Click once, switch tabs, then click again. Repeat after closing the workspace. | Opens a workspace, focuses it on the second click, and opens a replacement after closure. No permissions prompt. |
| Capture | Click **Capture screen** and cancel. Repeat and select a harmless tab, window or screen supported by Chrome. | Cancel leaves the image list unchanged. Approval imports one PNG frame, ends sharing and never requests audio. |
| Global screenshot | Assign the shortcut as Global, focus an unrelated application, then press it. Cancel once, then select a harmless screen or window. | The compact popup opens the native chooser. Cancel closes it without creating an editor tab. Approval saves a new composition, stops sharing, closes the popup, and opens one new editor tab. The prior tab remains on its original composition. |
| Named compositions | Rename a composition, create another, edit it, switch back, reload, and return to the second one. | Names, content and each composition’s undo history persist. Backup documents the active composition. |
| Intakes and inbox | Import a JPEG, paste an image and drop a PNG. Open Local images and inspect recovery actions for a received image. | Originals remain available. The normal interface has no numbered slot rows. |
| Native image menu | Right-click a same-origin PNG, JPEG or WebP on an ordinary HTTPS page and choose **Send image to SNAPIK**. Repeat with a page or framed image that denies access. | SNAPIK opens or focuses and shows a status. On success, the local library preserves the fetched original. An occupied composition stays available in the Composition picker. On denial, SNAPIK suggests saving and importing the file. It does not take a screenshot. |
| Editing and layers | Drag an image and text layer. Resize from a corner, rotate from the round handle and Shift-drag to snap. Undo and redo after each gesture. Check a locked layer and reload. | The artwork tracks the gesture at zoom. Each completed gesture is one undo step. Locked layers remain unchanged. |
| Crop and view | At non-default zoom, rotate an image, choose **Crop image**, and drag its green edge handles. Reverse the crop direction, undo and inspect the original. Pan with Space while dragging or **Pan**, then select **Fit**. | Crop edits source and layer bounds without modifying the original bytes. Pan and zoom do not modify the project or export. |
| Direct text editing | Double-click text on canvas or select the layer and press Enter. Enter replacement text, apply it, undo it and try Cancel. | Applying is one undoable edit. Cancel preserves text. Clipboard text still pastes into the text editor. |
| Fonts | Import a local TTF or WOFF2, select it in a text layer and reload. | The imported font is available and the layer renders with it after reload. |
| Redaction | Cover an obvious colored region and export a resized PNG. Inspect the exported pixels and metadata. | Covered pixels are opaque and source metadata is stripped. Rendered format choices are restricted to verified redaction-safe PNG. Editable backups retain originals. |
| Export | With masks removed, export PNG and lossless WebP with transparency, JPEG with a matte, and lossy WebP below 100 quality. Try custom dimensions and nearest-neighbor. | Encoded dimensions and format match the selections. Measured file size matches the downloaded file. Unsupported mode requests fail explicitly. |
| Fidelity | Import a small PNG into an empty workspace. Inspect it, then export lossless with **Compare exported pixels with the selected source** enabled. Change dimensions and repeat. | Inspection separates metadata and estimated properties. Unchanged compatible PNG shows zero changed pixels. Comparison rejects mismatched dimensions. |
| Recovery | Save a backup, edit the workspace and restore the backup. Download an untouched original separately. | Restore recreates the saved composition. The original download preserves source bytes and metadata. |
| Build isolation | Open the standard workspace after testing Local QA. | Standard SNAPIK has no premium test control. Data and grants from the separately installed Local QA extension do not carry over. |

## Local QA premium checklist

Load **SNAPIK Local QA** from its own unpacked directory. Import a small image and open **SNAPIK Local QA · Premium testing** at the bottom of the workspace. Each example is editable JSON for a versioned application command. Use **Load example** after importing or changing a composition, and **Run command** to submit it.

1. Keep **Enable test premium** unchecked and run `image.compare` with `fidelity: true`. Expect `ENTITLEMENT_REQUIRED`. Enable the test grant, run again, and check for PSNR and SSIM. Identical images represent infinite PSNR as `null` plus `identical: true`.
2. Run the `export.optimize` example on an unredacted composition. Inspect the chosen candidate, per-trial results, dimensions, measured byte count and digest. Use **Download optimized image** to open the actual result. Add `"byteBudget": 1` to the payload and rerun. Expect `CONSTRAINT_UNSATISFIABLE`.
3. Run `quality.profile.create` with the example ID, then `quality.profile.apply` using the same ID. Expect matching export options. Applying a profile returns settings and does not export automatically. Choose a new ID to repeat creation.
4. Uncheck the grant or reload the page and retry a premium operation. Expect `ENTITLEMENT_REQUIRED`. Standard imports, editing and exports should still work. Re-enable the grant and confirm the saved profile still resolves.
5. Verify there are no checkout dialogs or network dependencies. The QA grant exists only for the current page session and is issued by a local fixture through the normal policy. Keep this package for manual development testing.

## Known limitations

Exact extension loading, the native context-menu click and the real picker remain unverified in managed cloud Chromium. Its administrator policy blocks unpacked installation. Browser tests cover the packaged UI on an isolated test origin, the worker against a Chrome API double, and capture against a supplied video stream and a simulated picker denial. The interactive checklist is the remaining verification step on an authorized installation.

Capture behavior varies by OS and Chrome policy. The image menu can be blocked by protected pages, cross-origin frames, CORS, redirects, authentication, unsupported formats or the 24 MiB source budget. On these pages, save the image yourself and import the file if permitted. Global shortcut implementation still requires installed platform testing. Opt-in site gestures, batch analysis, broader ICC and high-bit-depth processing, and live checkout remain unfinished. The QA panel exercises existing commands and does not implement a consumer purchase interface. See [implementation status](../../IMPLEMENTATION_STATUS.md) and [API limitations](API.md).

For this usability checkpoint, repeat the two-browser-tab workflow on Windows and Linux. Keep existing artwork open, trigger global capture, cancel once, then accept. Verify the temporary window closes, a saved capture opens in exactly one new editor tab, and edits, Save, Undo and Export stay associated with each tab's project. Test on authorized Chrome with its supported shortcut assignment and real OS picker.

On an existing composition, move and resize a redaction and confirm there is no modal stop. Export PNG, verify its newly covered area is opaque and its former area is uncovered. Switch fonts quickly with an unsaved text draft, then use Save. Check Delete on the canvas and layer list, locked layers and text fields. Close clean and dirty views, exercise Save, Don't Save and Cancel, and reopen from File to verify history. Check native tab-close warnings separately because Chrome owns them.

### Canvas incident acceptance in installed Chrome

With both packages in separate authorized test profiles, import a fresh landscape PNG. Deselect with empty canvas space, directly pick and move the artwork, resize a corner, rotate with the handle and toolbar, and verify export size and source retention. Repeat zoomed, panned, in a narrow window, and at a non-default display scale. Try overlapping, locked and hidden objects and keyboard handles. Add text and type immediately, test native typing, caret movement, selection, multiline and your OS input method. Double-click existing text and change its style while a draft is open. Save, undo/redo, reload, and check the rendered PNG. Close an inactive view, then the last active view. Use Import Image, Add text and File → New from empty and reopen a saved composition repeatedly. In two browser tabs, verify other-composition edits do not block a drag and a changed same-composition target cannot be overwritten. See [known evidence and blocked checks](CANVAS_INTERACTION_ROOT_CAUSE.md).
