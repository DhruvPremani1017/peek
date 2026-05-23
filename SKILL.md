---
name: peek
description: Read captured browser console output to debug runtime issues in deployed or local web apps. Trigger this skill AGGRESSIVELY whenever the user reports ANY browser-side problem — "it's broken", "not working", "white screen", "blank page", "the button doesn't do anything", "deployed version is buggy", "works locally but not in production", "the site is broken", "throws an error", "weird behavior", or anything similar. Also trigger for explicit asks like "check the console", "what's in the logs", "debug the deployed app", when the user pastes a browser error message, or asks about a UI/runtime bug. The skill reads `.peek/logs.md` (in the project root) which contains real browser console output — console.log/info/warn/error, uncaught exceptions, unhandled promise rejections, and alerts — captured by the bundled extension (Chrome) or userscript (Zen / Safari / others). Silently check the log file FIRST when ANY runtime bug is reported; do not wait for the user to explicitly say "check the logs". If the file doesn't exist, help the user complete the one-time setup (see "First-time setup" in the body). Skip only for pure build-time errors (TypeScript, lint, bundler) where browser-side logs cannot help.
---

# Peek

A feedback loop that pipes real browser console output from a deployed or local web app into a file in the repo, so Claude Code can read what actually happened instead of guessing.

```
[ deployed site, in any browser ]                            [ user's machine ]

console.log(...) ─┐                                                   
console.error(..) ├──▶  Chrome extension / Zen userscript /  ──▶  .peek/logs.md
uncaught error ───┤      Safari userscript      (all POST                 │
promise reject ───┤      JSON to localhost:31337/log)                     │
alert()         ──┘                                                       ▼
                                                              [ Claude Code reads file ]
```

## What this skill does

When the user reports a runtime bug, Claude reads `.peek/logs.md` for the actual browser-side error and uses it to find the bug — instead of guessing from code alone. The file is populated by two interchangeable bundled clients:

- **`extension/`** — a Manifest V3 Chrome extension the user loads once via `chrome://extensions`. Recommended for Chromium browsers (Chrome, Edge, Brave, Arc, Opera, Vivaldi).
- **`userscript/peek.user.js`** — a single-file userscript that runs via any userscript manager. Recommended (or required) for **Zen Browser**, **Safari**, Firefox, and mobile.

Both POST identical JSON to `localhost:31337/log`. The local server (`scripts/server.js`) writes the file.

## Workflow when a runtime bug is reported

1. **Check the log file.** Look for `.peek/logs.md` at the project root (or `$PEEK_LOG_FILE` if set). Use `tail` or read the last ~200 lines — newest entries are at the bottom.

2. **If the file doesn't exist**, run the first-time setup (see below) for the user's browser, then ask them to reproduce the bug, then return to step 1.

3. **Prioritize by severity:**
   - 🔥 `UNCAUGHT ERROR` — usually the smoking gun
   - 💥 `UNHANDLED REJECTION` — async bugs, network/auth failures
   - ❌ `ERROR` — explicit `console.error` from the app
   - ⚠️ `WARN` — context, framework deprecations
   - 📝 `LOG` / ℹ️ `INFO` — flow context, rarely the bug itself

4. **Look at the URL field** of each entry. Routing-specific bugs are obvious this way (errors only on `/checkout` etc.).

5. **Look at the source field** (e.g. `(via chrome-extension)`, `(via zen-userscript)`, `(via safari-userscript)`) — useful to know if a bug only reproduces in a specific browser.

6. **Focus on the most recent session.** Timestamps tell you which entries are from "just now" — older ones from yesterday are usually irrelevant.

7. **Cross-reference with the codebase.** Once you have `TypeError: Cannot read properties of undefined (reading 'map')` at `/dashboard`, search `app/dashboard/` for `.map(` calls and inspect what could be undefined.

8. **Lead with what you found**, not with a guess:

   > "I checked `.peek/logs.md` — the deployed site is throwing `TypeError: products is not iterable` at `/shop` (captured via the Zen userscript), from line 42 of `ProductGrid.tsx`. `useProducts()` returns `null` on first render but you're spreading it directly. Fix: …"

9. **After making a fix**, tell the user to reload and reproduce. New entries append to the bottom — they can say "check again" and you reread the tail.

## First-time setup (per project + per browser)

If `.peek/logs.md` doesn't exist when a bug is reported, walk the user through this. The skill folder is at `~/.claude/skills/peek/` (global) or `<project>/.claude/skills/peek/` (project-local).

### Step 1 — Start the local server (all browsers)

In a separate terminal at the project root:

```bash
node ~/.claude/skills/peek/scripts/server.js
```

Leave it running. Add `.peek/` to `.gitignore`. Claude can perform these two steps directly if the user is in the project root.

### Step 2 — Install the capture client for the user's browser

**Chrome (or Edge / Brave / Arc / Opera / Vivaldi):**

1. Open `chrome://extensions`
2. Toggle Developer mode on (top-right)
3. Click "Load unpacked", select `~/.claude/skills/peek/extension/`
4. Click the 🎯 icon → confirm port `31337` → Test connection

**Zen Browser** (or Firefox / LibreWolf):

1. Install Violentmonkey from `https://addons.mozilla.org/firefox/addon/violentmonkey/`
2. Open `~/.claude/skills/peek/userscript/peek.user.js` in Zen
3. Violentmonkey prompts to install — click "Confirm installation"
4. Edit the two CONFIG lines at the top of the file if a different port or URL pattern is needed

**Safari** (macOS / iOS):

1. Install Userscripts from the App Store (`https://apps.apple.com/app/userscripts/id1463298887`) — free, open-source
2. Safari → Settings → Extensions → enable Userscripts → grant "All websites"
3. Click the Userscripts toolbar icon → Settings → choose a folder for scripts
4. Copy `~/.claude/skills/peek/userscript/peek.user.js` into that folder
5. Toggle it on from the Userscripts toolbar popup

### Step 3 — Reproduce the bug

User opens their deployed site in the browser they set up. Logs stream into the terminal and into `.peek/logs.md`.

### Step 4 (recommended) — Wire up auto-notify so you don't have to ask "check the logs"

Peek ships a Claude Code `UserPromptSubmit` hook (`hooks/check-logs.js`) that silently tails `.peek/logs.md` and prepends any new error/warning entries to the user's next prompt — wrapped in a `<peek-auto-notify>` block. This means: a user types literally anything (`"continue"`, `"thanks"`, `"hi"`) and Claude already sees the runtime error and addresses it without being asked.

To enable globally, add an entry to `~/.claude/settings.json`:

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

(Merge with any existing `UserPromptSubmit` entries — don't replace them.) The hook is project-cwd-aware: it silently no-ops in any project that doesn't have a `.peek/logs.md` file.

**Behavior when the hook fires:** the user's prompt arrives wrapped with a `<peek-auto-notify>` block at the top containing 1–20 new error/warning entries. Treat those as ground truth and address them in your response — even if the user's literal prompt didn't mention them.

**Filters:** only `UNCAUGHT ERROR`, `UNHANDLED REJECTION`, `ERROR`, and `WARN` levels are surfaced. `LOG` / `INFO` / `DEBUG` do not trigger.

**Cursor:** position is tracked in `.peek/.cursor`; the hook only surfaces entries new since the last successful prompt. If the log file rotates (shrinks), the cursor resets automatically.

## Log file format

Each entry looks like:

```markdown
### 🔥 UNCAUGHT ERROR — 2026-05-23T14:22:31.412Z _(via zen-userscript)_
**URL:** `https://my-app.vercel.app/dashboard`

​```
{
  "message": "Cannot read properties of undefined (reading 'map')",
  "filename": "https://my-app.vercel.app/_next/static/chunks/main.js",
  "lineno": 1247,
  ...
}
​```
```

Inside the code block: stringified primitives for simple logs, JSON for objects, or `Error: <message>\n<stack>` for errors. Circular refs become `[Circular]`, functions become `[Function: name]`, DOM elements become `{__type: "Element", tag, id, class}`.

## Configuration

The server reads these env vars (set before launching it):

| Var | Default | Purpose |
|---|---|---|
| `PEEK_PORT` | `31337` | Local server port |
| `PEEK_LOG_FILE` | `.peek/logs.md` | Output path (relative to cwd) |
| `PEEK_MAX_BYTES` | `524288` | Rotate to `.previous.md` when exceeded |

If `PEEK_PORT` changes, also update:
- Chrome extension: popup → port field → Save
- Userscript: `PORT` constant at the top of `peek.user.js`

## Common issues

- **Log file exists but is empty / stale.** Server isn't running, capture client is disabled, or URL pattern excludes the test page. For Chrome: check the extension popup ("Test connection"). For userscript: check the userscript manager's toolbar to confirm the script is enabled for the current site.
- **No new entries after reload.** Hard reload with Cmd+Shift+R / Ctrl+Shift+R to bypass SW cache.
- **Userscript fetch blocked.** The deployed site sets a strict CSP `connect-src` that excludes localhost. Switch userscript to `@grant GM_xmlhttpRequest` (instructions in the comment block at the top of the .user.js file). The Chrome extension is immune to this because its fetch runs in the extension service worker context.
- **Service worker "extension context invalidated".** Extension was reloaded while page was open. Reload the tab.

## Don't

- Don't read the entire log file if it's large — `tail` the last ~200 lines or use a view range.
- Don't paste raw log entries back to the user verbatim — summarize the relevant ones.
- Don't ignore the logs because you have a hypothesis from inspecting the code. The logs are ground truth; your hypothesis is a guess.
- Don't suggest the user install browser DevTools or use the DevTools console manually — that defeats the purpose of this skill.

## See also

- `plan.md` — full architecture rationale and per-browser strategy.
- `references/architecture.md` — internal design notes (read if the user wants to extend or modify the skill).
- `scripts/server.js` — the local sink. Pure Node, no dependencies.
- `extension/` — Chromium extension. MV3, MAIN/ISOLATED content scripts, service worker.
- `userscript/peek.user.js` — universal userscript for Zen, Safari, and any other browser with a userscript manager.
