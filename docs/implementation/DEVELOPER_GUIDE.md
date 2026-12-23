# Development and verification

Use the existing `ui-usability-polish` checkout and Node 24. `npm ci` installs pinned tools. Run:

```sh
npm run typecheck
npm test
npm run package
npm run package:dev
npm run harness -- discover
npm run harness -- describe image.compare
npm run harness -- run /tmp/snipar-trace.json
npm run harness -- replay /tmp/snipar-trace.json
npm run harness -- coverage
node tools/benchmark.mjs /path/to/local-image.jpg
```

The browser tests use `SNIPAK_CHROMIUM` (or the retained `SNIPAR_CHROMIUM` alias) if set, Debian Chromium if present, or Playwright Core's browser path. Browser tests intercept isolated loopback origins in memory without a network listener. A Chromium install that permits unpacked extensions is required for manual integration qualification. See the user guide. The package script checks manifest scope, the file list and archive integrity, and emits a SHA-256 checksum.

The harness uses the shipping dispatcher and browser ports with deterministic fixture bytes, fixed command IDs, and a fault injected between state transition and IndexedDB commit. Evidence records the scenario trace and digests without source data. Replay reruns the curated scenario and compares complete evidence on the same installed browser stack. The quality tests independently assert decoded output, artifacts, entitlement policy, budget refusal and cancellation. Current suite coverage is curated. General scenario synthesis, virtual clocks/scheduling, trace minimization, user-facing recipe import and full model-based testing are pending.

Use the Zod contract and pure reducer for domain changes. Keep browser dependencies out of the reducer and route new effects through the application port. Add an actual fixture for a new encoder, format, destination, or entitlement. The source tree contains the implementation, developer tests and tooling. The archive contains only the statically bundled workspace and MV3 assets, including dependency licensing. No checkout provider or provider credentials are required.

The standard build resolves the workspace profile to an empty module with the existing free policy. The QA build substitutes the local fixture and command panel at bundle time. The compiler checks that the development module appears only in the QA input graph and that Zod is bundled with no external imports. The package audit rejects QA markers in the standard files. QA grants are session-only and start disabled. Both profiles use the same command schemas, dispatcher and project data model. See [Chrome Developer Mode test guide](MANUAL_TESTING.md).

## Rebuild the offline fonts

With Python 3.12 and Git LFS installed, run:

```sh
git lfs pull
git lfs fsck
python3 -m pip install -r tools/font-requirements.txt
npm run fonts:prepare
npm run package
npm run package:dev
(cd dist && sha256sum -c SHA256SUMS.txt)
```

The font task checks the four original archive lengths, SHA-256 values and ZIP CRCs before reading faces. It preserves glyph maps, family names and license text in compressed local WOFF2 containers. The package catalog includes per-face source and output hashes, character ranges, variable axes and notices. The WOFF2 files are generated, so source control keeps the LFS archives and reproducible tooling. The preparer preserves primary faces and excludes redundant static variants of selected variable fonts. The ordinary build reports a limited preview if prepared font files are absent. An exact package review must use the complete catalog.

## Agent quickstart

Use the assigned branch and disposable data. This repository authorizes local verification and the assigned branch push. Merging, distribution, payment activation, new permissions, and production access remain owner decisions.

1. On Node 24 and Python 3.12, run `npm ci`, `git lfs pull`, `git lfs fsck`, `python3 -m pip install -r tools/font-requirements.txt`, and `npm run fonts:prepare`. Run `npm run build` to create the schema and trusted local SDK in `dist/sdk`.
2. Run `npm run harness -- discover` and `npm run harness -- describe layer.put`. The command schemas are in `dist/sdk/*.schema.json`. The inventory links to `src/application.ts`, `src/core.ts`, and the fixture. For visual actions, start at stable IDs in `extension/index.html` and use `tools/accountability.mjs` to find their semantic group. See `src/workspace.ts` and `src/canvas-editor.ts` for handlers.
3. Run this command sequence. It creates synthetic storage on an intercepted local origin, never touching a user browser profile:

   ```sh
   npm run harness -- sequence docs/implementation/evidence/ui-conformance-sequence.json /tmp/snapik-sequence.json
   npm run harness -- replay-sequence docs/implementation/evidence/ui-conformance-sequence.json /tmp/snapik-sequence.json
   node tools/accountability.mjs /tmp/snapik-sequence.json /tmp/snapik-coverage.json
   ```

   The recipe demonstrates valid mutation, scope selection, denied requests, saved undo/redo, cancellation, a write aborted before commit, and read/effect results. Omit the fixture revision to resolve the current scoped revision or supply a specific prior revision to check stale behavior. Requests are schema-validated in the real dispatcher. Change a fixture payload or expected outcome to isolate a failure. No script or network operation is accepted as fixture input. Exact trace comparisons require the same Chromium renderer profile and fixture bytes.
4. Make the smallest compatible change. Add or adjust the operation contract, handler and fixture together. Validate the scope and permission before attempting any user-data operation. Rerun `npm run typecheck`, `npm test`, the sequence and original scenario replays, `npm audit`, and both package commands. Confirm Standard excludes QA controls. Save the exact commit, run links, checksum and blocked platform cases for review.

### Replace the layer grip

Replace the original `extension/icons/layer-grabber.png` with a transparent PNG, ideally 20×20 or 40×40. Any replacement should be local artwork you can distribute. The view keeps a fixed 20-pixel contained image inside the existing drag surface. Keep the filename, rebuild both variants, and reload the unpacked installation. The review inventory verifies the packaged member. The arrows remain the keyboard and non-drag alternative.

For canvas incident maintenance, follow the [pointer-to-pixel diagnostics](CANVAS_INTERACTION_ROOT_CAUSE.md). The packaged regression uses browser-delivered events, writes synthetic durable state, and checks exported PNG pixels. `SNAPIK_CANVAS_DIST` points the same tests at a separately built baseline. `SNAPIK_CANVAS_EVIDENCE` records event traces and representative screenshots. Use a disposable browser context and compare the same synthetic fixture across builds.
