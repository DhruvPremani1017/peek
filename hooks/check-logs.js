#!/usr/bin/env node
/**
 * peek — UserPromptSubmit hook.
 *
 * Runs before each user prompt in Claude Code. Tails .peek/logs.md
 * for new error/warning entries since the previous prompt and emits them so
 * Claude sees them automatically — the user doesn't have to ask "check the
 * logs".
 *
 * Tracks position via .peek/.cursor (a byte offset). Resets to 0 if
 * the log file shrinks (server-side rotation).
 *
 * Filters to high-severity entries only:
 *   UNCAUGHT ERROR, UNHANDLED REJECTION, ERROR, WARN.
 *
 * Safe in any project: silent no-op if the log file doesn't exist, and
 * swallows any internal error rather than blocking the prompt.
 */
import { open, readFile, writeFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const LOG_FILE    = resolve(process.cwd(), '.peek/logs.md');
const CURSOR_FILE = resolve(process.cwd(), '.peek/.cursor');
const TRACKED     = new Set(['UNCAUGHT ERROR', 'UNHANDLED REJECTION', 'ERROR', 'WARN']);
const MAX_ENTRIES = 20;

async function main() {
  if (!existsSync(LOG_FILE)) return;

  const size = (await stat(LOG_FILE)).size;
  let cursor = 0;
  try {
    cursor = parseInt(await readFile(CURSOR_FILE, 'utf8'), 10);
    if (!Number.isFinite(cursor) || cursor > size) cursor = 0;
  } catch { /* first run, or unreadable — treat as 0 */ }

  if (cursor >= size) return;

  const fh  = await open(LOG_FILE, 'r');
  const buf = Buffer.alloc(size - cursor);
  await fh.read(buf, 0, buf.length, cursor);
  await fh.close();

  const chunk   = buf.toString('utf8');
  const entries = chunk.split(/\n(?=### )/).filter((e) => e.startsWith('### '));
  const hits    = entries.filter((e) => {
    const m = e.match(/^### \S+\s+(.+?)\s+—/);
    return m && TRACKED.has(m[1].trim());
  });

  await writeFile(CURSOR_FILE, String(size));

  if (hits.length === 0) return;

  const recent     = hits.slice(-MAX_ENTRIES);
  const truncated  = hits.length > MAX_ENTRIES;
  const noun       = hits.length === 1 ? 'error/warning' : 'errors/warnings';
  const tailSuffix = truncated ? ` (showing the ${MAX_ENTRIES} most recent)` : '';

  process.stdout.write(
    `<peek-auto-notify>\n` +
    `${hits.length} new browser-side ${noun} arrived in ` +
    `.peek/logs.md since the last prompt${tailSuffix}:\n\n` +
    recent.map((e) => e.trim()).join('\n\n') +
    `\n</peek-auto-notify>\n`
  );
}

main().catch(() => { /* never block the prompt on hook errors */ });
