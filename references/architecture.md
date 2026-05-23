# Peek — Architecture (Internals)

For the high-level "why this design" rationale, see [`plan.md`](../plan.md). This document covers the implementation details and extension points.

## Three capture clients, one protocol

All three clients (Chrome extension, Zen userscript, Safari userscript) produce identical JSON and POST to the same endpoint:

```json
POST http://localhost:31337/log
Content-Type: application/json

{
  "level": "error" | "warn" | "log" | "info" | "debug" |
           "uncaught_error" | "unhandled_rejection" |
           "alert" | "confirm" | "prompt",
  "args": [serialized values],
  "timestamp": "ISO 8601",
  "url": "page URL",
  "userAgent": "navigator.userAgent",
  "source": "chrome-extension" | "zen-userscript" | "safari-userscript" | "userscript"
}
```

The `source` field is the only thing that differs between clients. It lets you see which browser captured an event in the log file, which is useful when a bug only reproduces in one browser.

## Chrome extension internals

```
┌─────────────────────────────────────────────────────────────────┐
│                     USER'S CHROME BROWSER                       │
│                                                                 │
│  ┌─────────────────────────┐                                    │
│  │  Deployed site's page   │   MAIN world (page's JS context)   │
│  │                         │                                    │
│  │  injected.js:           │                                    │
│  │  - wraps console.*      │                                    │
│  │  - listens to error /   │                                    │
│  │    unhandledrejection   │                                    │
│  │  - posts via            │                                    │
│  │    window.postMessage   │                                    │
│  └──────────┬──────────────┘                                    │
│             │ window.postMessage({ __vibeConsole: true, ... })  │
│             ▼                                                   │
│  ┌─────────────────────────┐                                    │
│  │  content.js             │ ISOLATED world (extension context) │
│  │  - relays via           │                                    │
│  │    chrome.runtime.send- │                                    │
│  │    Message()            │                                    │
│  └──────────┬──────────────┘                                    │
│             │                                                   │
│             ▼                                                   │
│  ┌─────────────────────────┐                                    │
│  │  background.js (SW)     │                                    │
│  │  - reads settings       │                                    │
│  │  - URL-pattern check    │                                    │
│  │  - fetch(localhost)     │                                    │
│  └──────────┬──────────────┘                                    │
└─────────────┼───────────────────────────────────────────────────┘
              │ HTTP POST localhost:31337/log
              ▼
       (local server)
```

### Why two content scripts (MAIN + ISOLATED worlds)

A Chrome extension's content scripts run in an **ISOLATED world** by default — they share the page's DOM but not its JavaScript globals. So if `content.js` does `console.log = ...`, it only wraps the extension's own console, not the page's.

To actually wrap the page's `console`, code must run in the **MAIN world** (same JS context as the site's code). That's what `injected.js` does. But MAIN-world scripts can't call `chrome.runtime.sendMessage()` — they have no extension API access. So MAIN posts to ISOLATED via `window.postMessage`, and ISOLATED relays to the background service worker.

Same pattern as React DevTools, Redux DevTools, uBlock Origin.

## Userscript internals (Zen, Safari)

The userscript uses `@grant none`, which makes the userscript manager inject it directly into the page's MAIN world. This means:

- It can wrap `console` directly (no MAIN/ISOLATED dance needed).
- It can call `fetch()` directly to the local server.
- It's subject to the page's CSP for the `fetch` call.

For ~95% of vibe-coded apps (no strict CSP), this works fine. For CSP-strict sites, switch to `@grant GM_xmlhttpRequest`:

```js
// ==UserScript==
// @grant        GM_xmlhttpRequest
// @connect      localhost
// @connect      127.0.0.1
// ==/UserScript==
```

Then replace `fetch(...)` with `GM_xmlhttpRequest({...})`. GM_xmlhttpRequest runs in the userscript manager's extension context and bypasses page CSP — but the script no longer runs in MAIN world, so wrapping `console` requires injecting a `<script>` tag into the page.

### Why no MAIN/ISOLATED bridging in the userscript?

We could match the Chrome extension's pattern exactly, but it would add ~30 lines of injection code for ~5% of edge cases. The simpler `@grant none` approach covers the common case cleanly. The docs at the top of the .user.js file explain when and how to switch.

## Serialization

`safeSerialize` (in both `injected.js` and `peek.user.js`) handles:

- Primitives, null/undefined, BigInt, Symbol → straight through (or `.toString()`)
- `Error` → `{__type: 'Error', message, name, stack}` so the server can format the stack
- `Date`, `RegExp` → tagged objects
- `Element` (DOM nodes) → `{__type: 'Element', tag, id, class}` (avoids huge serialization)
- Arrays → recursively, max 100 elements
- Plain objects → recursively, max depth 4, max 100 keys
- Circular refs → `[Circular]`
- Functions → `[Function: name]`
- Unserializable → `[Unserializable: <reason>]`

The depth/key caps prevent `console.log(window)` from blowing up the log file.

## Server endpoints

| Endpoint | Method | Purpose |
|---|---|---|
| `/health` | GET | Returns `{ ok, port, logFile, version }` — used by the Chrome popup's Test Connection |
| `/log` | POST | Receives one event payload, appends formatted markdown |
| `/clear` | POST | Wipes the log file (useful between debugging sessions) |

CORS is wide open (`Access-Control-Allow-Origin: *`) because clients can be in many origin contexts (`chrome-extension://...`, any visited page for userscripts).

## Extension storage

The Chrome extension persists three settings in `chrome.storage.local`:

- `enabled` (boolean) — master switch
- `port` (int) — local server port, must match `PEEK_PORT`
- `urlPattern` (string) — regex; empty = match all URLs

The userscript persists settings as constants in the file itself. This is intentional: userscript managers' settings UIs are inconsistent across browsers, and we prefer keeping the user's config visible in the file.

## Extending

**Capture network requests too?** Use `chrome.webRequest` in `background.js`. Add `"webRequest"` to permissions. Forward failed requests as a new log level like `network_error`. For userscripts, intercept `window.fetch` and `XMLHttpRequest.prototype.send` in the same way as `console.*`.

**Capture in mobile browsers?** Safari iOS already works via the Userscripts app. For Android, Firefox for Android supports Tampermonkey. The userscript is unmodified.

**Source-map resolution?** Add `source-map` as a dep on the server side. When a stack arrives, fetch the `.map` from the same origin, resolve, rewrite the stack to original sources. Cache aggressively.

**Auto-clear between Claude Code turns?** Add a Claude Code hook that POSTs to `/clear` before each turn. Not in v0.1 — keep things simple unless needed.

**Multiple devs sharing one log file?** Don't. Use the npm-snippet + relay path instead — each session gets its own ID. See `plan.md` future work.

## Footprint

- `scripts/server.js`: ~150 lines, zero deps
- `extension/`: ~250 lines of JS total, no build step
- `userscript/peek.user.js`: ~140 lines, no build step
- `SKILL.md`: ~170 lines
- `plan.md`: ~230 lines

Everything is hand-written, no bundler, no transpile. You can read it all in 15 minutes.
