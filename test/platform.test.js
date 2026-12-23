'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {selectChats} = require('../history');
const manifest = require('../package.json');

test('the public package supports all desktop platforms and links to GitHub', () => {
  assert.equal(manifest.os, undefined);
  assert.equal(manifest.cpu, undefined);
  assert.equal(manifest.homepage, 'https://github.com/saeidtf/grok-build-codex-tabs');
  assert.equal(manifest.repository.url, manifest.homepage + '.git');
  assert.ok(!manifest.dependencies);
});

test('Windows project filtering handles sibling folders, drive letters, device prefixes and UNC paths', () => {
  const rows = ['C:/APP/sub', 'C:/application', 'D:/app', 'C:/app', '//?/C:/app/src',
    '//server/share/app', '//server/share/app2', '//?/UNC/server/share/app/src'].map((cwd,id) => ({cwd,id}));
  const inside = root => selectChats(rows, new Set(), [root], path.win32).map(row => row.id);
  assert.deepEqual(inside('C:/app'), [0,3,4]);
  assert.deepEqual(inside('//server/share/app'), [5,7]);
});

for (const [os, folder] of Object.entries({darwin:'macos', win32:'windows', linux:'linux'})) {
  for (const [cpu, arch] of Object.entries({x64:'x86_64', arm64:'aarch64'})) {
    test('resolve bundled Codex for ' + os + ' ' + cpu, () => {
      const {codexBinary} = require('../platform');
      const win = os === 'win32';
      const paths = win ? path.win32 : path.posix;
      const root = win ? 'C:/Program Files/OpenAI' : '/opt/OpenAI';
      assert.equal(codexBinary(root, os, cpu),
        paths.join(root, 'bin', folder + '-' + arch, win ? 'codex.exe' : 'codex'));
    });
  }
}

test('unsupported targets cannot launch the wrong client from the system path', () => {
  const {codexBinary} = require('../platform');
  assert.throws(() => codexBinary('/test', 'linux', 'ia32'), /unsupported/i);
  assert.throws(() => codexBinary('/test', 'unknown', 'arm64'), /unsupported/i);
});

test('lsof uses a system location on Unix and is never launched on Windows', () => {
  const {writerTool} = require('../platform');
  assert.equal(writerTool('darwin'), '/usr/sbin/lsof');
  assert.equal(writerTool('linux'), '/usr/bin/lsof');
  assert.equal(writerTool('win32'), undefined);
});

test('the packaged runtime includes the SQLite worker and all platform helpers', () => {
  for (const file of ['platform.js', 'sqliteWorker.js', 'windowsWriter.js']) assert.ok(manifest.files.includes(file));
  const config = manifest.contributes.configuration.properties;
  assert.equal(config['codexTabs.tabTitles'].default, false);
  assert.equal(config['codexTabs.usageMode'].default, 'manual');
});
