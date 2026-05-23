# Peek — Implementation Plan

> A Claude Code skill that pipes browser console output from a deployed web app into a markdown file in the developer's repo, so Claude Code can debug runtime bugs by reading actual errors instead of guessing.

## Mission

Vibe coders build apps with Claude Code, deploy them, hit runtime errors in the browser, then have to copy-paste those errors back into Claude Code chat. That copy-paste step is friction we want to eliminate. The console output should arrive in the repo automatically, so Claude reads it on its own when the user says "the deployed site is broken."

## Target browsers (must definitely work)

1. **Chrome** — most common dev browser, Chromium engine, full Manifest V3 support
2. **Zen** — vibe-coder favorite, built on Mozilla Gecko (Firefox engine), MPL 2.0 licensed
3. **Safari** — macOS / iOS, WebKit engine, mandatory for any Apple-ecosystem testing

These three cover ~95% of vibe-coder browsers. Edge/Brave/Opera/Arc come along for free because they're all Chromium under the hood.

## Architecture

Three layers, decoupled via HTTP:

```
┌─────────────────────────────────────────────────────────────────────────┐
│  Layer 1: Browser capture (per-browser implementation)                  │
│                                                                         │
│   Chrome:  Native MV3 extension                                         │
│   Zen:     Userscript via Violentmonkey / Tampermonkey                  │
│   Safari:  Userscript via Userscripts.app                               │
│                                                                         │
│   All three POST identical JSON to localhost:31337/log                  │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │ HTTP POST
                                 ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  Layer 2: Local log sink (one Node.js script, zero dependencies)        │
│                                                                         │
│   scripts/server.js                                                     │
│   - Accepts POSTs from any of the three capture mechanisms              │
│   - Formats events as markdown with severity-coded emoji                │
│   - Appends to .peek/logs.md in the user's repo                 │
│   - Rotates at 512KB to keep the file readable                          │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │ file write
                                 ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  Layer 3: Claude Code skill                                             │
│                                                                         │
│   SKILL.md                                                              │
│   - Triggers on any "it's broken in the browser" phrasing               │
│   - Reads the tail of .peek/logs.md                             │
│   - Cross-references errors to source code                              │
│   - Proposes fixes                                                      │
└─────────────────────────────────────────────────────────────────────────┘
```

The decoupling is intentional: each layer can be swapped or extended without touching the others. Adding a fourth browser later means writing a new capture client; the server and skill don't change.

## Why three capture clients, not one

The dream would be a single extension that works in all three browsers. It's not possible today because of the platform constraints:

| Browser | Extension format | Friction to install unsigned |
|---|---|---|
| Chrome | MV3 .crx | Trivial — Developer mode → Load unpacked |
| Firefox / Zen | WebExtension MV2/MV3 | **Hard** — must be signed by Mozilla AMO for persistent install; otherwise unloads on browser restart |
| Safari | Safari Web Extension | **Very hard** — requires Xcode-built macOS/iOS app wrapper, $99/yr Apple Developer ID, App Store distribution or manual signing |

Userscripts sidestep all of this because the userscript manager (Violentmonkey on Firefox/Zen, Userscripts.app on Safari) is itself a signed extension. It loads our untrusted code in its sandboxed environment. From our side, we ship one `.user.js` file.

**Trade-off accepted:** Chrome gets the polished extension experience (popup UI, per-site URL pattern config, one-click test connection). Zen and Safari users get a simpler userscript with config in two lines at the top of the file. The functional capability is identical — same events captured, same JSON sent.

## Per-browser install paths

### Chrome (and other Chromium browsers)

```
1. Open chrome://extensions
2. Toggle "Developer mode" on
3. Click "Load unpacked"
4. Select the extension/ folder
5. Open the popup, confirm port 31337, click "Test connection"
```

**Persistence:** survives browser restarts. Lives in `chrome.storage.local`.

### Zen (and Firefox)

```
1. Install Violentmonkey from addons.mozilla.org
   (or Tampermonkey — both work, Violentmonkey is open-source)
2. Open userscript/peek.user.js in Zen
3. Violentmonkey prompts to install — click "Confirm installation"
4. Edit the two CONFIG lines at the top if you want a custom port or URL pattern
```

**Persistence:** Violentmonkey persists the script across restarts. Settings are config constants at the top of the .user.js file.

### Safari (macOS and iOS)

```
1. Install Userscripts (free, open-source, App Store)
   - macOS: https://apps.apple.com/app/userscripts/id1463298887
   - iOS: same Userscripts app, available on iPhone/iPad App Store
2. Open Safari → Settings → Extensions → enable Userscripts → grant "All websites"
3. Click the Userscripts toolbar icon → open Settings → choose a folder for scripts
4. Copy userscript/peek.user.js into that folder
5. The script appears in Safari's Userscripts toolbar popup; toggle it on
```

**Persistence:** persistent. The script lives in your chosen folder on disk.

## Why a local server and not a direct file write from the browser

A browser-context script — extension or userscript — cannot write files on disk. They run in a sandboxed environment with no `fs` access. The only way to get data out of the browser into a file is to POST it somewhere that *can* write files.

For a vibe-coder running on one machine, the simplest "somewhere" is a local HTTP server. The user starts it once per debugging session with `node scripts/server.js`. It listens on `localhost:31337`, accepts POSTs, writes them to `.peek/logs.md`.

This also means the data never leaves the user's machine. No cloud, no telemetry, no third-party service.

## Why not a tunnel (cloudflared / ngrok) and an npm `<script>` tag

A common alternative: embed a `<script src="peek.js">` in the deployed app, point it at a tunnel that exposes localhost to the internet. Pros: works for any user of the site, on any browser, including mobile.

I rejected this for v1 because:

- **Tunnels are session-bound.** Cloudflared quick-tunnels get a new URL each time. The user would have to redeploy or runtime-config the tunnel URL into the app on every restart.
- **The user is debugging their own site.** They don't need real-user telemetry; they need to see what's happening when *they* test. The extension/userscript path covers that perfectly.
- **Adding code to the deployed site means trusting the snippet in production.** Some vibe coders push directly to prod. We don't want to ship a "send everything to localhost" script in their production bundle.

The tunnel path is a v2 option for power users who need it. Documented under "Going further" in the README.

## Why the Claude Code skill doesn't need to know about browsers

The skill (`SKILL.md`) only knows about `.peek/logs.md`. It doesn't care whether Chrome, Zen, or Safari produced the entries. The browser-side capture format is normalized to one JSON schema, and the server writes one markdown format. This means:

- Adding a new browser later (e.g., Brave-specific quirks, Arc successors) doesn't require updating the skill.
- The user can mix browsers in one session and Claude reads them all uniformly.
- The skill triggers on user phrasing, not on file existence — if the log file is missing, it tells the user to set up.

## Trade-offs explicitly accepted

1. **Userscript users edit config in the file, not a UI.** Two lines at the top. Less polished than the Chrome popup, but no install workflow for a settings UI either.
2. **CSP-strict sites may block the userscript's fetch.** If the deployed app sets a restrictive `Content-Security-Policy: connect-src`, fetch to localhost is blocked. Workaround: switch the userscript to use `@grant GM_xmlhttpRequest` (documented in the userscript file). The Chrome extension bypasses page CSP because its fetch runs in the extension service worker context, not the page.
3. **Each browser needs the userscript manager installed once.** Violentmonkey/Tampermonkey/Userscripts.app. This is a one-time setup, not per-project.
4. **No real-user capture by default.** Only the developer's browser is instrumented. See "Going further" for the snippet + tunnel path if real-user capture matters.

## File layout

```
peek/                       ← repo root (also the skill folder)
├── SKILL.md                        ← Claude Code skill: trigger + workflow
├── plan.md                         ← this file
├── README.md                       ← landing page, install instructions
├── LICENSE                         ← MIT
├── .gitignore
│
├── scripts/
│   └── server.js                   ← local log sink, no deps, run with `node`
│
├── extension/                      ← Chrome (Chromium) MV3 extension
│   ├── manifest.json
│   ├── injected.js                 ← MAIN-world console wrapper
│   ├── content.js                  ← MAIN ↔ ISOLATED bridge
│   ├── background.js               ← service worker, fetch to localhost
│   ├── popup.html
│   └── popup.js
│
├── userscript/                     ← Zen, Safari, fallback
│   └── peek.user.js        ← single file, @grant none, ~140 lines
│
└── references/
    └── architecture.md             ← deeper design notes for extenders
```

## Future work (not in v0.1)

- **NPM snippet variant** (`<VibeConsole />` for React) for capturing from real users / mobile / headless tests. Pair with a Cloudflare Worker relay so it works without tunnels.
- **Network capture** (failed `fetch`/`XHR`) via `chrome.webRequest` permission. Mirror in userscript via fetch interception.
- **Source map resolution** server-side so minified stacks resolve to readable source lines.
- **Auto-clear hook** that wipes `logs.md` between Claude Code turns to keep context fresh.
- **Native Firefox/Zen extension** signed and published to Mozilla AMO for users who prefer the extension UX over the userscript.
- **Native Safari extension** for users who actually want to ship through the App Store. Realistically only worth it if there's adoption.

## Definition of done for v0.1

- [x] Chrome extension installs via `chrome://extensions` → Load unpacked, persists across restarts
- [x] Userscript installs in Violentmonkey/Tampermonkey on Zen and posts events to local server
- [x] Userscript installs in Userscripts.app on Safari and posts events to local server
- [x] Local server accepts POSTs from all three and writes identical markdown formatting
- [x] Claude Code skill triggers on "it's broken" language and reads `.peek/logs.md`
- [x] README has per-browser install instructions
- [x] Plan document (this file) explains the architecture and trade-offs
- [x] Zero npm dependencies on the local server (just `node`)
- [x] MIT license, ready to push to GitHub
