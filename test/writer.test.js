'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {once} = require('node:events');
const {spawn, execFile} = require('node:child_process');
const {promisify} = require('node:util');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {writerOwner} = require('../routing');

const id = '11111111-2222-7333-8444-555555555555';

test('a live writer is recognized, but a stale lock cannot authorize a send', {timeout:45000}, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tabs ' فارسی "));
  const old = process.env.CODEX_HOME;
  process.env.CODEX_HOME = dir;
  const binary = path.join(dir, process.platform === 'win32' ? 'codex.exe' : 'codex');
  const file = path.join(dir, 'thread-writer-locks', id + '.lock');
  let child;
  t.after(async () => {
    if (old == null) delete process.env.CODEX_HOME;
    else process.env.CODEX_HOME = old;
    if (child && child.exitCode == null && child.signalCode == null) {
      child.kill();
      await once(child,'close');
    }
    fs.rmSync(dir, {recursive:true, force:true, maxRetries:4});
  });
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file, '');
  fs.copyFileSync(process.execPath, binary);
  const args = [binary, '-e', "require('node:fs').openSync(process.argv[1], 'r+'); process.send('ready'); process.on('message', () => process.exit(0));", file];
  if (process.platform === 'linux') args.unshift('/usr/bin/flock', '-F', file);
  child = spawn(args[0], args.slice(1), {stdio:['ignore','ignore','inherit','ipc'],windowsHide:true});
  const ready = await Promise.race([once(child, 'message'), once(child, 'exit')]);
  assert.equal(ready[0], 'ready', 'synthetic writer started');
  if (process.platform === 'linux') {
    const {linuxLockPid} = require('../routing');
    const proc = '/proc/' + child.pid;
    const stat = fs.statSync(file, {bigint:true});
    const locks = fs.readFileSync('/proc/locks', 'utf8');
    const name = fs.readFileSync(proc + '/comm', 'utf8').trim();
    const exe = path.basename(fs.readlinkSync(proc + '/exe'));
    t.diagnostic('Synthetic writer name=' + name + ', executable=' + exe);
    assert.equal(exe, 'codex');
    assert.equal(linuxLockPid(locks, stat), child.pid, 'the synthetic writer owns this file lock');
  }
  assert.equal(await writerOwner(id, {fresh:true}), 'local', 'live writer belongs to this host');
  const probe = "require('./routing').writerOwner(process.argv[1], {fresh:true}).then(scope => console.log(scope))";
  const {stdout} = await promisify(execFile)(process.execPath, ['-e', probe, id], {
    cwd:path.join(__dirname, '..'), timeout:12000, windowsHide:true
  });
  assert.equal(stdout.trim(), 'external', 'a different host sees a shared chat');
  const closed = once(child, 'close');
  child.send('quit');
  await closed;
  assert.equal(await writerOwner(id, {fresh:true}), undefined, 'stale file cannot authorize a send');
  assert.equal(fs.readFileSync(file,'utf8'), '');
});

test('Linux locks match device and inode, excluding readers, waiters and anonymous owners', () => {
  const {linuxLockPid} = require('../routing');
  const file = {dev:0x10002fn, ino:9999999999999999n};
  const rows = [
    '10: FLOCK  ADVISORY  READ 35 00:12f:9999999999999999 0 EOF',
    '11: -> FLOCK  ADVISORY  WRITE 36 00:12f:9999999999999999 0 EOF',
    '12: POSIX  ADVISORY  WRITE 37 01:12f:9999999999999999 0 EOF',
    '13: POSIX  ADVISORY  WRITE 38 00:12f:9999999999999998 0 EOF',
    '14: OFDLCK ADVISORY WRITE -1 00:12f:9999999999999999 0 EOF'
  ];
  assert.equal(linuxLockPid(rows.join('\n'), file), undefined);
  rows.push('16: FLOCK  ADVISORY  WRITE 39 00:12f:9999999999999999 0 EOF');
  assert.equal(linuxLockPid(rows.join('\n'), file), 39);
});
