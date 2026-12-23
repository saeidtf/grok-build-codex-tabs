'use strict';

const vscode = require('vscode');
const fs = require('node:fs');
const { listChats, codexHome, selectChats } = require('./history');

const viewId = 'codexTabs.chats';

function getTreeItem(row) {
  const item = new vscode.TreeItem(row.label);
  item.id = row.id;
  if (vscode.workspace.getConfiguration('codexTabs').get('showFolders', true)) item.description = row.folder;
  item.tooltip = [row.label, row.description, row.detail].join('\n');
  item.iconPath = new vscode.ThemeIcon(row.pinned ? 'pinned' : 'comment-discussion');
  item.contextValue = row.pinned ? 'pinnedThread' : 'codexThread';
  item.accessibilityInformation = { label: [row.pinned ? 'Pinned' : '', row.label, row.folder].filter(Boolean).join(', ') };
  item.command = { command: 'codexTabs.open', title: 'Open in New Tab', arguments: [row.id] };
  return item;
}

function createHistoryPanel(context, onRows) {
  const change = new vscode.EventEmitter();
  const state = context.workspaceState;
  const pins = new Set(state.get('pins', []));
  let onlyCurrent = state.get('onlyCurrent', false);
  let rows = [];
  let visibleRows = [];
  let usage = '';
  let pending;
  let disposed = false;
  let refreshTimer;
  let watcher;
  let failed = false;
  const provider = {
    onDidChangeTreeData: change.event,
    getParent: () => undefined,
    getChildren: element => element ? [] : visibleRows,
    getTreeItem
  };
  const view = vscode.window.createTreeView(viewId, { treeDataProvider: provider, showCollapseAll: false });
  const applyScope = () => vscode.commands.executeCommand('setContext', 'codexTabs.onlyCurrent', onlyCurrent);
  applyScope();

  function sameRows(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      const x = a[i], y = b[i];
      if (x.id !== y.id || x.label !== y.label || x.folder !== y.folder ||
          x.description !== y.description || x.pinned !== y.pinned) return false;
    }
    return true;
  }

  function render(force = false) {
    const roots = (vscode.workspace.workspaceFolders || []).map(folder => folder.uri.fsPath);
    const next = selectChats(rows, pins, onlyCurrent ? roots : null);
    view.message = failed ? 'Cannot read local Codex history. Check CODEX_HOME, then refresh.' :
      next.length ? undefined : onlyCurrent ? 'No chats here. Use the filter to show all projects.' :
        'No local chats yet. Use + to start one.';
    view.description = [onlyCurrent ? 'Project' : '', usage || String(next.length)].filter(Boolean).join(' · ');
    if (force || !sameRows(next, visibleRows)) {
      visibleRows = next;
      change.fire();
    }
  }

  async function load() {
    try {
      rows = await listChats();
      failed = false;
    } catch {
      rows = [];
      failed = true;
    }
    if (disposed) return;
    render();
    if (!failed) onRows(rows);
  }

  function refresh() {
    if (!pending) pending = load().finally(() => { pending = undefined; });
    return pending;
  }

  function schedule() {
    if (disposed) return;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      refreshTimer = undefined;
      refresh();
    }, 500);
  }

  function observe() {
    const hasTabs = vscode.window.tabGroups.all.some(group =>
      group.tabs.some(tab => tab.input?.uri?.scheme === 'openai-codex'));
    if (!view.visible && !hasTabs) {
      watcher?.close();
      watcher = undefined;
      return;
    }
    if (!watcher) {
      try {
        watcher = fs.watch(codexHome(), { persistent: false }, (_, file) => {
          if (!file || /^(?:state_5\.sqlite(?:-wal)?|session_index\.jsonl)$/.test(file)) schedule();
        });
        watcher.on('error', () => { watcher?.close(); watcher = undefined; });
      } catch {
        // Manual refresh remains available while the directory is absent.
      }
    }
    refresh();
  }

  function resolve(item) {
    const id = typeof item === 'string' ? item : item?.id;
    const row = visibleRows.find(entry => entry.id === id);
    if (!row) throw new Error('Chat no longer listed. Refresh Codex History.');
    return row;
  }

  async function pin(item, value) {
    const {id} = resolve(item);
    if (value) pins.add(id);
    else pins.delete(id);
    await state.update('pins', [...pins]);
    render();
  }

  async function scope(value) {
    onlyCurrent = value;
    await applyScope();
    await state.update('onlyCurrent', value);
    render();
  }

  context.subscriptions.push(view, change, view.onDidChangeVisibility(observe),
    vscode.workspace.onDidChangeConfiguration(event => {
      if (event.affectsConfiguration('codexTabs.showFolders')) render(true);
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(() => render()),
    vscode.window.onDidChangeWindowState(state => { if (state.focused) observe(); }),
    vscode.window.tabGroups.onDidChangeTabs(event => {
      if ([...event.opened, ...event.closed].some(tab => tab.input?.uri?.scheme === 'openai-codex')) observe();
    }),
    { dispose() {
      disposed = true;
      watcher?.close();
      clearTimeout(refreshTimer);
    } });
  observe();
  return {
    refresh, resolve, pin, scope,
    async lookup(id) {
      if (!rows.some(row => row.id === id)) await refresh();
      return rows.find(row => row.id === id);
    },
    async currentRows() {
      await refresh();
      if (failed) throw new Error('History unavailable');
      return { rows: visibleRows, onlyCurrent };
    },
    setUsage(value) { usage = value; render(); },
    async show() {
      await vscode.commands.executeCommand(viewId + '.focus');
      await refresh();
      const selected = visibleRows.find(row => row.id === view.selection[0]?.id);
      if (visibleRows.length) await view.reveal(selected || visibleRows[0], { focus: true, select: false });
    }
  };
}

module.exports = { createHistoryPanel, getTreeItem };
