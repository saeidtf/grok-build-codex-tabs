'use strict';

const fs = require('node:fs');
const readline = require('node:readline');
const { execFile } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const { projectPath } = require('./platform');
const { promisify } = require('node:util');

const run = promisify(execFile);
const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const listCache = new Map();
const settingsCache = new Map();

async function statSig(file) {
  try {
    const info = await fs.promises.stat(file);
    return `${info.mtimeMs}:${info.size}:${info.ino}`;
  } catch {
    return '';
  }
}

async function dbSig(home, includeIndex = false) {
  const parts = await Promise.all([
    statSig(path.join(home, 'state_5.sqlite')),
    statSig(path.join(home, 'state_5.sqlite-wal')),
    includeIndex ? statSig(path.join(home, 'session_index.jsonl')) : ''
  ]);
  if (!parts[0]) return '';
  return parts.join('|');
}

function parseId(value) {
  const id = value.trim().replace(/^openai-codex:\/\/route\/local\//i, '');
  return idPattern.test(id) ? id.toLowerCase() : undefined;
}

function clean(value) {
  return String(value ?? '').replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ').replaceAll('$(', '＄(').trim();
}

// Read only the local index. Never open rollout files or modify the database.
function codexHome() {
  return process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
}

async function indexedNames(home, missing) {
  const names = new Map();
  if (!missing.size) return names;
  const file = fs.createReadStream(path.join(home, 'session_index.jsonl'), {encoding: 'utf8'});
  try {
    for await (const line of readline.createInterface({input: file, crlfDelay: Infinity})) {
      let entry;
      try { entry = JSON.parse(line); } catch { continue; }
      if (missing.has(entry?.id) && typeof entry.thread_name === 'string') {
        names.set(entry.id, clean(entry.thread_name));
      }
    }
  } catch {
    // Older Codex versions may only maintain the SQLite index.
  } finally { file.destroy(); }
  return names;
}

async function queryIndex(file, sql, busyMs, timeout, maxBuffer) {
  if (!process.getBuiltinModule?.('node:sqlite')) {
    // Older Electron hosts may predate the built-in SQLite module.
    if (!['darwin', 'linux'].includes(process.platform)) throw new Error('Update your editor for SQLite support.');
    const {stdout} = await run('/usr/bin/sqlite3',
      ['-init', os.devNull, '-readonly', '-batch', '-json', '-cmd', '.timeout ' + busyMs, file, sql],
      {timeout, maxBuffer});
    return JSON.parse(stdout.trim() || '[]');
  }
  return new Promise((resolve, reject) => {
    const worker = new Worker(require.resolve('./sqliteWorker'), {workerData:{file, sql, busyMs, maxBuffer}});
    const timer = setTimeout(() => {
      reject(new Error('Codex index read timed out.'));
      void worker.terminate();
    }, timeout);
    let rows;
    worker.once('message', result => { rows = result; });
    worker.once('error', reject);
    worker.once('exit', code => {
      clearTimeout(timer);
      if (code === 0 && rows) resolve(rows);
      else reject(new Error('Codex index worker exited without a result.'));
    });
  });
}

async function threadSettings(id, home = codexHome()) {
  if (typeof id !== 'string' || parseId(id) !== id || !path.isAbsolute(home)) return;
  const sig = await dbSig(home, false);
  if (!sig) return;
  const cacheKey = home + '\0' + id;
  const cached = settingsCache.get(cacheKey);
  if (cached && cached.sig === sig) return cached.value;
  const db = path.join(home, 'state_5.sqlite');
  const sql = `SELECT model, reasoning_effort, approval_mode,
    CASE WHEN json_valid(sandbox_policy) THEN json_extract(sandbox_policy,'$.type') END AS policy,
    CASE WHEN json_valid(sandbox_policy) THEN
      json_extract(sandbox_policy,'$.file_system.type') = 'restricted'
      AND json_array_length(sandbox_policy,'$.file_system.entries') = 1
      AND json_extract(sandbox_policy,'$.file_system.entries[0].access') = 'read'
    END AS read_only
    FROM threads WHERE id = '${id}' LIMIT 1`;
  const [row] = await queryIndex(db, sql, 500, 1500, 8192);
  let value;
  if (row) {
    const title = value => clean(value).replace(/\b[a-z]/g, c => c.toUpperCase());
    const model = clean(row.model).replace(/^gpt-([\d.]+)(?:-(.+))?$/i,
      (_, version, name) => 'GPT-' + version + (name ? ' ' + title(name.replaceAll('-', ' ')) : ''));
    let access = 'Permissions';
    if (['danger-full-access','disabled'].includes(row.policy) && row.approval_mode === 'never') access = 'Full access';
    else if (row.policy === 'workspace-write') access = 'Workspace';
    else if (row.policy === 'read-only' || (row.policy === 'managed' && row.read_only)) access = 'Read only';
    else if (row.policy === 'managed') access = 'Managed';
    value = {model, effort:title(row.reasoning_effort), access};
  }
  if (settingsCache.size > 100) settingsCache.clear();
  settingsCache.set(cacheKey, {sig, value});
  return value;
}

async function listChats(home = codexHome()) {
  if (!path.isAbsolute(home)) throw new Error('CODEX_HOME must be absolute.');
  const sig = await dbSig(home, true);
  if (!sig) throw new Error('state_5.sqlite not found');
  const cached = listCache.get(home);
  if (cached && cached.sig === sig) return cached.rows;
  const db = path.join(home, 'state_5.sqlite');
  const sql = `SELECT id, name, substr(title, 1, 150) AS label,
    cwd, updated_at, source, created_at_ms, originator FROM threads
    WHERE archived = 0 AND source IN ('vscode','cli','exec','appServer')
    ORDER BY is_pinned DESC, updated_at DESC, id`;
  const rows = (await queryIndex(db, sql, 1500, 5000, 16 * 1024 * 1024))
    .filter(row => idPattern.test(row.id));
  const names = await indexedNames(home, new Set(rows.filter(row => !clean(row.name)).map(row => row.id)));
  const mapped = rows.map(row => ({
    codexName: clean(row.name) || names.get(row.id),
    id: row.id,
    created: row.created_at_ms,
    originator: row.originator,
    cwd: row.cwd,
    folder: clean(path.basename(row.cwd || '')),
    label: clean(row.name) || names.get(row.id) || clean(row.label) || 'Untitled chat',
    description: new Date(row.updated_at * 1000).toLocaleString() + ' · ' + row.source,
    detail: clean(row.cwd) + ' · ' + row.id
  }));
  if (listCache.size > 8) listCache.clear();
  listCache.set(home, { sig, rows: mapped });
  return mapped;
}

function selectChats(rows, pins, roots, paths = path) {
  const picked = [];
  const rest = [];
  for (const row of rows) {
    if (roots && !roots.some(root => {
      if (!row.cwd || !paths.isAbsolute(row.cwd)) return false;
      const rel = paths.relative(projectPath(root, paths), projectPath(row.cwd, paths));
      return rel === '' || (rel !== '..' && !rel.startsWith('..' + paths.sep) && !paths.isAbsolute(rel));
    })) continue;
    if (pins.has(row.id)) picked.push({ ...row, pinned: true });
    else rest.push(row);
  }
  return picked.concat(rest);
}

module.exports = { codexHome, listChats, parseId, selectChats, threadSettings };
