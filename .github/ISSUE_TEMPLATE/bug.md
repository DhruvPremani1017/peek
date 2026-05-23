---
name: Bug report
about: Something's not working — let's fix it
title: '[bug] '
labels: bug
---

## What broke

<!-- One sentence describing the unexpected behavior. -->

## Environment

- **OS:** <!-- macOS 14.5 / Windows 11 / Ubuntu 24.04 -->
- **Browser:** <!-- Chrome 131 / Zen 1.0.2 / Safari 17.5 -->
- **Capture client:** <!-- Chrome extension / Violentmonkey userscript / Userscripts.app -->
- **Node version:** <!-- output of `node --version` -->
- **Peek version:** <!-- from extension popup, or git commit hash -->

## Repro steps

1.
2.
3.

## What I expected

<!-- e.g. "Errors from /checkout should appear in .peek/logs.md within 1s" -->

## What actually happened

<!-- e.g. "Log file stayed empty" / "Got a CORS error" / "Server crashed" -->

## Relevant log / output

<details>
<summary>Tail of <code>.peek/logs.md</code></summary>

```
(paste here — last ~50 lines is usually enough)
```

</details>

<details>
<summary>Server stdout (the terminal where you ran <code>node scripts/server.js</code>)</summary>

```
(paste here)
```

</details>

## Anything else?

<!-- Screenshot of DevTools console errors, link to the deployed site if public, etc. -->
