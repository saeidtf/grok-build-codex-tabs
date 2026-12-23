'use strict';

// Run only in a dedicated extension test instance with a synthetic CODEX_HOME.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vscode = require('vscode');
const { listChats } = require('../history');
const { execFileSync } = require('node:child_process');
const execute = (...args) => vscode.commands.executeCommand(...args);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const tabs = () => vscode.window.tabGroups.all.flatMap(group => group.tabs);

async function expectActive(route) {
  for (let i = 0; i < 80; i++) {
    const active = vscode.window.tabGroups.activeTabGroup.activeTab;
    if (active?.input instanceof vscode.TabInputCustom &&
        active.input.viewType === 'chatgpt.conversationEditor' &&
        active.input.uri.scheme === 'openai-codex' && active.input.uri.authority === 'route' &&
        active.input.uri.path === route && !active.isPreview) {
      assert.equal(tabs().filter(t => t.input?.uri?.path === route).length, 1);
      console.log('PASS active permanent Codex editor', route);
      return;
    }
    await wait(125);
  }
  assert.fail('Missing active Codex editor for ' + route);
}

async function pickFirst() {
  const selection = execute('codexTabs.search');
  await wait(1400);
  await execute('workbench.action.quickOpenSelectNext');
  await execute('workbench.action.quickOpenSelectNext');
  await execute('workbench.action.acceptSelectedQuickOpenItem');
  await selection;
}

exports.run = async function run() {
  const root = process.env.CODEX_TABS_TEST_DIR;
  assert.ok(root && root.startsWith('/tmp/grok-tabs.'));
  assert.equal(process.env.CODEX_HOME, path.join(root, 'home/.codex'));
  assert.ok(vscode.workspace.isTrusted);
  assert.equal(fs.realpathSync(vscode.workspace.workspaceFolders[0].uri.fsPath), fs.realpathSync(path.join(root, 'sample')));
  const codex = vscode.extensions.getExtension('openai.chatgpt');
  assert.ok(fs.realpathSync(codex.extensionPath).startsWith(fs.realpathSync(path.join(root, 'exts')) + '/'));
  const options = vscode.workspace.getConfiguration('codexTabs');
  await options.update('tabTitles',true,vscode.ConfigurationTarget.Global);
  await options.update('usageMode','manual',vscode.ConfigurationTarget.Global);
  const db = path.join(root,'home/.codex/state_5.sqlite');
  const sql = query => execFileSync('/usr/bin/sqlite3', ['-init', '/dev/null',db,query]);
  sql("UPDATE threads SET name=title WHERE title LIKE 'orchid-seed%'");
  const [first, second] = await listChats();
  assert.match(first.label, /^orchid-seed/);
  assert.match(second.label, /^orchid-seed/);
  await codex.activate();
  for (const name of ['one.txt', 'two.txt']) {
    await vscode.window.showTextDocument(vscode.Uri.file(path.join(root, 'sample', name)), {preview:false});
  }
  await execute('chatgpt.openSidebar');
  await wait(1500);
  const config = () => vscode.workspace.getConfiguration('workbench.editor.customLabels').inspect('patterns').globalValue;
  const previous = { '**/original.js': 'User label' };
  await vscode.workspace.getConfiguration('workbench.editor.customLabels').update('patterns', previous, vscode.ConfigurationTarget.Global);
  await execute('codexTabs.show');
  await wait(600);
  const { getTreeItem } = require('../panel');
  await execute('codexTabs.pin', second);
  await execute('codexTabs.current');
  await execute('codexTabs.all');
  await pickFirst();
  await expectActive('/local/' + second.id);
  await execute('codexTabs.unpin', second);
  await vscode.window.tabGroups.close(vscode.window.tabGroups.activeTabGroup.activeTab);
  await wait(1000);
  console.log('PASS pin sorting, search and unpin');
  const item = getTreeItem(first);
  assert.equal(item.contextValue, 'codexThread');
  await execute(item.command.command, ...item.command.arguments);
  console.log('PASS tree item command dispatched');
  await expectActive('/local/' + first.id);
  await wait(3000);
  assert.equal(vscode.window.tabGroups.activeTabGroup.activeTab.label,first.label);
  console.log('PASS history title');
  const menu = require('../package.json').contributes.menus['view/item/context'][0];
  assert.ok(menu.when.includes(getTreeItem(second).contextValue));
  await execute(menu.command, second);
  await expectActive('/local/' + second.id);
  await wait(2200);
  assert.equal(vscode.window.tabGroups.activeTabGroup.activeTab.label,second.label);
  console.log('PASS context command opens second conversation');
  await execute('codexTabs.new');
  await wait(800);
  const draft = vscode.window.tabGroups.activeTabGroup.activeTab.input.uri.path;
  assert.ok(draft.startsWith('/extension/panel/new#codex-tabs-'));
  await expectActive(draft);
  await wait(1800);
  const id = '11111111-2222-7333-8444-555555555555';
  try {
    const now = Date.now();
    sql(`INSERT INTO threads (id,rollout_path,created_at,updated_at,source,model_provider,cwd,title,sandbox_policy,approval_mode,created_at_ms,originator)
       SELECT '${id}',rollout_path || '-dummy',created_at,1,source,model_provider,cwd,'first prompt',sandbox_policy,approval_mode,${now},originator FROM threads WHERE id='${first.id}'`);
    await wait(2300);
    console.log('TEST new title',vscode.window.tabGroups.activeTabGroup.activeTab.label);
    assert.equal(vscode.window.tabGroups.activeTabGroup.activeTab.label,'Codex');
    sql(`UPDATE threads SET name='گفتگوی آزمایشی' WHERE id='${id}'`);
    await wait(2400);
    console.log('TEST Persian name',vscode.window.tabGroups.activeTabGroup.activeTab.label);
    assert.equal(vscode.window.tabGroups.activeTabGroup.activeTab.label,'گفتگوی آزمایشی · Codex');
    console.log('PASS live title on new tab and Persian rename');
    sql(`UPDATE threads SET name='A new conversation title from Codex without truncation' WHERE id='${id}'`);
    await wait(2100);
    assert.equal(vscode.window.tabGroups.activeTabGroup.activeTab.label,'A new conversation title from Codex without truncation');
    console.log('PASS full Codex title without added text');
    await vscode.window.tabGroups.close(vscode.window.tabGroups.activeTabGroup.activeTab);
    await wait(800);
    assert.equal(config()[draft],undefined);
  } finally { sql(`DELETE FROM threads WHERE id='${id}'`); }
  await wait(1200);
  const [recent] = await listChats();
  await pickFirst();
  await expectActive('/local/' + recent.id);
  for (const name of ['one.txt', 'two.txt']) assert.ok(tabs().some(t => t.label === name && !t.isPreview));
  console.log('PASS both file tabs retained, no duplicate chat');
  await vscode.window.tabGroups.close(tabs().filter(t=>t.input?.viewType==='chatgpt.conversationEditor'));
  await wait(1500);
  assert.deepEqual(config(),previous);
  console.log('PASS removed temporary labels and preserved existing settings');
};
