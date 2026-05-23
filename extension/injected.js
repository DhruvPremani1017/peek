// Runs in the page's MAIN world (same JS context as the site's code).
// Wraps console.* and a few related globals, then posts the data out via
// window.postMessage so the ISOLATED-world content script can pick it up.
(function () {
  if (window.__peekInstalled) return;
  window.__peekInstalled = true;

  const METHODS = ['log', 'info', 'warn', 'error', 'debug'];
  const original = {};

  function safeSerialize(value, seen = new WeakSet(), depth = 0) {
    if (depth > 4) return '[Too deep]';
    if (value === null || value === undefined) return value;
    if (typeof value === 'function') return `[Function: ${value.name || 'anonymous'}]`;
    if (typeof value === 'symbol') return value.toString();
    if (typeof value === 'bigint') return value.toString() + 'n';
    if (typeof value !== 'object') return value;

    if (value instanceof Error) {
      return { __type: 'Error', message: value.message, name: value.name, stack: value.stack };
    }
    if (value instanceof Date) return { __type: 'Date', value: value.toISOString() };
    if (value instanceof RegExp) return { __type: 'RegExp', value: value.toString() };
    if (value instanceof Element) {
      return { __type: 'Element', tag: value.tagName, id: value.id, class: value.className };
    }

    if (seen.has(value)) return '[Circular]';
    seen.add(value);

    try {
      if (Array.isArray(value)) {
        return value.slice(0, 100).map((v) => safeSerialize(v, seen, depth + 1));
      }
      const out = {};
      let count = 0;
      for (const key of Object.keys(value)) {
        if (count++ > 100) { out['__truncated__'] = true; break; }
        try { out[key] = safeSerialize(value[key], seen, depth + 1); }
        catch (e) { out[key] = `[Unserializable: ${e.message}]`; }
      }
      return out;
    } catch (e) {
      return `[Unserializable: ${e.message}]`;
    }
  }

  function send(level, args) {
    try {
      const payload = {
        level,
        args: Array.from(args).map((a) => safeSerialize(a)),
        timestamp: new Date().toISOString(),
        url: window.location.href,
        userAgent: navigator.userAgent,
        source: 'chrome-extension',
      };
      window.postMessage({ __vibeConsole: true, payload }, '*');
    } catch (e) {
      // never let logging break the page
    }
  }

  METHODS.forEach((method) => {
    original[method] = console[method].bind(console);
    console[method] = function (...args) {
      try { send(method, args); } catch (e) {}
      return original[method](...args);
    };
  });

  window.addEventListener('error', (event) => {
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

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    send('unhandled_rejection', [reason instanceof Error
      ? { message: reason.message, stack: reason.stack, name: reason.name }
      : { reason: safeSerialize(reason) }
    ]);
  });

  const origAlert = window.alert;
  window.alert = function (msg) { send('alert', [msg]); return origAlert.apply(this, arguments); };
  const origConfirm = window.confirm;
  window.confirm = function (msg) { send('confirm', [msg]); return origConfirm.apply(this, arguments); };
  const origPrompt = window.prompt;
  window.prompt = function (msg, def) { send('prompt', [msg, def]); return origPrompt.apply(this, arguments); };

  send('info', ['[peek] Console interceptor installed (Chrome extension).']);
})();
