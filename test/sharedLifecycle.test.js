'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {installShared} = require('../shared');
const {installInputSwitch} = require('../routing');

const id = '11111111-2222-7333-8444-555555555555';
const tick = () => new Promise(resolve=>setImmediate(resolve));
const page = (status='completed', key='first') => ({turns:[{id:key,status,items:[]}],queue:[]});

async function open(t) {
  t.mock.timers.enable({apis:['Date','setTimeout'], now:100000});
  const context = {subscriptions:[]};
  const state = {focused:true, reads:[], posts:[], writes:[], page:page()};
  const panel = {
    visible:true, active:true,
    onDidChangeViewState(fn){this.changed=fn;}, onDidDispose(fn){this.dispose=fn;},
    webview:{onDidReceiveMessage(fn){state.receive=fn;}, postMessage(event){state.posts.push(event);}}
  };
  const vscode = {
    EventEmitter:class {fire(){} dispose(){}},
    workspace:{isTrusted:true}, extensions:{getExtension:()=>({extensionPath:'/test'})},
    ViewColumn:{Active:1}, window:{state, createWebviewPanel:()=>panel}
  };
  const shared = installShared(vscode,context,{
    writer:async()=>'external', readSettings:async()=>undefined,
    client:()=>({async initialize(){}, close(){},
      async sharedMessages(_,limit){state.reads.push(limit);return state.page;},
      async enqueue(...args){state.writes.push(args);}
    })
  });
  t.after(()=>context.subscriptions.forEach(s=>s.dispose()));
  shared.open({id});
  await state.receive({type:'ready'});
  const advance = async ms=>{t.mock.timers.tick(ms);await tick();};
  return {state, panel, advance};
}

test('visible active turns poll quickly without focus, hidden and closed panels stop', async t=>{
  const {state,panel,advance} = await open(t);
  state.focused = false;
  state.page = page('inProgress');
  await advance(4000);
  await advance(1000);
  assert.equal(state.reads.length, 3);
  panel.visible = false;
  panel.changed();
  await advance(15000);
  assert.equal(state.reads.length, 3);
  panel.visible = true;
  panel.changed();
  await tick();
  assert.equal(state.reads.length, 4);
  panel.dispose();
  await advance(15000);
  assert.equal(state.reads.length, 4);
});

test('accepted send bridges a stale first read without retrying and returns to idle polling', async t=>{
  const {state,advance} = await open(t);
  await state.receive({type:'send',text:'hello'});
  state.focused = false;
  await tick();
  assert.equal(state.reads.length, 2);
  state.page = page('completed','second');
  state.page.turns[0].items.push({type:'userMessage',clientId:state.writes[0][2],content:[]});
  await advance(1000);
  assert.equal(state.reads.length, 3);
  await advance(7999);
  assert.equal(state.reads.length, 3);
  await advance(1);
  assert.equal(state.reads.length, 4);
  assert.equal(state.writes.length, 1);
});

test('fast polling expires when an accepted message never appears', async t=>{
  const {state,advance} = await open(t);
  await state.receive({type:'send',text:'hello'});
  await tick();
  for(let i=0;i<12;i++) await advance(1000);
  const before = state.reads.length;
  assert.ok(before >= 6);
  await advance(1000);
  assert.equal(state.reads.length, before);
  assert.equal(state.writes.length, 1);
});

test('load older during an in-flight poll requests the larger page before reporting its limit', async t=>{
  const {state,advance} = await open(t);
  const waiting = Promise.withResolvers();
  state.page = waiting.promise;
  await advance(4000);
  await state.receive({type:'action',name:'more'});
  state.page = page('completed','new');
  state.page.turns[0].items.push({type:'agentMessage',text:'new'});
  waiting.resolve(page());
  await tick();
  assert.deepEqual(state.reads, [20,20,40]);
  assert.deepEqual(state.posts.filter(p=>p.turnLimit===40).map(p=>p.messages[0]?.text), ['new']);
});

test('input switch issues no shutdown command and handles cancellation of an outstanding update', async ()=>{
  const pending = Promise.withResolvers();
  const calls = [];
  const context = {subscriptions:[]};
  const subscription = () => ({dispose(){}});
  const tabGroups = {activeTabGroup:{}, onDidChangeTabs:subscription, onDidChangeTabGroups:subscription};
  const window = {tabGroups,createStatusBarItem:()=>({hide(){},show(){},dispose(){}})};
  const commands = {registerCommand:subscription,executeCommand(...args){calls.push(args);return pending.promise;}};
  installInputSwitch({window,commands,StatusBarAlignment:{Right:1}},context,{},
    {active:()=>true,onChange:subscription});
  context.subscriptions.forEach(s=>s.dispose());
  pending.reject(Object.assign(new Error('Canceled'),{name:'Canceled'}));
  await tick();
  assert.deepEqual(calls, [['setContext','codexTabs.canSwitchInput',true]]);
});
