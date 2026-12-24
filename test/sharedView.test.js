'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {runInNewContext} = require('node:vm');
const {sharedHtml} = require('../sharedView');
const {transcript} = require('../shared');

function webview() {
  const elements = new Map();
  const noop = () => {};
  let allocations = 0, receive;
  function element(tag) {
    if (++allocations > 120) throw new Error('Unbounded DOM allocation for a short message');
    return {
      tag, value:'', children:[], classList:{add:noop,toggle:noop}, addEventListener:noop,
      append(...nodes) { for (const node of nodes) this.insertBefore(node, null); },
      insertBefore(node, before) {
        node.remove();
        this.children.splice(before ? this.children.indexOf(before) : this.children.length, 0, node);
        node.parent = this;
      },
      get firstElementChild() { return this.children[0] || null; },
      get nextElementSibling() { return this.parent.children[this.parent.children.indexOf(this) + 1] || null; },
      replaceWith(node) { this.parent.insertBefore(node, this); this.remove(); },
      remove() {
        if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1);
        this.parent = undefined;
      },
      getBoundingClientRect() { return {top:buttonHeight() + list.children.indexOf(this) * 100 - feed.scrollTop}; }
    };
  }
  function get(selector) {
    if (!elements.has(selector)) elements.set(selector, element(selector));
    return elements.get(selector);
  }
  const feed = get('main'), list = get('#messages');
  const buttonHeight = () => get('#moreWrap').hidden ? 0 : 41;
  feed.clientHeight = 120;
  feed.scrollTop = 0;
  Object.defineProperty(feed, 'scrollHeight', {get:()=>list.children.length * 100 + buttonHeight()});
  const document = {querySelector:get, createElement:element,
    createTextNode:text=>Object.assign(element('text'), {textContent:text})};
  const script = sharedHtml('11111111-2222-7333-8444-555555555555').match(/<script[^>]*>([\s\S]+?)<\/script>/)[1];
  runInNewContext(script, {document, window:{addEventListener(_, fn){receive=fn;}},
    acquireVsCodeApi:()=>({setState:noop, postMessage:noop})}, {timeout:1000});
  function show(messages, hasMore=false) {
    receive({data:{type:'messages', online:true, messages, hasMore}});
  }
  return {feed, rows:list.children, show};
}

const page = (...ids) => transcript({turns:ids.reverse().map(id=>({id, status:'completed',
  items:[{type:'agentMessage', text:'Same reply'}]})), queue:[]});

test('Markdown consumes empty headings and preserves the text and code around them', () => {
  const {rows, show} = webview();
  show([{role:'Codex', text:'متن\n## \nادامه\r\n# \n### \n### عنوان\n```js\n# \n```'}]);
  const blocks = rows[0].children;
  assert.equal(blocks.at(-2).tag, 'h4');
  assert.equal(blocks.at(-2).children[0].textContent, 'عنوان');
  assert.equal(blocks.at(-1).children[1].children[0].textContent, '# ');
  const text = blocks.flatMap(b=>b.children).map(c=>c.textContent).join('');
  assert.match(text, /متن[\s\S]*ادامه/);
});

test('loading older turns accounts for the disappearing button in the scroll position', () => {
  const {feed, rows, show} = webview();
  show(page('a','b','c'), true);
  feed.scrollTop = 0;
  const top = rows[0].getBoundingClientRect().top;
  show(page('older','a','b','c'));
  assert.equal(rows[1].getBoundingClientRect().top, top);
});

test('prepend with a simultaneous reply keeps existing nodes even for identical text', () => {
  const {feed, rows, show} = webview();
  show(page('a','b','c'), true);
  feed.scrollTop = 20;
  const selected = rows[1], top = selected.getBoundingClientRect().top;
  show(page('older','a','b','c','new'));
  assert.ok(rows[2] === selected);
  assert.equal(selected.getBoundingClientRect().top, top);
  assert.equal(rows.length, 5);
});

test('an empty feed follows new replies at the bottom and replaces queued content', () => {
  const {feed, rows, show} = webview();
  show([]);
  show([...page('a','b'), {role:'Queued', text:'Pending'}]);
  const first = rows[0], queued = rows[2];
  feed.scrollTop = feed.scrollHeight - feed.clientHeight;
  show(page('a','b','c','d'));
  assert.ok(rows[0] === first && !rows.includes(queued));
  assert.ok(feed.scrollTop >= feed.scrollHeight - feed.clientHeight);
});
