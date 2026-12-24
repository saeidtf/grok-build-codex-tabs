'use strict';

const {randomBytes} = require('node:crypto');
const {parseId} = require('./history');

function sharedHtml(id) {
  if (typeof id !== 'string' || parseId(id) !== id) throw new Error('Invalid shared chat.');
  const nonce = randomBytes(18).toString('base64');
  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style nonce="${nonce}">
* { box-sizing:border-box }
body {
  --bg:#191919; --input:#141414; --line:#292929; --primary:#f4f4f4; --secondary:#b8b8b8;
  --bubble:#242424; --hover:#ffffff10; --alert:#ffc6a8;
  color-scheme:dark; margin:0; padding:0; height:100vh; display:flex; flex-direction:column;
  background:var(--bg); color:var(--primary); font:13px/1.65 var(--vscode-font-family,-apple-system,system-ui,sans-serif);
}
body.vscode-light { color-scheme:light; --bg:#fff; --input:#fff; --line:#e4e4e4; --primary:#181818;
  --secondary:#666; --bubble:#f3f3f3; --hover:#0000000a; --alert:#99420a }
body.vscode-high-contrast, body.vscode-high-contrast-light {
  --bg:var(--vscode-editor-background); --input:var(--vscode-input-background);
  --line:var(--vscode-contrastBorder); --primary:var(--vscode-foreground); --secondary:var(--primary);
  --bubble:var(--input); --alert:var(--primary)
}
button,textarea { color:inherit; font:inherit; background:none; border:none; margin:0; padding:0 }
button { cursor:pointer; display:inline-flex; align-items:center; justify-content:center;
  height:26px; min-width:26px; border-radius:7px; color:var(--secondary); font-size:12px; white-space:nowrap }
button:hover:not(:disabled), label:hover { background:var(--hover); color:var(--primary) }
button:disabled { opacity:.42; cursor:default }
svg { flex:none; width:16px; height:16px; stroke:currentColor; stroke-width:1.6; fill:none; stroke-linecap:round; stroke-linejoin:round }
:focus-visible { outline:2px solid var(--vscode-focusBorder,#67adff); outline-offset:1px }
header, .bar, .utility { display:flex; align-items:center }
header { padding:2px 10px 2px 13px; height:31px; flex:none; font-size:12px; border-bottom:1px solid var(--line) }
#title, #modelName { overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
#title { margin-right:auto }
#dot { width:7px; height:7px; border-radius:50%; background:var(--secondary); opacity:.5; flex:none; margin-right:6px }
#dot.online { background:var(--vscode-testing-iconPassed,#4ec968); opacity:1 }
#flag { color:var(--vscode-charts-blue,#72acf5); margin-right:4px; min-width:17px }
#flag svg { width:14px; height:14px; fill:currentColor; stroke-width:1.1 }
[popover] { position:fixed; margin:0; inset:32px 12px auto auto; width:max-content; max-width:calc(100vw - 24px);
  color:var(--primary); background:var(--vscode-menu-background,var(--bubble)); border:1px solid var(--line);
  padding:5px; border-radius:12px; box-shadow:0 6px 24px #0003; font-size:12px; overflow-wrap:anywhere }
[popover] button, label { display:flex; justify-content:flex-start; width:100%; align-items:center; gap:7px; padding:5px 9px;
  min-height:30px; border-radius:7px; color:inherit; cursor:pointer }
#project { padding:5px 9px; max-width:320px; color:var(--secondary); white-space:pre-wrap; user-select:text }
#predictions { margin:0; accent-color:var(--vscode-focusBorder,#67adff) }
main { overflow:auto; flex:1; padding:16px; scrollbar-width:thin; scrollbar-color:var(--hover) transparent }
#moreWrap { display:flex; justify-content:center; margin-bottom:14px }
#moreWrap[hidden] { display:none }
#more { padding:0 12px; border:1px solid var(--line); border-radius:999px; font-size:11px; color:var(--secondary) }
article { max-width:100%; margin:0 0 16px; overflow-wrap:anywhere }
article.user { width:fit-content; margin:0 0 24px auto; max-width:85%; background:var(--bubble); padding:10px 16px; border-radius:21px }
article.queued { border:1px dashed var(--secondary) }
p { white-space:pre-wrap; margin:0 0 8px; unicode-bidi:plaintext }
article p:last-child, article ul:last-child, article ol:last-child, article .codeblock:last-child { margin-bottom:0 }
article h3, article h4 { margin:12px 0 6px; font-size:13.5px; font-weight:600; unicode-bidi:plaintext }
article h4 { font-size:13px }
article ul, article ol { margin:4px 0 8px; padding-inline-start:20px; unicode-bidi:plaintext }
article li { margin:2px 0 }
code { font-family:var(--vscode-editor-font-family,ui-monospace,SFMono-Regular,Menlo,monospace); font-size:12px }
p code, li code { background:var(--bubble); border:1px solid var(--line); border-radius:5px; padding:1px 5px }
.codeblock { margin:8px 0; border:1px solid var(--line); border-radius:10px; background:var(--input); overflow:hidden }
.codehead { display:flex; align-items:center; justify-content:space-between; padding:4px 10px;
  border-bottom:1px solid var(--line); font-size:11px; color:var(--secondary) }
.copy-code { height:22px; min-width:auto; padding:0 8px; font-size:11px; border-radius:6px }
.codeblock pre { margin:0; padding:10px 12px; overflow-x:auto; line-height:1.5; direction:ltr; text-align:left }
.codeblock pre code { background:none; border:none; padding:0; white-space:pre }
small, .muted, #status, #hint, #notice { font-size:12px; color:var(--secondary) }
footer { flex:none; padding:0 8px 16px }
#notice:not(:empty), #hint:not(:empty), #status:not(:empty) { padding:3px 12px; overflow-wrap:anywhere }
#notice.warning { color:var(--vscode-editorWarning-foreground,#f0c967) }
.utility { height:40px; padding:0 28px; gap:6px; font-size:12px }
form { background:var(--input); border:1px solid var(--line); border-radius:22px; padding:10px 7px 7px }
textarea { display:block; field-sizing:content; resize:none; width:100%; min-height:48px; max-height:35vh; padding:2px 4px; line-height:22px }
textarea:focus-visible { outline:none }
form:focus-within { border-color:color-mix(in srgb,var(--line),var(--primary) 6%) }
textarea::placeholder { color:color-mix(in srgb,var(--primary) 38%,var(--input)); unicode-bidi:plaintext }
.bar { gap:3px; margin-top:3px; height:28px }
.bar button { color:var(--primary); height:28px; min-width:28px }
#file svg { width:18px; height:18px }
#access { padding:0 5px }
#access.full { color:var(--alert) }
#model { min-width:32px; padding:0 7px; margin-left:auto; gap:4px; overflow:hidden }
#effort { color:var(--secondary) }
#send { flex:none; background:var(--primary); color:var(--bg); border-radius:50%; width:28px; margin-left:5px }
#send:hover:not(:disabled) { background:var(--primary); color:var(--bg); opacity:.85 }
#send svg { stroke-width:2; width:19px; height:19px }
@media(max-width:420px) {
  #effort { display:none }
  .utility { padding:0 12px }
  .bar { gap:0 }
  #model { padding:0 3px }
  article.user { max-width:94% }
}
@media(max-height:380px) {
  footer { padding-bottom:5px }
  .utility { height:26px }
  textarea { min-height:28px; max-height:25vh }
}
</style></head>
<body>
<header>
<button id="flag" popovertarget="details" aria-label="Shared Chat details" title="Codex Tabs · Shared Chat"><svg viewBox="0 0 20 20"><path d="M4 17V3c4-3 7 3 12 0v8c-5 3-8-3-12 0"/></svg></button>
<span id="dot" aria-hidden="true" title="Connection status"></span>
<span id="title" dir="auto">Codex</span>
<button id="refresh" title="Refresh messages" aria-label="Refresh messages"><svg viewBox="0 0 20 20"><path d="M16 10a6 6 0 1 1-1.5-4M16 4v4h-4"/></svg></button>
<button popovertarget="details" title="Chat actions" aria-label="Chat actions"><svg viewBox="0 0 20 20"><path stroke-width="2.5" d="M4 10h.1M10 10h.1M16 10h.1"/></svg></button>
<button id="history" title="Recent chats" aria-label="Recent chats"><svg viewBox="0 0 20 20"><path d="M3 9a7 7 0 1 1 1 5M3 4v5h5m2-3v4l3 2"/></svg></button>
<button popovertarget="settings" title="Settings" aria-label="Settings"><svg viewBox="0 0 20 20"><path d="M8 2h4l.6 2 2 .9 2-.4 1.8 3.2L17 9.3v1.5l1.4 1.6-1.8 3.2-2-.4-2 .9L12 18H8l-.6-1.9-2-.9-2 .4-1.8-3.2L3 10.8V9.3L1.6 7.7l1.8-3.2 2 .4 2-.9Z"/><circle cx="10" cy="10" r="3"/></svg></button>
<button id="new" title="New chat" aria-label="New chat"><svg viewBox="0 0 20 20"><path d="M10 3H6a3 3 0 0 0-3 3v8a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-4M7 13l1-3 7.5-7.5a1.5 1.5 0 0 1 2 2L10 12Z"/></svg></button>
</header>
<div id="details" popover><div id="project"></div><button id="copy">Copy thread ID</button><button id="owner">Open in Codex</button></div>
<div id="settings" popover>
<label title="Ask Codex for predictions in this tab only (experimental)"><input type="checkbox" id="predictions">Codex predictions</label>
<button id="preferences">Codex Tabs settings</button>
</div>
<main aria-label="Recent messages" tabindex="0"><div id="moreWrap" hidden><button type="button" id="more">Load older messages</button></div><div id="messages"></div></main>
<footer>
<div id="status" role="status">Connecting to local Codex…</div>
<div id="notice" role="alert"></div>
<div class="utility"><svg viewBox="0 0 20 20"><path d="M2.5 13V5a1.5 1.5 0 0 1 1.5-1.5h12A1.5 1.5 0 0 1 17.5 5v8M1 13h18l-1 3H2z"/></svg>Work locally</div>
<div id="hint" role="status"></div>
<form>
<textarea aria-label="Message" aria-describedby="hint" title="Enter to send · Shift+Enter for a new line" dir="auto" maxlength="32000" rows="2" placeholder="Ask for follow-up changes"></textarea>
<div class="bar">
<button type="button" id="file" aria-label="Insert file path" title="Insert file path"><svg viewBox="0 0 20 20"><path d="M4 10h12M10 4v12"/></svg></button>
<button type="button" id="access" title="Change permissions in the Codex window running this chat">Permissions</button>
<button type="button" id="model" title="Change model in the Codex window running this chat"><span id="modelName">Model</span><span id="effort"></span></button>
<button id="send" disabled aria-label="Send" title="Send to the Codex queue (Enter)"><svg viewBox="0 0 20 20"><path d="M10 16V4m-5 5 5-5 5 5"/></svg></button>
</div>
</form>
</footer>
<script nonce="${nonce}">
const host = acquireVsCodeApi();
host.setState(${JSON.stringify({id})});
const get = s => document.querySelector(s);
const field = get('textarea'), button = get('#send'), feed = get('main'), list = get('#messages');
const toggle = get('#predictions'), hint = get('#hint'), moreWrap = get('#moreWrap'), dot = get('#dot');
for (const name of ['copy','owner','history','new','file','preferences','model','access','refresh','more']) {
  get('#' + name).onclick = () => {
    get('#details').hidePopover?.();
    get('#settings').hidePopover?.();
    host.postMessage({type:'action', name:['model','access'].includes(name) ? 'owner' : name});
  };
}
const notes = {
  waiting:'Waiting for a completed reply and an empty queue.',
  checking:'Checking with Codex…',
  unsupported:'This Codex version does not support predictions.',
  empty:'No prediction for this reply.',
  failed:'Codex could not provide a prediction.',
  paused:''
};
let online = false, busy = false, prediction, dismissed, noticeTimer;
let rendered = new Map();
function setNotice(text, warning = false, autoClear = false) {
  const el = get('#notice');
  if (typeof clearTimeout === 'function' && noticeTimer) {
    clearTimeout(noticeTimer);
    noticeTimer = undefined;
  }
  el.classList.toggle('warning', warning);
  el.textContent = text;
  if (autoClear && text && typeof setTimeout === 'function') {
    noticeTimer = setTimeout(() => {
      if (el.textContent === text) el.textContent = '';
    }, 4000);
  }
}
function preview() {
  if (toggle.checked && online && !busy && !field.value && prediction?.status === 'ready' &&
      prediction.turnId && prediction.turnId !== dismissed) return prediction.text;
}
function sync() {
  const text = preview();
  field.placeholder = text || 'Ask for follow-up changes';
  const status = toggle.disabled ? 'unsupported' : prediction?.status;
  hint.textContent = text ? 'Tab to accept · Esc to dismiss' : notes[status] || '';
  button.disabled = !online || busy || !field.value.trim();
  field.readOnly = busy;
  dot.classList.toggle('online', online);
}
toggle.addEventListener('change', () => {
  prediction = toggle.checked && online ? {status:'checking'} : undefined;
  sync();
  host.postMessage({type:'predictions', enabled:toggle.checked});
});
field.addEventListener('input', sync);
field.addEventListener('keydown', e => {
  const text = preview();
  if (text && (e.key === 'Tab' || e.key === 'Escape') && !e.isComposing && !e.repeat &&
      !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    dismissed = prediction.turnId;
    if (e.key === 'Tab') field.value = text;
    sync();
    return;
  }
  if (e.key === 'Enter' && !e.shiftKey && !e.altKey && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    if (!e.repeat && !button.disabled) get('form').requestSubmit();
  }
});
get('form').addEventListener('submit', e => {
  e.preventDefault();
  if (button.disabled) return;
  dismissed = prediction?.turnId;
  prediction = undefined;
  busy = true;
  sync();
  setNotice('Sending…', false, false);
  host.postMessage({type:'send', text:field.value});
});
function appendInline(parent, text) {
  const pattern = /(\`[^\`\\n]+\`|\\*\\*[^\\s*\\n](?:[^*\\n]*[^\\s*\\n])?\\*\\*|\\*[^\\s*\\n](?:[^*\\n]*[^\\s*\\n])?\\*)/g;
  let last = 0, match;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) parent.append(document.createTextNode(text.slice(last, match.index)));
    const token = match[0];
    if (token.startsWith('\`')) {
      const code = document.createElement('code');
      code.textContent = token.slice(1, -1);
      parent.append(code);
    } else if (token.startsWith('**')) {
      const strong = document.createElement('strong');
      strong.textContent = token.slice(2, -2);
      parent.append(strong);
    } else {
      const em = document.createElement('em');
      em.textContent = token.slice(1, -1);
      parent.append(em);
    }
    last = pattern.lastIndex;
  }
  if (last < text.length) parent.append(document.createTextNode(text.slice(last)));
}
function renderBlocks(container, text) {
  const headingPattern = /^(#{1,3})\\s+(.*)$/;
  const lines = text.replace(/\\r\\n?/g, '\\n').split('\\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const fence = /^\\s*\`\`\`(.*)/.exec(line);
    if (fence) {
      const lang = fence[1].trim().slice(0, 32);
      const codeLines = [];
      i++;
      while (i < lines.length && !/^\\s*\`\`\`/.test(lines[i])) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const block = document.createElement('div');
      block.className = 'codeblock';
      const head = document.createElement('div');
      head.className = 'codehead';
      const label = document.createElement('span');
      label.textContent = lang || 'code';
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'copy-code';
      copyBtn.textContent = 'Copy';
      const raw = codeLines.join('\\n');
      copyBtn.onclick = () => {
        navigator.clipboard?.writeText(raw).then(() => {
          copyBtn.textContent = 'Copied';
          if (typeof setTimeout === 'function') setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1500);
        }).catch(() => {});
      };
      head.append(label, copyBtn);
      const pre = document.createElement('pre');
      const code = document.createElement('code');
      code.textContent = raw;
      pre.append(code);
      block.append(head, pre);
      container.append(block);
      continue;
    }
    const heading = headingPattern.exec(line);
    if (heading) {
      i++;
      if (!heading[2]) continue;
      const h = document.createElement(heading[1].length <= 2 ? 'h3' : 'h4');
      h.dir = 'auto';
      appendInline(h, heading[2]);
      container.append(h);
      continue;
    }
    if (/^\\s*[-*]\\s+/.test(line)) {
      const ul = document.createElement('ul');
      while (i < lines.length && /^\\s*[-*]\\s+/.test(lines[i])) {
        const li = document.createElement('li');
        li.dir = 'auto';
        appendInline(li, lines[i].replace(/^\\s*[-*]\\s+/, ''));
        ul.append(li);
        i++;
      }
      container.append(ul);
      continue;
    }
    if (/^\\s*\\d+\\.\\s+/.test(line)) {
      const ol = document.createElement('ol');
      while (i < lines.length && /^\\s*\\d+\\.\\s+/.test(lines[i])) {
        const li = document.createElement('li');
        li.dir = 'auto';
        appendInline(li, lines[i].replace(/^\\s*\\d+\\.\\s+/, ''));
        ol.append(li);
        i++;
      }
      container.append(ol);
      continue;
    }
    if (!line.trim()) { i++; continue; }
    const paraLines = [lines[i++]];
    while (i < lines.length && lines[i].trim() && !/^\\s*\`\`\`/.test(lines[i]) &&
        !headingPattern.test(lines[i]) && !/^\\s*([-*]|\\d+\\.)\\s+/.test(lines[i])) {
      paraLines.push(lines[i]);
      i++;
    }
    const p = document.createElement('p');
    p.dir = 'auto';
    appendInline(p, paraLines.join('\\n'));
    container.append(p);
  }
}
function buildArticle(message) {
  const article = document.createElement('article');
  if (['You', 'Queued', 'From Codex'].includes(message.role)) article.classList.add('user');
  if (message.role === 'Queued') article.classList.add('queued');
  if (message.role === 'Status') article.classList.add('muted');
  if (['From Codex','Queued'].includes(message.role)) {
    const label = document.createElement('small');
    label.textContent = message.role;
    article.append(label);
  }
  if (message.role === 'Codex') {
    renderBlocks(article, message.text);
  } else {
    const content = document.createElement('p');
    content.dir = 'auto';
    content.textContent = message.text;
    article.append(content);
  }
  return article;
}
function render(messages, hasMore) {
  const next = new Map();
  let anchor;
  for (const [i, message] of messages.entries()) {
    const key = message.key ?? i;
    const old = rendered.get(key);
    if (old && old.role === message.role && old.text === message.text) {
      next.set(key, old);
      anchor ??= old.el;
    } else {
      next.set(key, {...message, el:buildArticle(message)});
    }
  }
  const bottom = !rendered.size || feed.scrollHeight - feed.scrollTop - feed.clientHeight < 60;
  const top = !bottom && anchor?.getBoundingClientRect().top;
  moreWrap.hidden = !hasMore;
  for (const [key, row] of rendered) {
    if (next.get(key) !== row) row.el.remove();
  }
  let before = list.firstElementChild;
  for (const {el} of next.values()) {
    if (el === before) before = before.nextElementSibling;
    else list.insertBefore(el, before);
  }
  rendered = next;
  if (bottom) feed.scrollTop = feed.scrollHeight;
  else if (anchor) feed.scrollTop += anchor.getBoundingClientRect().top - top;
}
window.addEventListener('message', ({data}) => {
  if (data.type === 'messages') {
    online = data.online;
    prediction = toggle.checked && !busy ? data.prediction : undefined;
    if (prediction?.status === 'unsupported') {
      toggle.checked = false;
      toggle.disabled = true;
    }
    get('#title').textContent = data.label || 'Codex';
    const turnCount = data.turnLimit || 20;
    get('#project').textContent = 'Shared Chat · Last ' + turnCount + ' turns\\n' + data.project + '\\n' + data.id;
    get('#flag').title = get('#project').textContent;
    get('#modelName').textContent = data.settings?.model || 'Model';
    get('#effort').textContent = data.settings?.effort || '';
    get('#access').textContent = data.settings?.access || 'Permissions';
    get('#access').classList.toggle('full', data.settings?.access === 'Full access');
    get('#status').textContent = online ? '' : 'Read only · Open this chat in Codex to send.';
    render(data.messages, data.hasMore);
  } else if (data.type === 'info') {
    setNotice(data.text, false, true);
  } else if (data.type === 'path' && !busy) {
    const path = JSON.stringify(data.text) + ' ';
    if (field.value.length + path.length <= field.maxLength) field.setRangeText(path, field.selectionStart, field.selectionEnd, 'end');
  } else if (data.type === 'pausePredictions') {
    prediction = undefined;
  } else if (data.type === 'unavailable') {
    prediction = undefined;
    online = false;
    get('#status').textContent = 'Updates paused · Check Codex and its queue support. Retrying…';
  } else if (busy && ['accepted','blocked','uncertain'].includes(data.type)) {
    busy = false;
    if (data.type === 'accepted') {
      field.value = '';
      setNotice('Message accepted by the queue.', false, true);
    } else {
      setNotice(data.type === 'blocked' ? 'Not sent. Check the active chat in Codex.' :
        'Delivery unknown. Check the chat and queue before sending again.', true, false);
    }
  }
  sync();
});
host.postMessage({type:'ready'});
</script></body></html>`;
}

module.exports = {sharedHtml};
