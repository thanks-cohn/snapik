# Chrome Developer Mode test guide

## Choose a build

| Build | Load unpacked directory | ZIP |
| --- | --- | --- |
| Standard Snipar | `dist/unpacked` | `dist/snipar.zip` |
| Snipar Local QA | `dist/unpacked-dev` | `dist/snipar-dev.zip` |

If you have a ZIP, extract it into a permanent folder and select the directory containing `manifest.json`. To build from source, use Node 24 from `.node-version` and run:

```sh
npm ci
npm run package
npm run package:dev
```

The source packaging commands require `zip` and `unzip`. The prebuilt ZIPs need only an archive extractor.

1. Use Chrome 140 or later in a local profile that permits Developer Mode and unpacked extensions. Test with disposable data in a separate browser profile.
2. Open `chrome://extensions`, turn on **Developer mode**, select **Load unpacked**, and choose one of the directories above.
3. Open Chrome’s Extensions menu and pin **Snipar** or **Snipar Local QA**. Click its toolbar icon.
4. Verify the workspace opens at a `chrome-extension://…/index.html` URL, and the extensions page reports no errors. Use **Reload** on the extensions page after rebuilding. Keep the same directory to retain the extension’s local data. Back up before moving directories or removing the extension.

Both build profiles request zero host or optional permissions. Capture uses the browser’s display picker after a click on **Capture screen** and requests video only. Grant any required operating-system screen recording access through normal system settings. If the profile blocks unpacked extensions or capture, use a profile where testing is authorized. File import, paste, and drop remain available when capture is unavailable.

## Standard workspace checklist

Record Chrome version, OS, build checksum and pass, fail or blocked for each item. Use non-sensitive test files.

| Area | Test | Expected result |
| --- | --- | --- |
| Toolbar | Click once, switch tabs, then click again. Repeat after closing the workspace. | Opens a workspace, focuses it on the second click, and opens a replacement after closure. No permissions prompt. |
| Capture | Click **Capture screen** and cancel. Repeat and select a harmless tab, window or screen supported by Chrome. | Cancel leaves the image list unchanged. Approval imports one PNG frame, ends sharing and never requests audio. |
| Intakes and inbox | Import a JPEG, paste an image and drop a PNG. Send an asset to an occupied slot and cancel, then confirm. | Sources remain in the library. The occupied slot changes only after confirmation. |
| Editing and layers | Add two image layers and a text layer. Move, resize, flip, rotate, crop the source, hide, reorder and lock layers. Undo, redo and reload. | Preview and export follow layer order and transforms. Locked layers reject changes. The saved workspace survives reload. |
| Fonts | Import a local TTF or WOFF2, select it in a text layer and reload. | The imported font is available and the layer renders with it after reload. |
| Redaction | Cover an obvious colored region and export a resized PNG. Inspect the exported pixels and metadata. | Covered pixels are opaque and source metadata is stripped. Rendered format choices are restricted to verified redaction-safe PNG. Editable backups retain originals. |
| Export | With masks removed, export PNG and lossless WebP with transparency, JPEG with a matte, and lossy WebP below 100 quality. Try custom dimensions and nearest-neighbor. | Encoded dimensions and format match the selections. Measured file size matches the downloaded file. Unsupported mode requests fail explicitly. |
| Fidelity | Import a small PNG into an empty workspace. Inspect it, then export lossless with **Compare exported pixels with the selected source** enabled. Change dimensions and repeat. | Inspection separates metadata and estimated properties. Unchanged compatible PNG shows zero changed pixels. Comparison rejects mismatched dimensions. |
| Recovery | Save a backup, edit the workspace and restore the backup. Download an untouched original separately. | Restore recreates the saved composition. The original download preserves source bytes and metadata. |
| Build isolation | Open the standard workspace after testing Local QA. | Standard Snipar has no premium test control. Data and grants from the separately installed Local QA extension do not carry over. |

## Local QA premium checklist

Load **Snipar Local QA** from its own unpacked directory. Import a small image and open **Snipar Local QA · Premium testing** at the bottom of the workspace. Each example is editable JSON for a versioned application command. Use **Load example** after importing or changing a composition, and **Run command** to submit it.

1. Keep **Enable test premium** unchecked and run `image.compare` with `fidelity: true`. Expect `ENTITLEMENT_REQUIRED`. Enable the test grant, run again, and check for PSNR and SSIM. Identical images represent infinite PSNR as `null` plus `identical: true`.
2. Run the `export.optimize` example on an unredacted composition. Inspect the chosen candidate, per-trial results, dimensions, measured byte count and digest. Use **Download optimized image** to open the actual result. Add `"byteBudget": 1` to the payload and rerun. Expect `CONSTRAINT_UNSATISFIABLE`.
3. Run `quality.profile.create` with the example ID, then `quality.profile.apply` using the same ID. Expect matching export options. Applying a profile returns settings and does not export automatically. Choose a new ID to repeat creation.
4. Uncheck the grant or reload the page and retry a premium operation. Expect `ENTITLEMENT_REQUIRED`. Standard imports, editing and exports should still work. Re-enable the grant and confirm the saved profile still resolves.
5. Verify there are no checkout dialogs or network dependencies. The QA grant exists only for the current page session and is issued by a local fixture through the normal policy. Keep this package for manual development testing.

## Known limitations

Exact extension loading and the real picker remain unverified in managed cloud Chromium. Its administrator policy blocks unpacked installation. Browser tests cover the packaged UI on an isolated test origin, the worker against a Chrome API double, and capture against a supplied video stream and a simulated picker denial. The interactive checklist is the remaining verification step on an authorized installation.

Capture behavior varies by OS and Chrome policy. Global shortcuts, context-menu intake, opt-in site gestures, batch analysis, broader ICC and high-bit-depth processing, and live checkout remain unfinished. The QA panel exercises existing commands and does not implement a consumer purchase interface. See [implementation status](../../IMPLEMENTATION_STATUS.md) and [API limitations](API.md).
