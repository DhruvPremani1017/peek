const $ = (id) => document.getElementById(id);
const status = (text, kind = '') => {
  const el = $('status');
  el.textContent = text;
  el.className = 'status' + (kind ? ' ' + kind : '');
};

async function load() {
  const data = await chrome.storage.local.get(['enabled', 'port', 'urlPattern']);
  $('enabled').checked = data.enabled !== false;
  $('port').value = data.port || 31337;
  $('urlPattern').value = data.urlPattern || '';
}

async function save() {
  const port = parseInt($('port').value, 10);
  if (!port || port < 1 || port > 65535) {
    status('Port must be 1–65535.', 'bad');
    return;
  }
  await chrome.storage.local.set({
    enabled: $('enabled').checked,
    port,
    urlPattern: $('urlPattern').value.trim(),
  });
  status('Settings saved.', 'ok');
}

async function test() {
  const port = parseInt($('port').value, 10) || 31337;
  status('Testing...');
  try {
    const r = await fetch(`http://localhost:${port}/health`, { cache: 'no-store' });
    if (r.ok) {
      const data = await r.json();
      status(`✓ Connected. Writing to:\n${data.logFile}`, 'ok');
    } else {
      status(`Server reachable but returned ${r.status}.`, 'bad');
    }
  } catch (e) {
    status('✗ Not reachable. Run `node scripts/server.js` in your repo.', 'bad');
  }
}

$('save').addEventListener('click', save);
$('test').addEventListener('click', test);
load();
