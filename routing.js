'use strict';

const {execFile} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const {promisify} = require('node:util');
const {windowsWriter} = require('./windowsWriter');
const {writerTool} = require('./platform');
const {codexHome, parseId} = require('./history');

const run = promisify(execFile);
const ownerCache = new Map();
const ownerInflight = new Map();
const OWNER_TTL_MS = 2000;

function activeThread(vscode) {
  const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
  const uri = input?.uri;
  if (input?.viewType !== 'chatgpt.conversationEditor' || uri?.scheme !== 'openai-codex' ||
      uri.authority !== 'route' || !uri.path.startsWith('/local/')) return;
  return parseId(uri.path.slice(7));
}

// The editor's own app-server is a child of this extension host.
function writerScope(output, hostPid) {
  const parent = writerParentPid(output);
  if (parent) return parent === hostPid ? 'local' : 'external';
}

function writerParentPid(output) {
  for (const record of output.split(/^p\d+\n/m)) {
    if (!/^ccodex$/m.test(record)) continue;
    const parent = /^R(\d+)$/m.exec(record);
    if (parent) return Number(parent[1]);
  }
}

// /proc/locks identifies a file by device major:minor (hex) and inode (decimal).
function linuxLockPid(locks, {dev, ino}) {
  const major = ((dev >> 8n) & 0xfffn) | ((dev >> 32n) & 0xfffff000n);
  const minor = (dev & 0xffn) | ((dev >> 12n) & 0xffffff00n);
  for (const line of locks.split('\n')) {
    const match = /^\d+:\s+(?:FLOCK|POSIX)\s+ADVISORY\s+WRITE\s+([1-9]\d*)\s+([a-f\d]+):([a-f\d]+):(\d+)\s/i.exec(line);
    if (match && BigInt('0x' + match[2]) === major && BigInt('0x' + match[3]) === minor &&
        BigInt(match[4]) === ino) return Number(match[1]);
  }
}

async function linuxWriterParent(stat) {
  const pid = linuxLockPid(await fs.promises.readFile('/proc/locks', 'utf8'), stat);
  if (!pid) return;
  const proc = '/proc/' + pid;
  // A runtime can rename its main thread. Check the executable itself.
  if (path.basename(await fs.promises.readlink(proc + '/exe')) !== 'codex') return;
  const status = await fs.promises.readFile(proc + '/status', 'utf8');
  return Number(/^PPid:\s+(\d+)$/m.exec(status)?.[1]) || undefined;
}

async function isDescendantOf(pid, targetPid) {
  let current = pid;
  for (let depth = 0; depth < 4 && current > 1; depth++) {
    if (current === targetPid) return true;
    try {
      const {stdout} = await run('/bin/ps', ['-o', 'ppid=', '-p', String(current)], {timeout: 500});
      const next = Number(stdout.trim());
      if (!Number.isInteger(next) || next <= 1 || next === current) return false;
      current = next;
    } catch { return false; }
  }
  return current === targetPid;
}

async function probeWriterOwner(id) {
  // A lock file alone can be stale. Never infer permission to enqueue from it.
  const file = path.join(codexHome(), 'thread-writer-locks', id + '.lock');
  try {
    const stat = await fs.promises.lstat(file, {bigint:true});
    if (!stat.isFile()) return;
    if (process.platform === 'win32') return await windowsWriter(file, process.pid);
    let parent;
    if (process.platform === 'linux') parent = await linuxWriterParent(stat).catch(() => undefined);
    if (!parent) {
      const tool = writerTool();
      if (!tool) return;
      const {stdout} = await run(tool, ['-nP', '-FRpc', '--', file], {timeout: 2000});
      parent = writerParentPid(stdout);
    }
    if (!parent) return;
    return await isDescendantOf(parent, process.pid) ? 'local' : 'external';
  } catch { return undefined; }
}

async function writerOwner(id, {fresh = false} = {}) {
  const home = codexHome();
  if (!id || parseId(id) !== id || !path.isAbsolute(home)) return;
  const key = home + '\0' + id;
  const now = Date.now();
  if (!fresh) {
    const cached = ownerCache.get(key);
    if (cached && now - cached.at < OWNER_TTL_MS) return cached.value;
    const inflight = ownerInflight.get(key);
    if (inflight) return inflight;
  }
  const task = probeWriterOwner(id).then(value => {
    if (ownerCache.size > 64) ownerCache.clear();
    ownerCache.set(key, {value, at: Date.now()});
    return value;
  }).finally(() => {
    if (ownerInflight.get(key) === task) ownerInflight.delete(key);
  });
  ownerInflight.set(key, task);
  return task;
}

function installRouting(vscode, context, panel, shared, native, owner = writerOwner) {
  const groups = vscode.window.tabGroups;
  const recovered = new WeakSet();
  let disposed = false;

  // Native editors can be restored by the workbench without running a Codex Tabs command.
  async function recover() {
    const id = activeThread(vscode);
    const tab = groups.activeTabGroup.activeTab;
    if (!vscode.window.state.focused || !id || recovered.has(tab) || tab.isDirty) return;
    recovered.add(tab);
    if (await owner(id) !== 'external') return;
    const row = await panel.lookup(id);
    if (!vscode.window.state.focused) {
      recovered.delete(tab);
      return;
    }
    if (!disposed && row && groups.activeTabGroup.activeTab === tab && activeThread(vscode) === id && !tab.isDirty) {
      shared.open(row, false);
    }
  }

  function checkActive() {
    recover().catch(() => {
      if (!disposed) vscode.window.showErrorMessage('Codex Tabs: Could not open the shared tab. Try Open Shared Chat from Codex History.');
    });
  }
  context.subscriptions.push(groups.onDidChangeTabs(checkActive), groups.onDidChangeTabGroups(checkActive),
    vscode.window.onDidChangeWindowState(state => { if (state.focused) checkActive(); }),
    {dispose() { disposed = true; }});
  checkActive();

  return async function openChat(id, beside = false) {
    const row = await owner(id) === 'external' ? await panel.lookup(id) : undefined;
    if (disposed || !vscode.window.state.focused) return;
    if (row) return shared.open(row, beside);
    return native('/local/' + id, beside);
  };
}

function installInputSwitch(vscode, context, history, shared) {
  const {window, commands} = vscode;
  const groups = window.tabGroups;
  const command = 'codexTabs.switchInput';
  const key = 'codexTabs.canSwitchInput';
  const status = window.createStatusBarItem(command, vscode.StatusBarAlignment.Right, 91);
  status.name = 'Codex Tabs · Switch Input';
  status.command = command;
  let visible, busy = false, disposed = false;

  function update() {
    if (disposed) return;
    const native = activeThread(vscode);
    const available = Boolean(native || shared.active());
    if (visible !== available) {
      visible = available;
      void commands.executeCommand('setContext', key, available).then(undefined, error => {
        if (disposed) return;
        if (visible === available) visible = undefined;
        if (error?.name !== 'Canceled') console.warn('Codex Tabs: Could not update the Switch Input action.');
      });
    }
    if (!available) return status.hide();
    const destination = native ? 'Shared Chat' : 'Codex';
    status.text = '$(arrow-swap) ' + destination;
    status.tooltip = 'Switch this conversation to ' + destination;
    status.show();
  }

  async function switchInput() {
    const tab = groups.activeTabGroup.activeTab;
    const id = activeThread(vscode);
    const current = () => !disposed && window.state.focused && vscode.workspace.isTrusted &&
      groups.activeTabGroup.activeTab === tab && activeThread(vscode) === id;
    if (busy || !current()) return;
    busy = true;
    try {
      if (!id) return await shared.active()?.switchToNative();
      const row = await history.lookup(id);
      if (!current()) return;
      if (row?.id !== id) {
        window.showErrorMessage('Codex Tabs: This chat is not available in local history yet.');
        return;
      }
      // Opening another editor must not replace a preview with an unsent draft.
      if (tab.isPreview) await commands.executeCommand('workbench.action.keepEditor');
      if (current()) shared.open(row);
    } catch {
      if (current()) window.showErrorMessage('Codex Tabs: Could not switch this conversation.');
    } finally {
      busy = false;
    }
  }

  context.subscriptions.push(status, commands.registerCommand(command, switchInput),
    groups.onDidChangeTabs(update), groups.onDidChangeTabGroups(update), shared.onChange(update),
    {dispose() { disposed = true; }});
  update();
}

module.exports = {installRouting, installInputSwitch, writerOwner, writerScope, linuxLockPid};
