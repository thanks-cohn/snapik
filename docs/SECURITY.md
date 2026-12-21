# Security, privacy and redaction

## Threat model and default posture

Assets may contain confidential screenshots, PII, copyrighted material, private documents, user fonts and malicious inputs. Treat webpages, clipboard/file bytes, font files, imported projects, recipes, extension messages and external responses as untrusted. Browser extension origin is trusted only after sender and payload checks. OS/browser compromises and other privileged extensions are outside app's security boundary; explain that local storage is not a separate encrypted vault or secure deletion guarantee. No covert surveillance, full browsing access by default, silent capture or DRM workaround.

| Boundary | Abuse | Required mitigation |
| --- | --- | --- |
| Webpage → content script | Spoofed images, malicious URLs, gesture abuse | Opt-in origin access; validate context and request, no page-controlled RPC or HTML, safe image extraction only |
| Content script → worker | Arbitrary command/fetch/data read | Allowlisted messages, sender tab/frame/origin verification against active request, capability-scoped IDs, rate limits; no privileged project reading by content script |
| Image/font decoder | Malformed file, excessive resource use | Sniff signatures; verify type/size/dimensions; sandbox/worker isolation where available; bounded decode; cancel/time/memory budgets; pinned patched dependencies |
| Archive importer | Traversal, compression bomb, duplicate entries | No extraction to arbitrary paths, bounded nesting and decompressed size/count, canonical paths, hashes, schema validation before commit |
| UI rendering | XSS/injection via labels, SVG, font names | Use textContent/escaped templates; no untrusted HTML/eval; no active SVG in v1; extension CSP; sanitize filename |
| Export | Redaction bypass or hidden metadata | Separate final opaque masks, flatten new raster, strip source metadata and project data, output inspection and explicit editable-file warning |
| Storage | Quota/corruption/restart | Transactions, CAS, hash validation, recovery, portable backups; never silently delete |
| License | Forgery or sensitive leakage | Optional minimal network, signed receipt, no private key client side, least scope, explicit status |
| Supply chain | Malicious dependencies or remote code | Lockfile, review licenses/security, SBOM, package-only executable code, reproducible artifacts, review update diff |

## Capture and intake safeguards

Desktop source picker is mandatory on each new session. On cancel dismiss pending operation, retain prior slot and show non-error cancellation; stop all acquired tracks on frame success, timeout, errors, navigation/extension unload as applicable. Do not request audio or maintain stream for future shots. No recording feature in initial scope. Never bypass OS/browser protected content. Visible tab capture is explicit user action and must respect API restrictions. Screenshots may contain anything visible: warn at export/project sharing, never log pixels.

Remote image retrieval only after explicit user intake request. Use narrowly scoped optional host permission when necessary, explain origin and purpose; no automatic permission escalation. Restrict schemes to vetted HTTPS/HTTP where approved, file/user blobs from explicit local import; deny internal/privileged destinations and local network targets by default, avoid arbitrary URL fetch proxy/credential forwarding. Cross-origin requests must apply redirect and destination validation throughout (reject or safe manually handled redirect where platform permits); bound bytes/time; no cookies by default. If image requires page authentication or unsupported access, show manual import alternative rather than relaxing security. No referrer/source URL retained unless an opt-in local project feature is independently approved. Support only static raster formats initially; reject active SVG/HTML and unsupported animated inputs with clear notice. Validate DPI/orientation/ICC decisions; no automatic remote fonts or remote SVG assets.

## Redaction semantics and safe disclosures

Redaction blocks are distinct from visual shapes or blur. Use fully opaque fill; transform/crop masks with document changes; apply after scaling/compositing at target resolution (coverage conservatively rounded outward, no antialiasing/translucency at boundaries). They cannot appear below other layers in secure export. Secure output never includes unrendered image pixels, layer objects, previews of originals, original embedded EXIF/XMP/IPTC, file paths, thumbnails, source URL, font metadata or source attachments. Generate encodings from new raster pixels; inspect format chunks/metadata and actual decoded output. If JPEG/WebP lossy codecs introduce edge bleed from adjacent visible pixels, test and prefer lossless PNG for strict masking; no claim of recovering hidden data from editable file. Secure mode may restrict to qualified lossless codec until lossy proof passes. Masking does not infer missing sensitive text outside selected rectangle; show consent-driven preview at final dimensions. If user removes a mask, clearly indicate changed protection. No automatic upload or share of document archive. Editable project backups preserve originals; they are NOT safe redacted artifacts. Explain original storage and recovery deletion effect separately. Deleting an item is logical removal; no promise of forensic erasure from SSD/browser backups.

## Privacy and data inventory

- Images/assets/fonts/projects/inbox/history: IndexedDB, local only.
- Small preferences and receipt: chrome.storage.local, no chrome.storage.sync by default.
- Diagnostics: bounded local ring, sanitized codes/stages/durations, no user content/urls/default telemetry. User explicitly previews and exports support report.
- Remote image fetch: user-directed source retrieval, host policy above. Optional font gallery: future consent; local upload works without network. License purchase/restore: owner-approved $4.99 USD Stripe flow through Snipar-specific product and entitlement identity; minimal verified endpoint, user sees required fields and policy; never send image or font data. No live secrets or ReDown-private implementation in this repository.
- Data controls: inspect storage per category, delete selected items, backup/restore/export, reset with explicit impact + confirmation, warn about uninstall/profile deletion. Incognito disabled by default until separate storage/visibility handling is verified. Never sell or disclose user data.

## Test isolation

Harness reads only explicitly selected synthetic session state by default. Fault injection, test issuers, virtual clocks, generated histories and inspection controls must be injected at development/test composition roots and absent from the production extension package. No arbitrary local network listener, test bypass for production licensing, real card charges, real customer/OS profile, or actual capture without consent. Test-only receipts must never validate under production issuer/product configuration. Run Stripe end-to-end in isolated test mode with separate keys and identifiers; redact payment artifacts. Test real Chrome in fresh disposable profiles. Distinguish injected errors from observations. See [HARNESS.md](HARNESS.md) and [COMMERCE.md](COMMERCE.md).

## Permissions and release review

Read PLATFORM.md permission matrix. Start with minimum manifest permissions; optional origin permissions requested at point of use. Do not request broad access to all sites, tabs history, clipboardRead, debugger, webRequest, nativeMessaging or unlimitedStorage without documented justification and owner-reviewed feature/alternative. Clipboard paste via user action; download through user gesture or narrow downloads API after review. Content Security Policy admits bundled code only, no remote scripts, eval or downloaded executable WASM. If packaged WASM requires CSP setting, document and verify current policy. Exclude secrets and private user data from all artifacts. No arbitrary remote config controlling executable behavior; declarative data schema bounded, reviewed.

Before store submission: privacy policy/data disclosures match actual network behavior; store listing and UI explain permissions, capture consent, local handling, premium pricing and test access; license notices for dependencies/fonts/models; no claims of unrestricted screenshot or approval guarantee. Security issue disclosure contact and supported versions documented before distribution. Legal/commerce review is required for final license/terms.