# Development and verification

Use the existing checkout of `attempted-one-shot` and Node 24. `npm ci` installs pinned tools. Run:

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

The browser tests use `SNIPAR_CHROMIUM` if set, Debian Chromium if present, or Playwright Core's browser path. Browser tests intercept isolated loopback origins in memory without a network listener. A Chromium install that permits unpacked extensions is required for manual integration qualification. See the user guide. The package script checks manifest scope, the file list and archive integrity, and emits a SHA-256 checksum.

The harness uses the shipping dispatcher and browser ports with deterministic fixture bytes, fixed command IDs, and a fault injected between state transition and IndexedDB commit. Evidence records the scenario trace and digests without source data. Replay reruns the curated scenario and compares complete evidence on the same installed browser stack. The quality tests independently assert decoded output, artifacts, entitlement policy, budget refusal and cancellation. Current suite coverage is curated. General scenario synthesis, virtual clocks/scheduling, trace minimization, user-facing recipe import and full model-based testing are pending.

Use the Zod contract and pure reducer for domain changes. Keep browser dependencies out of the reducer and route new effects through the application port. Add an actual fixture for a new encoder, format, destination, or entitlement. The source tree contains the implementation, developer tests and tooling. The archive contains only the statically bundled workspace and MV3 assets, including dependency licensing. No checkout provider or provider credentials are required.

The standard build resolves the workspace profile to an empty module with the existing free policy. The QA build substitutes the local fixture and command panel at bundle time. The compiler checks that the development module appears only in the QA input graph and that Zod is bundled with no external imports. The package audit rejects QA markers in the standard files. QA grants are session-only and start disabled. Both profiles use the same command schemas, dispatcher and project data model. See [Chrome Developer Mode test guide](MANUAL_TESTING.md).
