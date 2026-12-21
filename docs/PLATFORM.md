# Chrome platform constraints and compliance research

Reviewed official Chrome developer documentation on 2026-12-21 while preparing proposal. Recheck immediately before implementation/submission; no assertion of store approval.

## Capture and shortcut reality

Global extension commands can activate while Chrome is not focused, provided Chrome is running and the OS/browser supports the assigned shortcut. Completely terminated Chrome cannot dispatch an extension command. Background process without visible windows is platform dependent; qualify it rather than promise. ChromeOS does not support global commands. Suggested global combinations are limited to Ctrl+Shift+digit; use 1/2 as proposal, allow Chrome's shortcut page to remap, and handle assignment failures/conflicts. Chrome permits up to four suggested shortcuts according to commands documentation; do not assume unlimited default bindings. A slot selector scales beyond 2.

Desktop capture uses chrome.desktopCapture.chooseDesktopMedia with screen/window/tab choices as appropriate; Chrome presents source picker. Returned stream ID is limited-use and short-lived; canceled request produces empty ID. Must test permitted getUserMedia consumer/offscreen handoff, one-frame workflow and track shutdown. Visible tab capture is a separate API and permission context, not equivalent to monitor screenshot. Restricted pages or protected content cannot be universally captured; complement with user file/clipboard imports. Chrome extensions cannot listen to arbitrary global mouse events; click-and-hold is a webpage gesture on opted-in supported sites only.

## MV3 architecture constraints

Service workers can stop during idle/long operation, have no DOM and cannot use Web Storage. Persist state; use IDB for structured data/blobs and transactional writes. Shared extension-origin storage is available to worker/extension pages/offscreen document; content scripts access host-page web storage, not extension IDB by default, so all writes use trusted extension context. Offscreen document supports DOM work under documented reasons, not a way to keep worker alive indefinitely. Normal quota and possible eviction apply; assess persistence and measured quota without requesting unlimitedStorage gratuitously.

## Permission proposal (validate against actual manifest and APIs)

| Permission | Reason | Decision |
| --- | --- | --- |
| storage | Small preferences and local entitlement data | Candidate required |
| contextMenus | User-invoked Send to Snipar | Candidate required |
| activeTab | Explicit visible tab capture/page action when granted | Candidate required; test access restrictions |
| desktopCapture | User-consented monitor/window selection | Candidate required if essential global capture workflow confirmed; verify optional feasibility |
| offscreen | One-shot permitted media processing if spike requires | Candidate required only if used |
| scripting and optional host access | Inject click-and-hold into opted-in origins | Request minimum needed; no broad mandatory host grant |
| Narrow optional host permissions | User-requested explicit cross-origin image fetch if needed | Origin-specific, avoid credentials, clear fallback |
| downloads | Saving file where API needed | Prefer explicit browser/UI save without unnecessary permission; assess |
| unlimitedStorage | Avoid eviction/quota | Not default; justify by measured need, user backup guidance and review |
| tabs, debugger, history, clipboardRead, webRequest, nativeMessaging, <all_urls> mandatory host access | Not needed for baseline | Denied by default; any change requires documented review |

Chrome extension permissions may be distinct from host permissions. Content scripts do not gain arbitrary cross-origin fetch powers; trusted extension retrieval requires appropriate host permission. Do not use a privileged generic fetch proxy. User-initiated paste/download/import fallbacks are normal flows, not errors to bypass. Validate Chrome's browser-managed shortcut settings linking, key scope and platform limitations.

## Official primary sources

- [Commands API](https://developer.chrome.com/docs/extensions/reference/api/commands) — global scope, accelerators, shortcut assignment.
- [desktopCapture API](https://developer.chrome.com/docs/extensions/reference/api/desktopCapture) — chooser, stream ID/cancel contract.
- [Tabs API](https://developer.chrome.com/docs/extensions/reference/api/tabs) — captureVisibleTab and tab handling; verify current method constraints before implementation.
- [Extension service worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle/) — termination and persistence.
- [Offscreen API](https://developer.chrome.com/docs/extensions/reference/api/offscreen) — permitted hidden DOM context.
- [Storage and cookies](https://developer.chrome.com/docs/extensions/develop/concepts/storage-and-cookies) — extension-origin storage, quotas, eviction.
- [Cross-origin network requests](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests) — host boundaries and safety.
- [Declare permissions](https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions) — permission requirements and scope.
- [Chrome Web Store program policies](https://developer.chrome.com/docs/webstore/program-policies/policies) — single purpose, user data, remote code and disclosures.
- [Chrome Web Store user data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq) — proportional access and secure handling.

Consult current official docs for APIs not yet experimentally verified. Document actual package behavior plus limitations, listing and reviewer steps. User consent is never substituted with a browser flag/security bypass.