<div align="center">

# 🎯 peek

### Claude Code sees your runtime.

**Pipe browser console output straight into your repo. Claude reads what actually broke — no copy-paste, no DevTools detective work, no "can you paste the error?"**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node 18+](https://img.shields.io/badge/node-%E2%89%A518-43853d?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Chrome](https://img.shields.io/badge/Chrome-4285F4?logo=googlechrome&logoColor=white)](#-install-the-capture-client-pick-one)
[![Zen](https://img.shields.io/badge/Zen-F76800?logo=firefox&logoColor=white)](#-install-the-capture-client-pick-one)
[![Safari](https://img.shields.io/badge/Safari-006CFF?logo=safari&logoColor=white)](#-install-the-capture-client-pick-one)
[![Built for Claude Code](https://img.shields.io/badge/Built%20for-Claude%20Code-D97757)](https://claude.com/code)

</div>

---

## The pain

You vibe-code an app with Claude. You ship it. You open it. **It explodes.** You jump to DevTools, squint at a 14-line stack trace, copy it, switch tabs, paste it back into Claude. Repeat 7 times an hour.

**peek deletes that loop.** Errors flow from your browser into a markdown file in your repo. Claude reads it on its own.

```diff
- 🐌  you:    "deployed app is broken"
- 🐌  claude: "hmm — can you paste the error from DevTools?"
- 🐌  you:    [tab switch, copy, paste]
- 🐌  claude: "ok, I think the issue is in line 42..."

+ 🚀  you:    "deployed app is broken"
+ 🚀  claude: "I see — TypeError at /shop, products is null on first render
+             because useProducts() returns null while fetching. Fix incoming."
```

You don't even have to ask. The auto-notify hook means Claude **already knows** before you finish typing.

---

## How it works

```mermaid
flowchart LR
    subgraph Browser["🌐 Your browser (any OS)"]
        Page["Deployed site<br/>(prod or local)"]
        Cap["Capture client<br/>extension / userscript"]
    end

    Server["📡 peek server<br/>localhost:31337"]
    Log["📝 .peek/logs.md"]
    Hook["🪝 UserPromptSubmit hook"]
    Claude(("🤖 Claude Code"))

    Page -- "console.* / errors / alerts" --> Cap
    Cap -- "POST /log" --> Server
    Server -- "append (markdown)" --> Log
    Log -- "on every prompt" --> Hook
    Hook -- "prepends new errors" --> Claude
```

Three independent layers, decoupled via HTTP. Each layer is swappable — adding a new browser later means writing a new capture client; the server and the skill don't change. Nothing leaves your machine.

---

## ⚡ 60-second quickstart

> Works on **macOS, Windows, Linux** · captures from **Chrome, Zen, Safari, Firefox, Edge, Brave, Arc, Opera, Vivaldi**

### 1️⃣ Install the skill

<table>
<tr>
<td><b>macOS / Linux</b></td>
<td>

```bash
mkdir -p ~/.claude/skills
git clone https://github.com/DhruvPremani1017/peek ~/.claude/skills/peek
```

</td>
</tr>
<tr>
<td><b>Windows (PowerShell)</b></td>
<td>

```powershell
mkdir $HOME\.claude\skills -ea 0
git clone https://github.com/DhruvPremani1017/peek $HOME\.claude\skills\peek
```

</td>
</tr>
</table>

Claude Code discovers the skill automatically — **no restart needed**.

### 2️⃣ Start the local server (from your project root)

<table>
<tr>
<td><b>macOS / Linux</b></td>
<td>

```bash
cd ~/your-project
node ~/.claude/skills/peek/scripts/server.js
```

</td>
</tr>
<tr>
<td><b>Windows (PowerShell)</b></td>
<td>

```powershell
cd C:\path\to\your-project
node $HOME\.claude\skills\peek\scripts\server.js
```

</td>
</tr>
</table>

You should see:

```
🎯  peek listening on http://localhost:31337
📝  Writing logs to: /your/project/.peek/logs.md
```

Leave it running. Add `.peek/` to your `.gitignore`.

### 3️⃣ Install the capture client (pick one)

| Browser | Engine | Setup | One-time effort |
|---|---|---|---|
| 🟦 **Chrome / Edge / Brave / Arc / Opera / Vivaldi** | Chromium | Load unpacked `extension/` via `chrome://extensions` | 30s |
| 🟧 **Zen / Firefox / LibreWolf** | Gecko | Install [Violentmonkey](https://violentmonkey.github.io/) → open `userscript/peek.user.js` | 60s |
| 🍎 **Safari (macOS + iOS)** | WebKit | Install [Userscripts.app](https://apps.apple.com/app/userscripts/id1463298887) (free) → drop `userscript/peek.user.js` into its folder | 90s |

**Full per-browser steps below** ↓

### 4️⃣ Turn on auto-notify (so Claude reads new errors automatically)

Add a hook entry to your global Claude Code settings — **this is the secret sauce**.

Open `~/.claude/settings.json` (or `$HOME\.claude\settings.json` on Windows) and add a `UserPromptSubmit` hook. If the file already has `hooks`, merge with what's there — don't replace.

```json
{
  "hooks": {
    "UserPromptSubmit": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node ~/.claude/skills/peek/hooks/check-logs.js"
          }
        ]
      }
    ]
  }
}
```

That's it. Now every time you type *anything* to Claude, the hook silently checks `.peek/logs.md` and prepends any new errors/warnings. **No more "check the logs."**

> 💡 The hook is safe globally — it silently no-ops in any project that doesn't have a `.peek/logs.md` file. So you can enable it once and forget about it.

### 5️⃣ Trigger a bug. Talk to Claude.

```
you:    the dashboard is throwing an error in production
claude: I see — TypeError at /dashboard line 247, captured 4s ago.
        useProducts() returns null on first render but you're spreading it
        directly into <ProductGrid />. Fix: ...
```

---

## 🖥️ Per-browser install (full details)

### 🟦 Chrome (and Edge / Brave / Arc / Opera / Vivaldi)

<details>
<summary>Click for steps</summary>

1. Open `chrome://extensions`
2. Toggle **Developer mode** on (top-right)
3. Click **Load unpacked**
4. Select the `extension/` folder inside your peek install:
   - macOS/Linux: `~/.claude/skills/peek/extension/`
   - Windows: `%USERPROFILE%\.claude\skills\peek\extension\`
5. Click the new 🎯 icon in your toolbar → confirm port `31337` → **Test connection** (should turn green)
6. *(Optional)* Set a URL pattern (regex) in the popup to only capture from your deployed site — e.g. `my-app\.vercel\.app`

The extension persists across browser restarts. Settings live in `chrome.storage.local`.

</details>

### 🟧 Zen Browser (and Firefox / LibreWolf)

<details>
<summary>Click for steps</summary>

1. Install **Violentmonkey** from [addons.mozilla.org](https://addons.mozilla.org/firefox/addon/violentmonkey/) (free, open-source — Tampermonkey also works)
2. Open this file path in Zen — Violentmonkey will prompt to install:
   - macOS/Linux: `file:///$HOME/.claude/skills/peek/userscript/peek.user.js`
   - Windows: `file:///C:/Users/YOU/.claude/skills/peek/userscript/peek.user.js`
3. Click **Confirm installation**
4. *(Optional)* Click the 🐵 Violentmonkey icon → **Dashboard** → **Peek** → edit line 26 to scope to your site:
   ```js
   const URL_PATTERN = 'my-app\\.vercel\\.app';   // regex, double-escape dots
   ```
   Cmd+S (or Ctrl+S) to save.

Violentmonkey persists the script across restarts.

</details>

### 🍎 Safari (macOS + iOS)

<details>
<summary>Click for steps</summary>

1. Install **Userscripts** (free, open-source) from the App Store:
   - macOS: https://apps.apple.com/app/userscripts/id1463298887
   - iOS: same app, available on iPhone/iPad App Store
2. Open Safari → **Settings** → **Extensions** → enable Userscripts → grant **"All websites"**
3. Click the Userscripts toolbar icon → **⚙ Settings** → **Set Userscripts directory** → choose a folder
4. Copy `~/.claude/skills/peek/userscript/peek.user.js` into that folder
5. The script appears in Safari's Userscripts toolbar popup — toggle it on

The script lives in your chosen folder on disk.

</details>

---

## 🔔 Auto-notify hook in depth

The `UserPromptSubmit` hook is what closes the loop. Without it, you still have to ask Claude "check the logs." With it, Claude already has the new errors in its context before it reads your prompt.

**What gets surfaced:** `UNCAUGHT ERROR`, `UNHANDLED REJECTION`, `ERROR`, `WARN`. (No `INFO`/`LOG`/`DEBUG` noise.)

**What you'll see in the Claude UI** when the hook fires:

```
<peek-auto-notify>
2 new browser-side errors/warnings arrived in .peek/logs.md since the last prompt:

### 🔥 UNCAUGHT ERROR — 2026-05-23T19:24:17Z (via chrome-extension)
**URL:** `https://my-app.vercel.app/checkout`
TypeError: Cannot read properties of undefined (reading 'map')
   at ProductGrid (ProductGrid.tsx:42:18)
   ...
</peek-auto-notify>
```

**Cursor state:** the hook remembers where it last looked in `.peek/.cursor`, so it only surfaces *new* entries — not the entire log file on every prompt.

**Silent by default:** if there are no new errors, the hook outputs nothing and your prompt is untouched.

**Per-project or global:** the example above is global (every project). To scope per-project, put the hook in `<project>/.claude/settings.json` instead of `~/.claude/settings.json`.

---

## What gets captured

| Source | Markdown emoji | When it fires |
|---|---|---|
| `console.log` / `info` | 📝 / ℹ️ | Every explicit `console.*` call |
| `console.warn` | ⚠️ | Framework deprecations, your own warnings |
| `console.error` | ❌ | Explicit error logging |
| `console.debug` | 🐛 | Debug-level logs |
| Uncaught exceptions | 🔥 | `window.onerror` — usually the smoking gun |
| Unhandled promise rejections | 💥 | Async failures, network/auth errors |
| `alert()` / `confirm()` / `prompt()` | 🔔 / ❓ / ✍️ | Native dialog calls |

Every entry includes: ISO 8601 timestamp, page URL, user agent, and source (`chrome-extension` / `zen-userscript` / `safari-userscript`). DOM elements are serialized compactly so `console.log(window)` doesn't blow up the file.

---

## Configuration

The server reads these env vars (set before launching it):

| Var | Default | Purpose |
|---|---|---|
| `PEEK_PORT` | `31337` | Local server port |
| `PEEK_LOG_FILE` | `.peek/logs.md` | Output path (relative to cwd) |
| `PEEK_MAX_BYTES` | `524288` | Rotate to `.previous.md` when exceeded |

```bash
PEEK_PORT=31338 node scripts/server.js                       # custom port
PEEK_LOG_FILE=docs/browser-logs.md node scripts/server.js    # custom path
PEEK_MAX_BYTES=1048576 node scripts/server.js                # 1MB rotation
```

If you change `PEEK_PORT`, update the client to match:
- **Chrome extension:** popup → port field → Save
- **Userscript:** `PORT` constant at the top of `peek.user.js`

---

## 🩺 Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `.peek/logs.md` never appears | Server not running, or started from wrong cwd | Restart server from your project root |
| Log file exists but empty after browser activity | Capture client disabled, or `URL_PATTERN` excludes the page | Check the extension popup / Violentmonkey dashboard |
| No new entries after reload | Service-worker cache | Hard reload: Cmd+Shift+R (macOS) / Ctrl+Shift+R (Windows/Linux) |
| Userscript `fetch` blocked in console | Site sets strict CSP `connect-src` that excludes localhost | Switch userscript to `@grant GM_xmlhttpRequest` — see comment block at top of `peek.user.js`. The Chrome extension is immune (fetch runs in extension SW context) |
| Service worker "extension context invalidated" | Extension reloaded while page was open | Reload the tab |
| Port 31337 already in use | Stale server / another process | macOS/Linux: `lsof -ti tcp:31337 \| xargs kill` · Windows: `Get-Process -Id (Get-NetTCPConnection -LocalPort 31337).OwningProcess \| Stop-Process` |
| Auto-notify hook never fires | Hook not added to `settings.json`, or wrong path | Check `~/.claude/settings.json`; verify `node ~/.claude/skills/peek/hooks/check-logs.js` runs cleanly when invoked directly |

---

## What peek is NOT

- ❌ **Not a production logging service.** It only captures from *your* browser. Real users hitting your deployed site won't show up. Use Sentry / LogRocket / Datadog for that.
- ❌ **Not a tunnel.** The capture client talks to `localhost` directly — no ngrok, no relay, nothing leaves your machine. Tradeoff: only your browser is instrumented.
- ❌ **Not a DevTools replacement.** Complements DevTools — DevTools is for *you* to look at; `.peek/logs.md` is for *Claude* to look at.

---

## Going further

Things intentionally left for forks/PRs (see [`plan.md`](plan.md) for design rationale):

- 📦 **NPM `<script>` variant** for real-user/mobile capture (needs a Cloudflare Worker relay)
- 🌐 **Network panel capture** — failed `fetch`/`XHR` via `chrome.webRequest`
- 🗺️ **Source-map resolution** server-side for readable stack traces
- 📲 **Native Firefox/Safari extensions** signed and published to AMO / App Store
- 🧹 **Auto-clear between Claude turns** so context stays fresh

PRs welcome — see [`CONTRIBUTING.md`](CONTRIBUTING.md).

---

## Repo layout

```
peek/                                  ← repo root + Claude skill folder
├── SKILL.md                           ← Claude Code skill definition (auto-discovered)
├── plan.md                            ← architecture & design rationale
├── README.md                          ← you are here
├── CONTRIBUTING.md
├── LICENSE                            ← MIT
├── package.json
├── .gitignore
│
├── scripts/
│   └── server.js                      ← local log sink (zero deps, just `node`)
│
├── hooks/
│   └── check-logs.js                  ← UserPromptSubmit auto-notify hook
│
├── extension/                         ← Chrome / Chromium browsers
│   ├── manifest.json                  ← MV3
│   ├── injected.js                    ← MAIN-world console wrapper
│   ├── content.js                     ← MAIN ↔ ISOLATED bridge
│   ├── background.js                  ← service worker
│   ├── popup.html
│   └── popup.js
│
├── userscript/                        ← Zen / Safari / anywhere else
│   └── peek.user.js
│
├── references/
│   └── architecture.md                ← deep-dive design notes
│
└── .github/
    └── ISSUE_TEMPLATE/
        └── bug.md
```

---

## License

MIT — see [LICENSE](LICENSE). Do what you want with it.

## Credits

Built by [@DhruvPremani1017](https://github.com/DhruvPremani1017) with Claude Code, for vibe coders.

If peek saved you from a copy-paste tax, drop a ⭐ on the repo. PRs welcome 💛
