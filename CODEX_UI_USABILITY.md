# Codex request — Snipak usability polish

**Branch:** `ui-usability-polish`
**Starting point:** `product-completion` at `0c4a0acd6dd8b89c2894ee1daa251770a3290f4e` (0.2.0 developer preview).
**Scope:** Small, focused usability and responsive-layout fixes. Preserve all verified functionality. This is the active assignment on this branch; previous work orders remain historical/reference material for existing contracts and unfinished features.

## 1. Make importing obvious
- Rename the main image intake control (currently “Add image layer”; the owner described it as “Import Image Layer”) to exactly **Import Image**. Use the same wording in the empty-state instructions, user-facing help, any relevant accessible names, and tests. Do not burden novice users with layer terminology in this entry point.
- Preserve the existing file picker, direct-to-canvas insertion, original assets, multiple-file behavior, undo/redo and free access. Do not rename internal commands or storage identifiers just for a label change.

## 2. Fix the folding font import button
- Owner observed the border/background of **Import custom fonts · Premium** folding into overlapping fragments when workspace width is reduced.
- Inspect `extension/index.html` and `extension/style.css`: the font import is a styled label (`.button`) outside a flex container; its inline box can fragment when text wraps. Confirm the actual root cause by reproducing it before fixing.
- Make the control one coherent rectangular clickable/focusable surface. Let its height grow cleanly if needed; no fragmented borders, clipped words, collisions, overflow or hidden Premium indicator. Keep the original design, font import entitlement, focus indication, accessible name, and keyboard/file picker behavior.
- Audit other styled file-input labels and sidebar controls for the same issue. Fix the shared layout pattern where appropriate; do not conceal it with clipping, shrink text to illegibility or redesign unrelated areas.
- Test at full desktop width, narrow widths around the 900px and 550px breakpoints, with an open browser side panel or equivalent reduced viewport, and at increased browser zoom. Check both themes and long labels; capture before/after evidence and add automated regression assertions for geometry/overflow, wrapping and file-picker accessibility.

## 3. Delete selected artwork naturally
- Clicking/tapping an image or layer on the editing canvas (or selecting it in the Layers panel) and pressing the **Delete** key must delete that selected object. Support an ordinary keyboard Delete key event; verify on Windows and Linux as available.
- Reuse the existing versioned deletion command and selection/hit-testing model, rather than implementing a GUI-only mutation. Remove only the selected editable layer; do not delete its immutable original asset or other compositions. Make each deletion one undoable transaction, clear or validly update selection, and ensure undo restores the artwork and redo deletes it again. Persist the edit across reloads and verify export reflects the result.
- Do not intercept Delete while a text input, textarea, contenteditable field, text editing mode, select, or dialog consumes the key. Respect locked layers, no-selection behavior, protected redaction rules and existing keyboard focus/shortcut conventions; no implicit deletion of a redaction or source library asset from ordinary artwork selection. If a visible Delete Layer control exists, it should follow the same safe semantics.
- Add real pointer/keyboard regression tests: select image/text/drawing layer on canvas and via layer list, Delete, check only the selected layer disappears, undo/redo, reload and export; test no selection, locked layer, active text editing, and unchanged original bytes. Reuse current layer/selection capabilities; do not introduce unrelated editor features.

## Qualification and delivery
- Read AGENTS.md and the relevant design/implementation docs. Record baseline and preserve the passing 16-test preview suite. Inspect source and reproduce each issue; keep the patch minimal.
- Run pinned build/typecheck/tests, applicable replay, dependency audit and both package verifications; add specific tests for the changes above. Update the user/manual test guides and status with actual evidence. Test the exact built extension in an authorized Chrome profile if available; if blocked, clearly distinguish local-origin regression evidence from installed verification. Keep the 102 bundled font families, local-first behavior, original asset retention and QA/standard separation.
- Commit and **push all work, tests and relevant documentation to `ui-usability-polish` on GitHub**, with no unpublished local-only changes. Build and upload fresh standard and Local QA ZIPs via the existing GitHub Actions workflow; report exact commit, checksums, test results, usable artifact links and outstanding limits. Do not present a planned change as implemented.
- Do not merge to main or product-completion, activate Stripe, integrate Chutey, submit to the Chrome Web Store, or publish a public release. Preserve the $4.99 one-time premium plan and the existing feature gates.
