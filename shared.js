'use strict';

const {randomUUID} = require('node:crypto');
const {parseId, threadSettings} = require('./history');
const {writerOwner} = require('./routing');
const {connect} = require('./sharedClient');
const {sharedHtml} = require('./sharedView');
const sharedType = 'codexTabs.shared';

// Codex Desktop wraps messages from another chat in a tool result. Never render raw tool output.
function incomingMessage(item) {
  if (item.namespace !== 'codex_app' || typeof item.output !== 'string' ||
      !['create_thread', 'send_message_to_thread'].includes(item.name)) return;
  const envelope = /^<codex_delegation>\s*<source_thread_id>([a-f0-9-]{36})<\/source_thread_id>\s*<input>([^<]*)<\/input>\s*<\/codex_delegation>$/i;
  const match = envelope.exec(item.output.trim());
  if (!match || !parseId(match[1])) return;
  const entities = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", '#x27': "'"};
  return match[2].replace(/&(amp|lt|gt|quot|apos|#39|#x27);/g, (_, key) => entities[key]);
}

function transcript({turns, queue}, online = false) {
  const messages = [];
  const delivered = new Set();
  function user(content, queued) {
    const text = content.filter(i => i.type === 'text').map(i => i.text).join('\n');
    messages.push({role: queued ? 'Queued' : 'You', text: text || '[Attachment]'});
  }
  for (const turn of [...turns].reverse()) {
    const start = messages.length;
    for (const item of turn.items) {
      if (item.type === 'userMessage') {
        if (item.clientId) delivered.add(item.clientId);
        user(item.content, false);
      } else if (item.type === 'functionCallOutput') {
        const text = incomingMessage(item);
        if (text) messages.push({role: 'From Codex', text});
      } else if (item.type === 'agentMessage' && item.text) {
        messages.push({role: 'Codex', text: item.text.split('<oai-mem-citation>')[0]});
      }
    }
    // A second app-server reports an unfinished turn as interrupted until the owner persists its end.
    const unfinished = turn.status === 'interrupted' && turn.completedAt == null &&
      turn.durationMs == null && !turn.error;
    if (unfinished || turn.status === 'inProgress') {
      if (turn === turns[0] && online) messages.push({role: 'Status', text: 'Waiting for reply…'});
    } else if (['failed', 'interrupted'].includes(turn.status)) {
      messages.push({role: 'Status', text: 'Turn ' + turn.status + '. Check Codex.'});
    }
    if (turn.id) {
      for (let i = start; i < messages.length; i++) messages[i].key = `${turn.id}:${i - start}`;
    }
  }
  for (const entry of queue) {
    if (!delivered.has(entry.clientUserMessageId)) user(entry.input, true);
  }
  return messages;
}

function installShared(vscode, context, {
  client = connect, writer = writerOwner, native, readSettings = threadSettings, log, lookup, activateCodex
} = {}) {
  const panels = new Map();
  const pool = new Map();
  const change = new vscode.EventEmitter();
  const unsupported = new Set();
  let disposed = false;

  function acquireClient(extensionPath) {
    let entry = pool.get(extensionPath);
    if (!entry) {
      entry = {refs: 0, api: undefined, init: undefined};
      pool.set(extensionPath, entry);
    }
    entry.refs++;
    return {
      async get() {
        if (entry.api && entry.api.isClosed?.()) {
          entry.api = undefined;
          entry.init = undefined;
        }
        if (!entry.init) {
          const instance = client(extensionPath, {log});
          entry.api = instance;
          entry.init = instance.initialize().then(() => instance, err => {
            if (entry.api === instance) {
              entry.api = undefined;
              entry.init = undefined;
            }
            instance.close();
            throw err;
          });
        }
        return entry.init;
      },
      reset(failed) {
        if (entry.api && (!failed || entry.api === failed)) {
          const old = entry.api;
          entry.api = undefined;
          entry.init = undefined;
          old.close();
        }
      },
      release() {
        entry.refs--;
        if (entry.refs <= 0) {
          pool.delete(extensionPath);
          const old = entry.api;
          entry.api = undefined;
          entry.init = undefined;
          old?.close();
        }
      }
    };
  }

  context.subscriptions.push({dispose() {
    disposed = true;
    change.dispose();
    for (const {panel} of panels.values()) panel.dispose();
    for (const entry of pool.values()) entry.api?.close();
    pool.clear();
  }});

  // VS Code supplies the existing tab. Re-read its identity and title from the
  // local index, even if a different project filter is active in the sidebar.
  async function restore(panel, state) {
    const id = state?.id;
    let closed = false;
    const listener = panel.onDidDispose(() => { closed = true; });
    try {
      if (!vscode.workspace.isTrusted || typeof id !== 'string' || !id || parseId(id) !== id) {
        throw new Error('Invalid shared chat.');
      }
      if (panels.has(id)) return panel.dispose();
      const row = await lookup(id);
      if (closed || disposed) return;
      if (row?.id !== id) throw new Error('Chat no longer listed.');
      await activateCodex();
      if (closed || disposed) return;
      if (!vscode.workspace.isTrusted) throw new Error('Untrusted workspace.');
      if (panels.has(id)) return panel.dispose();
      panel.title = row.label;
      panel.webview.options = {enableScripts:true, localResourceRoots:[]};
      attach(panel, row);
    } catch {
      if (closed || disposed) return;
      panel.title = 'Shared Chat unavailable';
      panel.webview.html = '<p>Could not restore this chat. Check local Codex and reopen it from Codex History.</p>';
    } finally {
      listener.dispose();
    }
  }

  if (lookup) {
    context.subscriptions.push(vscode.window.registerWebviewPanelSerializer(sharedType,
      {deserializeWebviewPanel:restore}));
  }

  function open(row, beside = false) {
    const {id} = row;
    if (!id || parseId(id) !== id || !vscode.workspace.isTrusted) throw new Error('Invalid shared chat.');
    if (panels.has(id)) return panels.get(id).panel.reveal();
    const panel = vscode.window.createWebviewPanel(sharedType, row.label,
      beside ? vscode.ViewColumn.Beside : vscode.ViewColumn.Active, {enableScripts: true, localResourceRoots: [], retainContextWhenHidden: true});
    attach(panel, row);
  }

  function attach(panel, row) {
    const {id} = row;
    const extensionPath = vscode.extensions.getExtension('openai.chatgpt').extensionPath;
    const handle = acquireClient(extensionPath);
    panels.set(id, {panel, switchToNative: () => action('switch')});
    const view = panel.webview;
    let api, timer, last, closed = false, reading = false, sending = false, ready = false;
    let online = false, checkedAt = 0, turnLimit = 20, busyTurn = false;
    let pendingReceipt, pendingSend, settings;
    let refreshQueued = false;
    let enabled = false, prediction, submittedTurn;
    const active = () => !closed && panel.active && panel.visible &&
      vscode.window.state.focused && vscode.workspace.isTrusted;

    function nativePrediction({turns, queue}) {
      if (!enabled) return;
      if (unsupported.has(extensionPath)) return {status:'unsupported'};
      const turn = turns[0];
      if (!online || queue.length || turn?.status !== 'completed' || !turn.id ||
          turn.id === submittedTurn || sending) {
        return {status:'waiting'};
      }
      if (!active()) return {status:'paused'};
      if (prediction?.turnId !== turn.id) {
        const request = {turnId:turn.id, status:'checking'};
        prediction = request;
        api.requestPrediction(id, turn.id).then(result => {
          if (result.status === 'unsupported') unsupported.add(extensionPath);
          if (closed || prediction !== request) return;
          Object.assign(request, result);
          // Re-read the latest turn and queue before exposing any delayed text.
          if (enabled && active()) void refresh();
        });
      }
      return prediction;
    }

    function post(data) {
      if (closed) return;
      if (panel.visible) void view.postMessage(data);
      else if (['accepted', 'blocked', 'uncertain'].includes(data.type)) pendingReceipt = data;
    }

    function isTurnActive(page) {
      if (page.queue?.length) return true;
      const latest = page.turns?.[0];
      if (!latest) return false;
      const unfinished = latest.status === 'interrupted' && latest.completedAt == null &&
        latest.durationMs == null && !latest.error;
      return unfinished || latest.status === 'inProgress';
    }

    async function refresh() {
      if (closed || !ready || !panel.visible || sending) return;
      if (reading) {
        refreshQueued = true;
        return;
      }
      clearTimeout(timer);
      refreshQueued = false;
      reading = true;
      try {
        api = await handle.get();
        if (closed) return;
        if (Date.now() - checkedAt > 6000) {
          const [owner, saved] = await Promise.all([writer(id), readSettings(id).catch(() => undefined)]);
          online = Boolean(owner);
          settings = saved;
          checkedAt = Date.now();
        }
        if (closed || !panel.visible || refreshQueued) return;
        const page = await api.sharedMessages(id, turnLimit);
        if (closed || !panel.visible || refreshQueued) return;
        if (pendingSend && (Date.now() >= pendingSend.until || page.turns.some(turn =>
          turn.items.some(item => item.type === 'userMessage' && item.clientId === pendingSend.id)))) {
          pendingSend = undefined;
        }
        busyTurn = online && (Boolean(pendingSend) || isTurnActive(page));
        const messages = transcript(page, online);
        const next = nativePrediction(page);
        const hasMore = page.turns.length >= turnLimit && turnLimit < 200;
        const snapshot = JSON.stringify({messages, online, next, settings, hasMore, turnLimit});
        if (snapshot !== last) {
          post({type:'messages', messages, online, prediction:next && {...next},
            settings, label:row.label, project:row.cwd, id, hasMore, turnLimit});
          last = snapshot;
        }
      } catch (err) {
        if (log) log('[shared] refresh failed: ' + (err?.message || 'unknown'));
        online = false;
        busyTurn = false;
        last = undefined;
        if (!api || api.isClosed?.() || err?.code == null) {
          handle.reset(api);
          api = undefined;
        }
        post({type: 'unavailable'});
      } finally {
        reading = false;
        if (!closed && panel.visible && !sending) {
          if (refreshQueued) void refresh();
          else {
            const delay = !api ? 6000 : busyTurn ? 1000 : vscode.window.state.focused ? 4000 : 8000;
            timer = setTimeout(refresh, delay);
          }
        }
      }
    }

    async function action(name) {
      if (!active()) return;
      if (name === 'history' || name === 'new') {
        return vscode.commands.executeCommand('codexTabs.' + name);
      }
      if (name === 'preferences') return vscode.commands.executeCommand('codexTabs.settings');
      if (name === 'refresh') {
        checkedAt = 0;
        last = undefined;
        return refresh();
      }
      if (name === 'more') {
        if (turnLimit < 200) {
          turnLimit = Math.min(200, turnLimit + 20);
          last = undefined;
          return refresh();
        }
        return;
      }
      if (name === 'copy') {
        await vscode.env.clipboard.writeText(id);
        return post({type:'info', text:'Thread ID copied.'});
      }
      if (name === 'file') {
        const files = await vscode.window.showOpenDialog({
          canSelectMany:false, canSelectFolders:false, canSelectFiles:true,
          openLabel:'Insert file path', title:'Add a local file path to your message'
        });
        if (files?.[0]?.scheme === 'file' && active()) post({type:'path', text:files[0].fsPath});
        return;
      }
      if (name === 'owner' || name === 'switch') {
        const owner = await writer(id, {fresh: true});
        if (!active()) return;
        if (owner === 'external') {
          if (name === 'switch') {
            return post({type:'info', text:'This chat is running in another Codex window. Use that window for the official input or keep chatting here.'});
          }
          return post({type:'info', text:'Change the model and permissions in the Codex window running this chat. Queued messages use its settings.'});
        }
        if (native) return native('/local/' + id);
      }
    }

    view.onDidReceiveMessage(async event => {
      if (closed) return;
      if (event?.type === 'action') {
        return action(event.name).catch(() => post({type:'info', text:'Could not complete the action.'}));
      }
      if (event?.type === 'ready') {
        enabled = false;
        ready = true;
        last = undefined;
        return refresh();
      }
      if (event?.type === 'predictions') {
        enabled = event.enabled === true && active();
        last = undefined;
        return refresh();
      }
      if (event?.type !== 'send' || sending) return;
      const text = event.text;
      if (typeof text !== 'string' || !text.trim() || text.length > 32000 ||
          !online || !api || !panel.active || !vscode.workspace.isTrusted) {
        return post({type: 'blocked'});
      }
      sending = true;
      submittedTurn = prediction?.turnId;
      prediction = undefined;
      try {
        // Only this panel's fixed thread can receive text. Never retry a write on timeout.
        if (!await writer(id, {fresh: true}) || closed || !panel.active || !api || !vscode.workspace.isTrusted) {
          checkedAt = 0;
          return post({type: 'blocked'});
        }
        const messageId = randomUUID();
        await api.enqueue(id, text, messageId);
        pendingSend = {id: messageId, until: Date.now() + 6000};
        post({type: 'accepted'});
      } catch (err) {
        if (log) log('[shared] enqueue failed: ' + (err?.message || 'unknown'));
        post({type: 'uncertain'});
      } finally {
        sending = false;
        void refresh();
      }
    });
    const focus = vscode.window.onDidChangeWindowState?.(() => {
      if (panel.visible && vscode.window.state.focused) {
        void refresh();
      } else if (enabled && panel.active) {
        last = undefined;
        post({type:'pausePredictions'});
      }
    });
    panel.onDidChangeViewState(() => {
      change.fire();
      if (enabled && !panel.active) post({type:'pausePredictions'});
      if (panel.visible) {
        if (pendingReceipt) {
          post(pendingReceipt);
          pendingReceipt = undefined;
        }
        last = undefined;
        checkedAt = 0;
        void refresh();
      } else clearTimeout(timer);
    });
    panel.onDidDispose(() => {
      closed = true;
      focus?.dispose();
      clearTimeout(timer);
      api = undefined;
      handle.release();
      panels.delete(id);
      change.fire();
    });
    view.html = sharedHtml(id);
    change.fire();
  }

  function active() {
    for (const entry of panels.values()) {
      if (entry.panel.active && entry.panel.visible) return entry;
    }
  }

  return {open, active, onChange:change.event};
}

module.exports = {installShared, transcript};
