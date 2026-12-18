# Chrome extension audit — 2026-12-18

Read-only code audit of `extension/` and its contract with the `extension` and `api-keys` backend modules. Nothing was run in a live browser. **Not release-ready until H1–H3 are fixed.**

## Fix order

1. **H3 (security):** pin the extension key/ID and fail closed when `PINNED_EXTENSION_IDS` is empty outside dev, so no other extension or phishing page can receive a key.
2. **H1:** only a 401 clears the stored key; any other error shows a retry state.
3. **H2:** take the server origin from build config, use optional host permissions, and validate and normalise the URL (with M8).
4. **M4** re-auth prompt on a 401 mid-session · **M1** iframe embeds (Greenhouse/Lever) · **M7** make the page-URL scrape user-triggered · then the rest.
5. **Before release:** tests for `service-worker.ts`, `capture.ts` and the 401/network branch, then a live smoke on LinkedIn, Indeed and Greenhouse.

---

## HuntLane extension audit (read-only, 2026-12-18)
Scope: extension. Nothing was run; findings are from reading code. Paths below are relative to extension/ unless noted.

### HIGH

H1. Any verify failure wipes the API key (offline, backend down, 5xx, 429 all disconnect the user)
- where: src/popup/App.tsx:42-53
- wrong: `try { verifyKey... readPage... } catch { await clearToken(); setScreen('connect') }`. The catch does not check `ApiError.status === 401`, so any thrown error deletes the stored key. ApiError carries a status (src/lib/api.ts:31) but App never reads it.
- scenario: the laptop is on a plane, or Docker is restarting, or the backend 429s (extension limiter, extension.router.ts:12). The user opens the popup, fetch rejects, the token is deleted and they get the Connect screen. They must re-run the authorize flow, which mints a NEW key server-side each time and leaves the old one orphaned in Settings > Connected apps.
- fix: only `clearToken()` when `err instanceof ApiError && err.status === 401`. For other errors show an inline "Can't reach HuntLane / Retry" state and keep the key.

H2. Production is not configurable and the extension cannot work outside localhost
- where: manifest.config.ts:19 (host_permissions localhost/127.0.0.1:8080 only); src/lib/types.ts:26 (DEFAULT_SERVER_URL = http://localhost:8080); src/popup/views/SettingsView.tsx:20-24
- wrong: a user-typed "Server URL" is stored without validation, but no host permission covers any real origin. MV3 extension pages can only fetch cross-origin when host_permissions or server CORS allows it. Backend CORS is `origin: env.CORS_ORIGINS, credentials:true` (backend-express/src/app.ts:20) and a chrome-extension:// origin is not in it. There is no env or build-time base URL (grep for import.meta.env finds none). Shipping to prod means editing the manifest and source by hand.
- scenario: set Server URL to https://app.huntlane.com. verify-key fails with a CORS/network error, which via H1 deletes the key. If the extension lacks host permission the call is blocked outright.
- fix: read the origin from a build-time env (`import.meta.env.VITE_WEB_ORIGIN`) in manifest.config.ts and types.ts. Use `optional_host_permissions` plus `chrome.permissions.request` if a custom server URL stays. Validate the URL (https or localhost, strip trailing slash).

H3. The authorize handoff accepts ANY *.chromiumapp.org redirect (extension id not pinned)
- where: manifest.config.ts:7-9 (no `key`); frontend-next/src/lib/extension-authorize.ts:8 `PINNED_EXTENSION_IDS = []`
- wrong: a token-minting endpoint with a user click as the only gate. Another Chrome extension, or a phishing page that makes the user sign in, can open /extension/authorize?redirect_uri=https://<attacker-ext-id>.chromiumapp.org/&state=x. After one "Connect" click, a long-lived key is delivered to a party that is not HuntLane's extension. Without a pinned `key` the id also changes per unpacked load, so the README's "dev-only" caveat becomes a production hole if it ships as is.
- fix: add a `key` to the manifest, put the resulting id in PINNED_EXTENSION_IDS, and make an empty list fail closed outside NODE_ENV=development. (This is partly web-side, which the user said was audited, but the manifest half is extension-owned.)

### MEDIUM

M1. Form-wide scan and insert only look at the top frame (Greenhouse/Lever/Ashby embeds invisible)
- where: src/popup/capture.ts:27-31 (`executeScript({target:{tabId}, files})` with no allFrames/frameIds; `tabs.sendMessage` with no frameId)
- scenario: company careers page embeds the Greenhouse form in an iframe (the common case). Scan returns zero fields, so the Answers tab shows "No question found" and Insert is not offered. Extraction also reads the host page, not the embed.
- fix: inject with `allFrames: true`, send to each frame (`getAllFrames` or a per-frame reply), keep `{frameId, fieldId}` pairs and pass frameId on insert. Needs `activeTab` to cover iframes (it does for the invoked tab's frames). Unverified against a live embed.

M2. Hidden-field check is inline-style only; scan lists invisible textareas
- where: src/content/answer-fields.ts:65-69
- scenario: ATS forms hide steps with a class or an ancestor (`display:none` via CSS, `hidden` on a parent, `aria-hidden`). Those textareas get a fieldId and appear in the question switcher; Insert writes into a field the user cannot see. First field wins by default (AnswersView.tsx:110), so the wrong question can be ranked.
- fix: use `el.checkVisibility?.()` or `el.getClientRects().length`. Also skip disabled/readOnly.

M3. maxlength is not enforced at insert time
- where: src/content/answer-insert.ts:19-23, src/popup/views/AnswersView.tsx:80-87
- scenario: a field has maxlength=500; both variants exceed it (or `answerShort` is null). `defaultVariant` falls through to 'long', the setter writes 1,240 chars. The browser does not truncate programmatic sets, so React state holds an over-cap value and the form's validation fails on submit, or the server truncates silently.
- fix: when the text exceeds maxLength, disable Insert and show "Too long for this field (n/500)", or at least warn.

M4. After a 401 mid-session there is no re-auth prompt
- where: src/popup/views/CaptureView.tsx:516-518, AnswersView.tsx:131-133, 143-145
- scenario: the key is revoked in Settings while the popup is open, or between App's verify and a save. Save shows the raw API message ("API key required"); Answers shows "Couldn't load your answers." Neither offers Reconnect. `stamp` swallows it silently.
- fix: central `onUnauthorized` in api.ts `call()` (clear token + signal the popup to go to the connect screen), or check ApiError.status===401 in each catch.

M5. Rich-text fields still get `textContent` (known, t-0cb5xk) and fire only `input`
- where: src/content/answer-insert.ts:33-37
- note: documented and tracked, so I am not counting it as new. One extra detail: the contenteditable branch matches `getAttribute('contenteditable') !== null`, which includes "false". It is unreachable via the scan selector, but insertIntoField is exported. Also no `focus()` before write and no `InputEvent` with `inputType`, so editors that listen to `beforeinput` ignore it.
- fix: `el.focus(); document.execCommand('insertText', false, text)` fallback to textContent.

M6. Generic extractor happily "extracts" non-job pages and wrong company
- where: src/content/extractors/generic.ts:116-127
- scenario: on any page with an h1 and `og:site_name` (every news/blog site) confidence is `ok`, the popup pre-fills "Save to HuntLane" with an article title and the site name as company. For ATS pages `og:title` is often "Job Application for X at Y" and `og:site_name` is "Greenhouse", so the company is the platform. No "this doesn't look like a job page" state exists. Only the JSON-LD path is trustworthy.
- fix: require JSON-LD JobPosting (or ATS host match) for 'ok'; otherwise downgrade to 'partial' with a visible hint; strip " at Company" suffix from og:title.

M7. The current tab URL is sent to the backend scrape endpoint on every popup open for non-extractable pages
- where: src/popup/capture.ts:41
- scenario: any http(s) page where live extraction is empty (a banking page, an intranet URL, a URL with a session token in its query) makes the popup POST that URL to /api/extension/scrape. That is a privacy leak to your own server and gives the server an SSRF pivot (backend side already audited). It also fires for a '' url (restricted tabs), which wastes a request that fails 400.
- fix: only call scrape on explicit user action ("Try server scrape"), and skip when `url` is empty/non-http.

M8. Server URL typed in Settings is not validated or normalised
- where: src/popup/views/SettingsView.tsx:21; src/lib/api.ts:42 (`${serverUrl}${path}`)
- scenario: "http://localhost:8080/" gives "//api/extension/verify-key" and a 404 or redirect, which via H1 wipes the key. Changing the URL also keeps the old server's key and sends it to the new origin (a typo'd or hostile URL receives the X-API-Key).
- fix: parse with `new URL`, require https (or localhost), use `.origin`; clear the token when the origin changes.

### LOW

L1. Brand/design drift: popup serif is Instrument Serif (src/styles/tailwind.css:4, package.json fontsource) while the web app uses Newsreader (CLAUDE.md design tokens). Colors are hand-copied oklch values, not shared tokens; they can silently drift.
L2. Accessibility gaps: Tabs and QuestionSwitcher use role="tab" without arrow-key handling, roving tabindex or `aria-controls`/tabpanel (src/popup/ui/Tabs.tsx, AnswersView.tsx:333-356). TopBar/duplicate "Open" buttons lack `type="button"` and a focus ring (src/popup/ui/TopBar.tsx:7,20; CaptureView.tsx:542). Insert/Copy success is shown by icon change only, with no aria-live. Inactive `<Activity>` content is display:none, which is correct. Unverified in a real popup.
L3. The leftover `data-jv-field` attribute stays on page elements (answer-fields.ts:6,91) and ids are positional (`jv-N`). If the page re-renders between scan and insert (SPA step change), `jv-3` can point at a different field, or none, so the insert reports "Couldn't fill that field". Rescan on insert failure.
L4. Dead-end states: no offline/backend-down state anywhere other than the Connect screen (see H1); the "not on a job page" case just shows an empty editable form with a red alert styled as an error (CaptureView.tsx:474-476).
L5. `setTimeout` in SettingsView (line 23) and AnswersView (line 174) are not cleared on unmount; harmless (React 19) but noisy.
L6. Token storage: chrome.storage.local, not .session. Chrome's default makes storage.local unreachable from content scripts only when `setAccessLevel` is restricted; default for local is TRUSTED_CONTEXTS (popup/SW only), so injected content scripts cannot read it. No console logging of the key anywhere (grep for console.* in src is empty). Residual risk: key persists on disk unencrypted and is long-lived, with no expiry. Acceptable, but consider storage.session plus re-auth for a stricter model.

### Verified OK (refuted candidates)
- Authorize handoff state/nonce: 128-bit random state generated in the service worker (src/lib/auth.ts:28), compared on return (service-worker.ts:39); token travels in the URL fragment (authorize-flow side builds it that way, extension-authorize.ts:41-47). Redirect URL validated server-side (https + chromiumapp.org subdomain), and minting needs an explicit click (authorize-flow.tsx:81). The weakness is only H3.
- Message sender checks: no `externally_connectable`, no `content_scripts`, no `web_accessible_resources`, so only extension contexts can reach `runtime.onMessage`; a web page cannot send CONNECT/INSERT_ANSWER. The content script (injected on demand, ISOLATED world) is not reachable from page JS. Not a finding.
- XSS into the popup: no innerHTML/dangerouslySetInnerHTML in popup code (grep). Page-derived text renders via React text nodes. innerHTML of page elements is only read, then converted by Turndown to Markdown (extractors/linkedin.ts:46, indeed.ts:31); scripts are not executed. Markdown is rendered by the web app, outside this audit.
- CSP: default MV3 extension_pages CSP applies (no override), so no eval/remote script. Fine.
- Permissions: `storage, activeTab, scripting, identity` + localhost hosts only; no `<all_urls>`, no `tabs`, no `cookies`. Least-privilege is good (but see H2).
- Native value setter path is correct for React textarea/input and fires input+change (answer-insert.ts:8-23). The prototype choice is right.
- Bigram ranking (match.ts) is pure with tests; threshold 0.45 documented. Empty-question and tie-break by lastUsedAt are handled.
- Duplicate content-script guard (`__huntlaneListenerAttached`) correct, but note the flag lives in the isolated world, so re-injection after extension reload leaves a dead listener; harmless.

### Build and release readiness
- version 0.1.0 in manifest and package.json (aligned). Icons 16/32/48/128 present (committed). `dist` is gitignored (extension/.gitignore) - correct.
- README says "pending a live browser smoke" and "release/Web Store deferred". No store listing assets, privacy policy, or CSP review. No extension `key` (see H3). Treat as not release-ready until H1-H3 are done.
- Dev-only code: none found (no console.*, no debug flags). `vite.config.ts` server port 5174 is dev only.
- Test gaps on risky logic: no tests for `service-worker.ts` (connect flow, cancel, bad state), `popup/capture.ts` (readPage fallbacks, restricted pages, insertAnswer), or the App 401/network branch (App.test.tsx may cover happy 401 only - unverified). No test for answer-fields visibility, iframes, or insert maxlength.
- Not verified: live behaviour on LinkedIn/Indeed/Greenhouse DOMs, real popup keyboard focus order, and whether `?iife` content script URL resolves under the crx build (`vite build` was not run).
