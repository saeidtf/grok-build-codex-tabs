'use strict';

const vscode = require('vscode');
const { parseId } = require('./history');
const { installRouting, installInputSwitch } = require('./routing');
const { installShared } = require('./shared');
const { installUsage } = require('./usage');
const { trackLabels } = require('./labels');
const { createHistoryPanel } = require('./panel');

const { randomUUID } = require('node:crypto');
const editor = 'chatgpt.conversationEditor';
let cleanup;

function newChat() {
  if (!vscode.workspace.getConfiguration('codexTabs').get('tabTitles', false)) {
    return vscode.commands.executeCommand('chatgpt.newCodexPanel');
  }
  // Codex uses the URI path as a router location. The fragment distinguishes
  // drafts in the editor while keeping the Codex route /extension/panel/new.
  const path = '/extension/panel/new#codex-tabs-' + randomUUID();
  return openRoute(path);
}

async function activateCodex() {
  if (vscode.env.remoteName) throw new Error('Open a local Grok Build window to use local Codex chats.');
  const codex = vscode.extensions.getExtension('openai.chatgpt');
  if (!codex) throw new Error('Enable the official Codex extension (openai.chatgpt) in this window.');
  if (!codex.packageJSON.contributes?.customEditors?.some(item => item.viewType === editor)) {
    throw new Error('This Codex version does not declare its conversation editor.');
  }
  if (!codex.isActive) await codex.activate();
}

async function openRoute(path, beside = false) {
  const uri = vscode.Uri.from({ scheme: 'openai-codex', authority: 'route', path });
  const groups = vscode.window.tabGroups;
  const existing = groups.all.find(group => group.tabs.some(tab =>
    tab.input instanceof vscode.TabInputCustom && tab.input.viewType === editor &&
    tab.input.uri.toString() === uri.toString()));
  await vscode.commands.executeCommand('vscode.openWith', uri, editor, {
    viewColumn: existing?.viewColumn ?? (beside ? vscode.ViewColumn.Beside : vscode.ViewColumn.Active),
    preview: false, preserveFocus: false
  });
}

async function byId(openChat) {
  const input = await vscode.window.showInputBox({
    title: 'Codex Tabs · Open local chat',
    prompt: 'Paste a Codex thread ID or openai-codex://route/local/… URI',
    validateInput: value => parseId(value) ? undefined : 'Enter a valid local Codex thread ID.'
  });
  const id = input && parseId(input);
  if (id) await openChat(id);
}

async function history(panel, openChat) {
  let chats, onlyCurrent;
  try {
    ({ rows: chats, onlyCurrent } = await panel.currentRows());
  } catch {
    const action = 'Open by ID';
    if (await vscode.window.showErrorMessage(
      'Codex Tabs could not read the local state_5.sqlite index. Check CODEX_HOME and the Codex version.', action
    ) === action) await byId(openChat);
    return;
  }
  const item = await vscode.window.showQuickPick([
    { label: '$(new-file) New chat in editor', action: 'new' },
    { label: '$(go-to-file) Open by thread ID…', action: 'id' },
    { label: onlyCurrent ? 'Local chats · this project' : 'Local chats · all projects', kind: vscode.QuickPickItemKind.Separator },
    ...chats
  ], {
    title: 'Codex Tabs · Open in editor',
    placeHolder: chats.length ? 'Search title, folder or ID' : 'No local chats found',
    matchOnDetail: true, matchOnDescription: true
  });
  if (!item) return;
  if (item.action === 'new') return newChat();
  if (item.action === 'id') return byId(openChat);
  return openChat(item.id);
}

function activate(context) {
  if (vscode.env.remoteName) return;
  const output = vscode.window.createOutputChannel('Codex Tabs');
  const log = line => output.appendLine(`[${new Date().toISOString()}] ${line}`);
  context.subscriptions.push(output);
  const labels = trackLabels(vscode, context);
  cleanup = labels.cleanup;
  const panel = createHistoryPanel(context, labels.onRows);
  installUsage(vscode, context, panel);
  const shared = installShared(vscode, context, {native:openRoute, log, lookup:panel.lookup, activateCodex});
  installInputSwitch(vscode, context, panel, shared);
  const openChat = installRouting(vscode, context, panel, shared, openRoute);

  const status = vscode.window.createStatusBarItem('codexTabs.history', vscode.StatusBarAlignment.Right, 90);
  status.name = 'Codex Tabs';
  status.text = '$(history) Codex Tabs';
  status.tooltip = 'Show Codex History in Explorer';
  status.command = 'codexTabs.show';
  context.subscriptions.push(status);
  function updateButton() {
    if (vscode.workspace.getConfiguration('codexTabs').get('showHistoryButton', true)) status.show();
    else status.hide();
  }
  updateButton();
  context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(event => {
    if (event.affectsConfiguration('codexTabs.showHistoryButton')) updateButton();
  }));

  const actions = {
    show: panel.show, refresh: panel.refresh,
    pin: item => panel.pin(item, true), unpin: item => panel.pin(item, false),
    current: () => panel.scope(true), all: () => panel.scope(false),
    settings: () => vscode.commands.executeCommand('workbench.action.openSettings', '@ext:' + context.extension.id),
    copyId: async item => {
      await vscode.env.clipboard.writeText(panel.resolve(item).id);
      vscode.window.setStatusBarMessage('Thread ID copied', 2000);
    }
  };
  const chats = {
    history: () => history(panel, openChat), search: () => history(panel, openChat),
    byId: () => byId(openChat),
    shared: async item => {
      if (item?.scheme !== 'openai-codex') return shared.open(panel.resolve(item));
      const id = item.authority === 'route' && item.path.startsWith('/local/') && parseId(item.path.slice(7));
      const row = id && await panel.lookup(id);
      if (!row) throw new Error('Choose a saved chat in Codex History.');
      if (vscode.window.state.focused) return shared.open(row);
    },
    open: item => openChat(panel.resolve(item).id),
    beside: item => openChat(panel.resolve(item).id, true),
    new: newChat
  };
  for (const [command, run] of Object.entries({ ...actions, ...chats })) {
    context.subscriptions.push(vscode.commands.registerCommand('codexTabs.' + command, async item => {
      try {
        if (Object.hasOwn(chats, command)) {
          await activateCodex();
          if (!vscode.window.state.focused) return;
        }
        await run(item);
      } catch (error) {
        vscode.window.showErrorMessage('Codex Tabs: ' + error.message);
      }
    }));
  }
}

module.exports = { activate, deactivate: () => cleanup?.() };
