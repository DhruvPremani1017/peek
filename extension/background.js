// Background service worker. Receives log events from content scripts
// and POSTs them to the local peek server.

const DEFAULTS = {
  enabled: true,
  port: 31337,
  urlPattern: '', // empty = match all
};

async function getSettings() {
  const data = await chrome.storage.local.get(['enabled', 'port', 'urlPattern']);
  return { ...DEFAULTS, ...data };
}

function urlMatches(url, pattern) {
  if (!pattern) return true;
  try { return new RegExp(pattern).test(url); }
  catch { return url.includes(pattern); }
}

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || msg.type !== 'vibe-log') return;

  (async () => {
    const settings = await getSettings();
    if (!settings.enabled) return;

    const tabUrl = (sender.tab && sender.tab.url) || (msg.payload && msg.payload.url);
    if (!urlMatches(tabUrl || '', settings.urlPattern)) return;

    try {
      await fetch(`http://localhost:${settings.port}/log`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(msg.payload),
        keepalive: true,
      });
    } catch (e) {
      // Local server not running — silently drop.
    }
  })();
});

chrome.runtime.onInstalled.addListener(async () => {
  const data = await chrome.storage.local.get(['enabled', 'port']);
  if (data.enabled === undefined) await chrome.storage.local.set({ enabled: true });
  if (data.port === undefined) await chrome.storage.local.set({ port: DEFAULTS.port });
});
