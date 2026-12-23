'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { listChats, parseId } = require('../history');

const id = '11111111-2222-7333-8444-555555555555';

function createFixture(file, sql) {
  const sqlite = process.getBuiltinModule?.('node:sqlite');
  if (!sqlite) return execFileSync('/usr/bin/sqlite3', ['-init', os.devNull, file, sql]);
  const db = new sqlite.DatabaseSync(file);
  try { db.exec(sql); } finally { db.close(); }
}

function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex tabs-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('allow only IDs and exact local routes', () => {
  assert.equal(parseId(' ' + id), id);
  assert.equal(parseId('openai-codex://route/local/' + id), id);
  for (const bad of ['', '../' + id, id + '?x', id + '#test', 'file:///local/' + id]) {
    assert.equal(parseId(bad), undefined);
  }
});

test('missing history never creates a database', async t => {
  const dir = temp(t);
  await assert.rejects(listChats(dir));
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('read-only history, renamed chats, pinned order, archive and subagent filtering', async t => {
  const dir = temp(t);
  const db = path.join(dir, 'state_5.sqlite');
  createFixture(db, `
    CREATE TABLE threads(id TEXT, name TEXT, title TEXT, cwd TEXT, source TEXT,
      archived INT, updated_at INT, is_pinned INT);
    INSERT INTO threads VALUES
    ('${id}', 'گفتگوی  اول', 'original', '/my project', 'vscode', 0, 1000, 1),
    ('a${id.slice(1)}', null, '$(gear) test', '/two', 'cli', 0, 2000, 0),
    ('b${id.slice(1)}', null, 'archived', '/', 'vscode', 1, 2000, 0),
    ('c${id.slice(1)}', null, 'helper', '/', 'subagent', 0, 2000, 0),
    ('../bad', null, 'bad', '/', 'vscode', 0, 3000, 0);
    ALTER TABLE threads ADD COLUMN created_at_ms INTEGER;
    ALTER TABLE threads ADD COLUMN originator TEXT;`);
  const before = fs.readFileSync(db);
  const chats = await listChats(dir);
  assert.deepEqual(chats.map(item => item.label), ['گفتگوی اول', '＄(gear) test']);
  assert.equal(chats[0].detail, '/my project · ' + id);
  assert.deepEqual(fs.readFileSync(db), before);
});

test('official session index names take precedence over a raw prompt and missing names stay unset', async t => {
  const dir = temp(t);
  const db = path.join(dir,'state_5.sqlite');
  createFixture(db, `
    CREATE TABLE threads(id TEXT, name TEXT, title TEXT, cwd TEXT, source TEXT,
      archived INT, updated_at INT, is_pinned INT, created_at_ms INT, originator TEXT);
    INSERT INTO threads VALUES ('${id}',null,'prompt','/work','vscode',0,1,0,1,'codex_vscode');`);
  assert.equal((await listChats(dir))[0].codexName,undefined);
  fs.writeFileSync(path.join(dir,'session_index.jsonl'),JSON.stringify({id,thread_name:'old'})+'\n'+
    JSON.stringify({id,thread_name:'نام خود Codex'})+'\n{');
  const [row] = await listChats(dir);
  assert.equal(row.codexName, 'نام خود Codex');
  assert.equal(row.label, row.codexName);
});

test('shared composer reads only the selected thread’s saved model, effort and access', async t => {
  const {threadSettings} = require('../history');
  const dir = temp(t);
  const db = path.join(dir,'state_5.sqlite');
  createFixture(db, `
    CREATE TABLE threads(id TEXT, model TEXT, reasoning_effort TEXT, sandbox_policy TEXT, approval_mode TEXT);
    INSERT INTO threads VALUES ('${id}','gpt-6.3-astra','high','{"type":"disabled"}','never'),
      ('a${id.slice(1)}','other','low','{"type":"managed","file_system":{"private":true}}','on-request');`);
  const before = fs.readFileSync(db);
  assert.deepEqual(await threadSettings(id,dir),{model:'GPT-6.3 Astra',effort:'High',access:'Full access'});
  assert.equal((await threadSettings('a'+id.slice(1),dir)).access,'Managed');
  assert.equal(await threadSettings(id+"' OR 1=1",dir),undefined);
  assert.equal(await threadSettings('b'+id.slice(1),dir),undefined);
  assert.deepEqual(fs.readFileSync(db),before);
});

test('an invalid local index is rejected without modifying it or opening a new database', async t => {
  const dir = temp(t);
  const db = path.join(dir, 'state_5.sqlite');
  fs.writeFileSync(db, 'not a database');
  await assert.rejects(listChats(dir));
  assert.equal(fs.readFileSync(db, 'utf8'), 'not a database');
  assert.deepEqual(fs.readdirSync(dir), ['state_5.sqlite']);
});
