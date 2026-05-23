// Runs in the ISOLATED content-script world.
// Listens for messages posted by injected.js (which runs in MAIN world)
// and forwards them to the background service worker.
window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  const data = event.data;
  if (!data || data.__vibeConsole !== true) return;

  try {
    chrome.runtime.sendMessage({ type: 'vibe-log', payload: data.payload });
  } catch (e) {
    // Extension context may have been invalidated (e.g. after reload).
  }
});
