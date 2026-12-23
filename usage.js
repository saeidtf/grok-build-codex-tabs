'use strict';

const { spawn } = require('node:child_process');
const path = require('node:path');
const readline = require('node:readline');
const os = require('node:os');

function quotaWindows(limits) {
  if (!limits || (limits.limitId && limits.limitId !== 'codex')) return [];
  return [limits.primary, limits.secondary].filter(item => item &&
    Number.isFinite(item.usedPercent) && item.usedPercent >= 0 && item.usedPercent <= 100
  ).map(item => {
    const mins = item.windowDurationMins;
    const period = !Number.isInteger(mins) || mins <= 0 ? 'Quota' :
      Math.abs(mins - 10080) <= 1 ? 'Weekly' : mins === 1440 ? 'Daily' :
      mins % 60 ? mins + 'm' : mins / 60 + 'h';
    return {
      period, left: Math.floor(100 - item.usedPercent),
      reset: Number.isSafeInteger(item.resetsAt) && item.resetsAt > 0 ? item.resetsAt * 1000 : undefined
    };
  });
}

function windows(result) {
  const rows = quotaWindows(result?.rateLimitsByLimitId?.codex);
  if (!rows.length) return quotaWindows(result?.rateLimits);
  if (!rows.some(row => row.period === 'Weekly')) {
    const weekly = quotaWindows(result?.rateLimits).find(row => row.period === 'Weekly');
    if (weekly) rows.push(weekly);
  }
  return rows;
}

function usageSnapshot(result) {
  const count = result?.rateLimitResetCredits?.availableCount;
  return {rows: windows(result), resetCredits: Number.isSafeInteger(count) && count > 0 ? count : 0};
}

function remainingTime(ms) {
  const minutes = Math.floor(ms / 60000);
  if (minutes < 60) return minutes > 0 ? minutes + 'm' : '<1m';
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? hours + 'h' : Math.floor(hours / 24) + 'd ' + hours % 24 + 'h';
}

function usageText({rows, resetCredits}, now = Date.now()) {
  const status = [], panel = [], lines = [];
  const ordered = [...rows].sort((a, b) => Number(b.period === 'Weekly') - Number(a.period === 'Weekly'));
  for (const {period, left, reset} of ordered) {
    if (reset && reset <= now) {
      status.push(period + ' —');
      panel.push(period + ' —');
      lines.push(period + ' · Reset time reached. Refresh to check usage.');
      continue;
    }
    const value = period + ' ' + left + '% left';
    const duration = reset ? remainingTime(reset - now) : '';
    const weekly = period === 'Weekly';
    const offer = weekly && resetCredits > 0;
    status.push(value + (weekly && duration ? ' $(clock) ' + duration : '') + (offer ? ' $(gift) ' + resetCredits : ''));
    panel.push(value + (weekly && duration ? ' · ' + duration : ''));
    lines.push(value + (duration ? ' · Resets in ' + duration : ''));
    if (offer) lines.push(resetCredits + ' reset credit' + (resetCredits === 1 ? '' : 's') + ' available in Codex.');
  }
  return {status:status.join(' · '), panel:panel.join(' · '), summary:lines.join('\n')};
}

// Ask the bundled client for account limits only. No shell, API key access,
// file-based message parsing or new Codex thread. Discard all other fields.
function readUsage(extensionPath, signal) {
  const platform = process.arch === 'arm64' ? 'macos-aarch64' : 'macos-x86_64';
  const binary = path.join(extensionPath, 'bin', platform, 'codex');
  return new Promise((resolve, reject) => {
    const child = spawn(binary, ['app-server'], {
      cwd: os.homedir(), stdio: ['pipe', 'pipe', 'ignore'], signal
    });
    const output = readline.createInterface({ input: child.stdout });
    const timeout = setTimeout(() => finish(), 18000);
    let done = false;
    function finish(snapshot) {
      if (done) return;
      done = true;
      clearTimeout(timeout);
      output.close();
      child.stdin.end();
      const reap = setTimeout(() => child.kill(), 1800);
      reap.unref();
      child.once('exit', () => clearTimeout(reap));
      if (snapshot?.rows.length) resolve(snapshot);
      else reject(new Error('Usage unavailable'));
    }
    child.on('error', () => finish());
    child.stdin.on('error', () => finish());
    child.stdout.on('error', () => finish());
    child.on('close', () => finish());
    const send = (method, params, id) => child.stdin.write(JSON.stringify({ method, params, id }) + '\n');
    output.on('line', line => {
      if (done) return;
      let message;
      try { message = JSON.parse(line); } catch { return; }
      if (message.method) return;
      if (message.id === 1 && message.result) {
        send('initialized', {});
        send('account/rateLimits/read', {excludeResetCreditDetails: true}, 2);
      } else if (message.id === 2 || message.error) finish(usageSnapshot(message.result));
    });
    send('initialize', {clientInfo: {name: 'codex_tabs', title: 'Codex Tabs', version: require('./package.json').version}}, 1);
  });
}

function installUsage(vscode, context, panel, read = readUsage) {
  const status = vscode.window.createStatusBarItem('codexTabs.usage', vscode.StatusBarAlignment.Right, 89);
  status.name = 'Codex usage remaining';
  status.command = 'codexTabs.usage';
  const mode = () => vscode.workspace.getConfiguration('codexTabs').get('usageMode', 'manual');
  const period = 10 * 60 * 1000;
  let controller, pending, snapshot, summary, checkedAt;
  let nextCheck = 0, retry = false;

  function render() {
    const text = usageText(snapshot);
    summary = text.summary;
    const label = '$(dashboard) ' + text.status;
    if (status.text !== label) {
      status.text = label;
      panel.setUsage(text.panel);
    }
    status.tooltip = 'Codex\n' + summary + '\nChecked ' + checkedAt + ' · Click to refresh';
  }

  function refresh() {
    if (mode() === 'hidden') return;
    if (pending) return pending;
    const codex = vscode.extensions.getExtension('openai.chatgpt');
    if (!codex) return;
    controller = new AbortController();
    const { signal } = controller;
    if (!snapshot) status.text = '$(sync~spin) Codex';
    status.tooltip = 'Checking Codex usage…';
    status.show();
    pending = read(codex.extensionPath, signal).then(result => {
      if (signal.aborted) return;
      snapshot = result;
      checkedAt = new Date().toLocaleTimeString();
      retry = false;
      const now = Date.now();
      nextCheck = Math.min(now + period, ...snapshot.rows.map(row => row.reset).filter(reset => reset > now));
      render();
    }).catch(() => {
      if (signal.aborted) return;
      snapshot = undefined;
      nextCheck = Date.now() + (retry ? period : 60000);
      retry = true;
      summary = 'Codex usage unavailable. Check your connection and Codex sign-in.';
      status.text = '$(dashboard) Codex —';
      status.tooltip = summary + ' Click to retry.';
      panel.setUsage('');
    }).finally(() => { if (!signal.aborted) pending = undefined; });
    return pending;
  }

  function automatic() {
    if (mode() === 'hidden' || pending) return;
    if (snapshot) render();
    if (mode() === 'auto' && vscode.window.state.focused && Date.now() >= nextCheck) refresh();
  }
  function configure() {
    if (mode() === 'auto') return refresh();
    controller?.abort();
    pending = snapshot = summary = undefined;
    panel.setUsage('');
    if (mode() === 'hidden') return status.hide();
    status.text = '$(dashboard) Usage';
    status.tooltip = 'Click to check remaining Codex usage';
    status.show();
  }
  const timer = setInterval(automatic, 60000);
  context.subscriptions.push(status, {dispose() { clearInterval(timer); controller?.abort(); }},
    vscode.window.onDidChangeWindowState(automatic),
    vscode.workspace.onDidChangeConfiguration(event => {
      if (event.affectsConfiguration('codexTabs.usageMode')) configure();
    }),
    vscode.commands.registerCommand('codexTabs.usage', async () => {
      if (mode() === 'hidden') {
        return vscode.commands.executeCommand('workbench.action.openSettings', 'codexTabs.usageMode');
      }
      await refresh();
      if (mode() !== 'hidden' && !controller?.signal.aborted) {
        vscode.window.showInformationMessage(summary || 'Enable the official Codex extension first.');
      }
    }));
  configure();
}

module.exports = { windows, usageSnapshot, usageText, readUsage, installUsage };
