'use strict';

const {spawn} = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');
const {parseId} = require('./history');

// Shared Chat reads the queue and recent turns. Only an explicit send adds a message.
function connect(extensionPath, {log} = {}) {
  const arch = process.arch === 'arm64' ? 'macos-aarch64' : 'macos-x86_64';
  const binary = path.join(extensionPath, 'bin', arch, 'codex');
  const child = spawn(binary, ['app-server', '--stdio'], {
    cwd: os.homedir(), stdio: ['pipe', 'pipe', 'ignore']
  });
  const lines = readline.createInterface({input: child.stdout});
  let counter = 0;
  let closed = false;
  const requests = new Map();

  function close() {
    if (closed) return;
    closed = true;
    lines.close();
    for (const waiter of requests.values()) waiter.finish();
    child.stdin.end();
    if (child.exitCode == null) {
      const reap = setTimeout(() => child.kill(), 1000);
      reap.unref();
      child.once('exit', () => clearTimeout(reap));
    }
  }

  function wait(key) {
    return new Promise((resolve, reject) => {
      if (closed) return reject(new Error('Codex unavailable'));
      const timer = setTimeout(() => finish(), 15000);
      function finish(result, code) {
        clearTimeout(timer);
        requests.delete(key);
        if (result == null) reject(Object.assign(new Error('Codex request failed'), {code}));
        else resolve(result);
      }
      requests.set(key, {finish});
    });
  }

  function send(method, params, id) {
    if (!closed) child.stdin.write(JSON.stringify({method, params, id}) + '\n');
  }
  function rpc(method, params) {
    const id = ++counter;
    const result = wait(id);
    send(method, params, id);
    return result;
  }

  for (const stream of [child, child.stdin, child.stdout, lines]) stream.on('error', close);
  child.on('close', (code, signal) => {
    if (log && !closed) log(`[app-server] exited (code=${code}, signal=${signal})`);
    close();
  });
  lines.on('line', line => {
    let msg;
    try { msg = JSON.parse(line); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    if (msg.method === 'thread/prediction/updated' && msg.id == null) {
      const {threadId, sourceTurnId, result} = msg.params || {};
      if (typeof threadId === 'string' && typeof sourceTurnId === 'string') {
        requests.get(JSON.stringify([threadId, sourceTurnId]))?.finish(result);
      }
    } else if (msg.method && msg.id != null) {
      if (log) log('[app-server] rejected server request: ' + String(msg.method).slice(0, 64));
      if (!closed) {
        child.stdin.write(JSON.stringify({
          id: msg.id,
          error: {code: -32601, message: 'Method not supported by Codex Tabs'}
        }) + '\n');
      }
    } else if (!msg.method && Number.isInteger(msg.id)) {
      requests.get(msg.id)?.finish(msg.result, msg.error?.code);
    }
  });

  async function initialize() {
    await rpc('initialize', {
      clientInfo: {name: 'codex_tabs', title: 'Codex Tabs', version: require('./package.json').version},
      capabilities: {experimentalApi: true, requestAttestation: false}
    });
    send('initialized', {});
  }

  async function sharedMessages(threadId, limit = 20) {
    if (parseId(threadId) !== threadId) throw new Error('Invalid chat');
    const safeLimit = Math.min(200, Math.max(1, Math.floor(Number(limit) || 20)));
    const [queue, turns] = await Promise.all([
      rpc('thread/queue/list', {threadId}),
      rpc('thread/turns/list', {
        threadId, limit: safeLimit, sortDirection: 'desc', itemsView: 'summary', deferImages: true
      })
    ]);
    return {queue: queue.data, turns: turns.data};
  }

  async function requestPrediction(threadId, sourceTurnId) {
    if (![threadId, sourceTurnId].every(id => typeof id === 'string' && parseId(id) === id)) {
      return {status:'failed'};
    }
    const key = JSON.stringify([threadId, sourceTurnId]);
    if (requests.has(key)) return {status:'failed'};
    try {
      // The RPC only acknowledges receipt. A matching notification carries the text.
      const [result] = await Promise.all([
        wait(key), rpc('thread/prediction/request', {threadId, sourceTurnId})
      ]);
      if (result.type !== 'completed') return {status:'failed'};
      if (result.text === null) return {status:'empty'};
      const text = result.text;
      if (typeof text !== 'string' || !text.trim() || text.length > 2000 ||
          /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(text)) return {status:'failed'};
      return {status:'ready', text:text.trim()};
    } catch (error) {
      return {status:error.code === -32601 ? 'unsupported' : 'failed'};
    } finally {
      requests.get(key)?.finish();
    }
  }

  async function enqueue(threadId, text, clientUserMessageId) {
    if (parseId(threadId) !== threadId || !threadId) throw new Error('Invalid chat');
    const result = await rpc('thread/queue/add', {
      threadId, clientUserMessageId, input: [{type: 'text', text, text_elements: []}]
    });
    if (result.queuedSubmission?.clientUserMessageId !== clientUserMessageId) {
      throw new Error('Queue receipt unavailable');
    }
  }

  return {initialize, sharedMessages, requestPrediction, enqueue, close, isClosed: () => closed};
}

module.exports = {connect};
