// ==UserScript==
// @name         Peek
// @namespace    https://github.com/DhruvPremani1017/peek
// @version      1.0.0
// @description  Pipe browser console output to your local repo for Claude Code. Works in Zen (via Violentmonkey), Safari (via Userscripts.app), and any other browser with a userscript manager.
// @author       Dhruv Premani
// @license      MIT
// @match        *://*/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

/*
  ╔════════════════════════════════════════════════════════════════════════╗
  ║  CONFIG — edit these two lines if needed.                              ║
  ║                                                                        ║
  ║  PORT         must match the PEEK_PORT used by `node scripts/server.js`║
  ║               default: 31337                                           ║
  ║                                                                        ║
  ║  URL_PATTERN  regex string. Leave '' to capture from every site.       ║
  ║               Example: 'my-app\\.vercel\\.app' to only capture from    ║
  ║               your deployed app.                                       ║
  ╚════════════════════════════════════════════════════════════════════════╝
*/
const PORT = 31337;
const URL_PATTERN = '';

/*
  ────────────────────────────────────────────────────────────────────────
  Browser support
  ────────────────────────────────────────────────────────────────────────
   • Zen / Firefox       → install Violentmonkey or Tampermonkey, then open
                            this file in the browser — manager will prompt.
   • Safari (macOS/iOS)  → install Userscripts.app (free, App Store),
                            point it at a folder, drop this file in.
   • Chrome / Edge / etc → use the bundled extension instead for popup UI,
                            or Tampermonkey if you prefer userscripts.

  ────────────────────────────────────────────────────────────────────────
  CSP-strict sites
  ────────────────────────────────────────────────────────────────────────
  If your deployed site sends a strict `Content-Security-Policy: connect-src`
  header that doesn't include localhost, the fetch below will be blocked.
  Workaround: change @grant from 'none' to 'GM_xmlhttpRequest' and add
  `// @connect localhost` lines, then call GM_xmlhttpRequest in `send()`.
  GM_xmlhttpRequest runs in the userscript manager's extension context and
  bypasses page CSP. Most vibe-coded apps don't set strict CSP — try the
  default first.
*/

(function () {
  'use strict';

  if (window.__peekInstalled) return;
  window.__peekInstalled = true;

  if (URL_PATTERN) {
    try {
      if (!new RegExp(URL_PATTERN).test(location.href)) return;
    } catch (e) { /* malformed regex — fall through */ }
  }

  // ---- Serialization ------------------------------------------------------

  function safeSerialize(value, seen, depth) {
    seen = seen || new WeakSet();
    depth = depth || 0;
    if (depth > 4) return '[Too deep]';
    if (value === null || value === undefined) return value;
    if (typeof value === 'function') return '[Function: ' + (value.name || 'anonymous') + ']';
    if (typeof value === 'symbol') return value.toString();
    if (typeof value === 'bigint') return value.toString() + 'n';
    if (typeof value !== 'object') return value;

    if (value instanceof Error) {
      return { __type: 'Error', message: value.message, name: value.name, stack: value.stack };
    }
    if (value instanceof Date) return { __type: 'Date', value: value.toISOString() };
    if (value instanceof RegExp) return { __type: 'RegExp', value: value.toString() };
    if (typeof Element !== 'undefined' && value instanceof Element) {
      return { __type: 'Element', tag: value.tagName, id: value.id, class: value.className };
    }

    if (seen.has(value)) return '[Circular]';
    seen.add(value);

    try {
      if (Array.isArray(value)) {
        return value.slice(0, 100).map(function (v) { return safeSerialize(v, seen, depth + 1); });
      }
      const out = {};
      let count = 0;
      for (const key of Object.keys(value)) {
        if (count++ > 100) { out['__truncated__'] = true; break; }
        try { out[key] = safeSerialize(value[key], seen, depth + 1); }
        catch (e) { out[key] = '[Unserializable: ' + e.message + ']'; }
      }
      return out;
    } catch (e) {
      return '[Unserializable: ' + e.message + ']';
    }
  }

  // ---- Browser detection (for the source field in payloads) ---------------

  function detectSource() {
    const ua = navigator.userAgent || '';
    if (/Zen[\/\s]/.test(ua)) return 'zen-userscript';
    if (/Safari/.test(ua) && !/Chrome/.test(ua) && !/Chromium/.test(ua)) return 'safari-userscript';
    if (/Firefox/.test(ua)) return 'firefox-userscript';
    return 'userscript';
  }
  const SOURCE = detectSource();

  // ---- Send to local server -----------------------------------------------

  function send(level, args) {
    try {
      const payload = {
        level: level,
        args: Array.prototype.slice.call(args).map(function (a) { return safeSerialize(a); }),
        timestamp: new Date().toISOString(),
        url: location.href,
        userAgent: navigator.userAgent,
        source: SOURCE,
      };
      // Server returns Access-Control-Allow-Origin: *, so CORS isn't an issue.
      // CSP-restricted sites may block this — see the comment block at the top.
      fetch('http://localhost:' + PORT + '/log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
        mode: 'cors',
      }).catch(function () { /* server not running; drop silently */ });
    } catch (e) {
      // Never let logging break the page.
    }
  }

  // ---- Wrap console.* -----------------------------------------------------

  ['log', 'info', 'warn', 'error', 'debug'].forEach(function (method) {
    const original = console[method].bind(console);
    console[method] = function () {
      try { send(method, arguments); } catch (e) {}
      return original.apply(console, arguments);
    };
  });

  // ---- Uncaught errors ----------------------------------------------------

  window.addEventListener('error', function (event) {
    send('uncaught_error', [{
      message: event.message,
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
      error: event.error ? {
        message: event.error.message,
        stack: event.error.stack,
        name: event.error.name,
      } : null,
    }]);
  });

  // ---- Unhandled promise rejections ---------------------------------------

  window.addEventListener('unhandledrejection', function (event) {
    const reason = event.reason;
    send('unhandled_rejection', [
      reason instanceof Error
        ? { message: reason.message, stack: reason.stack, name: reason.name }
        : { reason: safeSerialize(reason) }
    ]);
  });

  // ---- alert / confirm / prompt -------------------------------------------

  const origAlert = window.alert;
  window.alert = function (msg) { send('alert', [msg]); return origAlert.apply(window, arguments); };
  const origConfirm = window.confirm;
  window.confirm = function (msg) { send('confirm', [msg]); return origConfirm.apply(window, arguments); };
  const origPrompt = window.prompt;
  window.prompt = function (msg, def) { send('prompt', [msg, def]); return origPrompt.apply(window, arguments); };

  send('info', ['[peek] Userscript installed (' + SOURCE + ', port ' + PORT + ').']);
})();
