# Snipar — Essential interactive editor sprint

**Repository:** `thanks-cohn/snapik`  
**Branch:** `attempted-one-shot`  
**Starting checkpoint:** `59f546d` or the latest verified descendant  
**Scope:** focused development sprint before the comprehensive product-completion work order.

Read `AGENTS.md`, `CODEX_REQUEST.md`, `IMPLEMENTATION_STATUS.md`, the existing API and acceptance documentation, and the [Tinker & Co. ecosystem standard](https://github.com/thanks-cohn/tinker-company/blob/main/engineering/architecture/2026-12-21-composable-utility-ecosystem.md). Inspect actual code and retain the existing design. Do not restart or undertake a broad redesign.

## User-reported findings

The owner successfully built both packages on Garuda Linux and opened the compiled extension. Loading the source `extension/` directory instead initially caused `workspace.js net::ERR_FILE_NOT_FOUND`; loading `dist/unpacked-dev` resolved that startup issue. The owner subsequently reported difficulty moving text and cropping on the canvas, and expects a native image context-menu intake. Treat these as concrete manual feedback, not proof that every other workflow passes.

## Implement now

1. Make image and text layers directly selectable and draggable on the canvas. Add visible selection bounds, practical resize and rotation handles, interactive crop, zoom/pan, and double-click text editing. Correct coordinate transforms at non-default zoom and rotation. A committed gesture should be one logical undoable action.
2. Make layer manipulation, canvas selection, undo/redo and keyboard interactions reliable. Preserve numeric property editing and use the existing typed application dispatcher for all committed changes.
3. Implement **Send image to Snipar** in Chrome's native image context menu. Verify the relevant APIs and use minimum necessary permissions, explicit user intent, validated bounded resources, existing intake/destination routing, and clear failure behavior when source bytes are unavailable. Do not silently substitute screenshot pixels for original bytes. Verify import, image paste (including Ctrl+V) and drop in the same workspace.
4. Update the pinned Zod dependency and lockfile to a verified compatible patched version (the owner's audit suggested `4.6.7`; advisory [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)). Re-run audit, typecheck and regressions; do not use indiscriminate forced upgrades.
5. Make startup failures and the correct installation path unmistakable. Improve boot diagnostics, package checks and manual documentation; tell users to load `dist/unpacked` or `dist/unpacked-dev`, never raw `extension/`.

## Invariants

Preserve existing free features, original source bytes, local-first persistence, image fidelity, centralized entitlement checks, $4.99 one-time premium terms, proprietary rights and QA/standard isolation. Keep versioned, typed APIs compatible with future Chutey worker adapters. Do not expose generic command execution, broaden permissions unnecessarily, activate live Stripe or use new native/remote behavior to bypass extension review.

Do not add advanced OCR, background removal, a new rendering backend, a live worker integration or speculative features in this sprint. Those belong to subsequent qualified work.

## Acceptance and delivery

- Test actual canvas drag, text edit, resize, rotate, crop, undo/redo, zoom, paste, file import and context-menu intake with representative images. Add regression coverage for gesture commits, bad inputs, denied access, and existing fidelity/entitlement behavior.
- Run `npm audit`, `npm run typecheck`, `npm test`, existing deterministic replay/package audits, `npm run package` and `npm run package:dev`. Record exact results and remaining blockers. If managed Chrome prevents live extension qualification, report it accurately and supply a manual checklist.
- Deliver both unpacked directories and ZIPs (`dist/snipar.zip`, `dist/snipar-dev.zip`) with verified checksums and test instructions. Keep QA grants out of standard builds.
- Update implementation status, relevant API docs and manual testing guide. Commit and push verified work on `attempted-one-shot`. No merge into main, live payment activation, customer release, or Chrome Web Store submission.

Prioritize a genuinely usable editor rather than feature volume. Stop at a verified checkpoint if a platform constraint prevents full qualification; identify the exact remaining work.
