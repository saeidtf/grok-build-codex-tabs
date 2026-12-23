'use strict';

const { createHash } = require('node:crypto');
const pathUtil = require('node:path');
const { existsSync, realpathSync } = require('node:fs');
const { projectPath } = require('./platform');
const { parseId, codexHome } = require('./history');

const newPath = '/extension/panel/new';
const isDraft = path => path === newPath || path?.startsWith(newPath + '#codex-tabs-');
const hash = text => createHash('sha256').update(text).digest('hex');

function tabLabel(title) {
  // Grok Build ignores templates without at least one ASCII letter or digit.
  const text = title.replaceAll('${', '＄{');
  return /[a-zA-Z0-9]/.test(text) ? text : text + ' · Codex';
}

function mergeLabels(current, owned, wanted) {
  const patterns = { ...current };
  const owners = {};
  for (const [key, digest] of Object.entries(owned)) {
    if (typeof patterns[key] === 'string' && hash(patterns[key]) === digest) delete patterns[key];
  }
  for (const [key, label] of wanted) {
    if (Object.hasOwn(patterns, key)) continue;
    patterns[key] = label;
    owners[key] = hash(label);
  }
  return { patterns, owners };
}

function canonical(path) {
  try { path = realpathSync(path); } catch { /* A workspace may have moved. */ }
  return projectPath(path);
}

function newlyCreated(rows, since, roots) {
  const matches = rows.filter(row => row.originator === 'codex_vscode' &&
    row.created >= since && roots.some(root => pathUtil.relative(root, canonical(row.cwd)) === ''));
  return matches.length === 1 ? matches[0].id : undefined;
}

function trackLabels(vscode, context) {
  const stateKey = 'tabLabelOwnership';
  const state = context.workspaceState.get(stateKey, {});
  let owned = state.owned || {};
  let hadPatterns = state.hadPatterns;
  let queue = Promise.resolve();
  let chats = [];
  const drafts = new Map();
  let warned = false;
  let closing = false;
  let syncTimer;
  const initialDraft = vscode.window.tabGroups.all.some(group => group.tabs.some(tab =>
    tab.input?.uri?.scheme === 'openai-codex' && tab.input.uri.path === newPath));
  if (initialDraft) drafts.set(newPath, { restored: true, started: Date.now() });

  async function apply(wanted) {
    if (!wanted.size && !Object.keys(owned).length) return;
    const config = vscode.workspace.getConfiguration('workbench.editor.customLabels');
    const before = config.inspect('patterns').globalValue;
    if (hadPatterns == null) hadPatterns = before !== undefined;
    const { patterns, owners } = mergeLabels(before, owned, wanted);
    if (JSON.stringify(patterns) !== JSON.stringify(before || {})) {
      const after = Object.keys(patterns).length || hadPatterns ? patterns : undefined;
      await config.update('patterns', after, vscode.ConfigurationTarget.Global);
    }
    if (JSON.stringify(owners) !== JSON.stringify(owned)) {
      owned = owners;
      const keep = Object.keys(owned).length > 0;
      await context.workspaceState.update(stateKey, keep ? { owned, hadPatterns } : undefined);
      if (!keep) hadPatterns = undefined;
    }
  }

  function sync(clear = false) {
    const wanted = new Map();
    const groups = vscode.window.tabGroups;
    const active = groups.activeTabGroup.activeTab;
    const open = groups.all.flatMap(group => group.tabs).filter(tab =>
      tab.input?.viewType === 'chatgpt.conversationEditor' &&
      tab.input.uri?.scheme === 'openai-codex' && tab.input.uri.authority === 'route');
    const paths = new Set(open.map(tab => tab.input.uri.path));
    for (const key of drafts.keys()) if (!paths.has(key)) drafts.delete(key);
    for (const tab of open) {
      const path = tab.input.uri.path;
      const draft = drafts.get(path);
      if (draft && !draft.id && tab === active) {
        const roots = (vscode.workspace.workspaceFolders || []).map(folder => canonical(folder.uri.fsPath));
        // A pre-existing native draft may be the only live IDE thread here.
        // Match metadata only. Never read or modify the lock contents.
        const match = draft.restored ? newlyCreated(chats.filter(row =>
          existsSync(pathUtil.join(codexHome(), 'thread-writer-locks', row.id + '.lock'))), 0, roots)
          : newlyCreated(chats, draft.started, roots);
        if (match && !paths.has('/local/' + match) &&
            ![...drafts.values()].some(other => other.id === match)) draft.id = match;
      }
      const id = draft?.id || (path.startsWith('/local/') && parseId(path.slice(7)));
      const row = id && chats.find(chat => chat.id === id);
      if (row?.codexName) wanted.set(path, tabLabel(row.codexName));
      else if (draft || row) wanted.set(path, 'Codex');
    }
    if (clear || closing || !vscode.workspace.getConfiguration('codexTabs').get('tabTitles', false)) wanted.clear();
    queue = queue.then(() => apply(wanted)).catch(() => {
      if (warned) return;
      warned = true;
      vscode.window.showWarningMessage('Codex Tabs could not update custom tab labels. Check user settings.');
    });
  }

  function scheduleSync() {
    if (closing) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncTimer = undefined;
      sync();
    }, 300);
  }

  context.subscriptions.push(vscode.window.tabGroups.onDidChangeTabs(event => {
    for (const tab of event.opened) {
      const uri = tab.input?.uri;
      if (uri?.scheme === 'openai-codex' && isDraft(uri.path)) {
        drafts.set(uri.path, { started: Date.now() });
      }
    }
    if ([...event.opened, ...event.closed].some(tab => tab.input?.uri?.scheme === 'openai-codex')) scheduleSync();
  }));
  context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(event => {
    if (event.affectsConfiguration('codexTabs.tabTitles')) scheduleSync();
  }));
  context.subscriptions.push({ dispose() { clearTimeout(syncTimer); } });
  return {
    onRows(rows) { chats = rows; scheduleSync(); },
    cleanup() { closing = true; clearTimeout(syncTimer); sync(true); return queue; }
  };
}

module.exports = { trackLabels, tabLabel, newlyCreated, mergeLabels };
