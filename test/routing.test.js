'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {writerScope, installRouting} = require('../routing');

const id = '11111111-2222-7333-8444-555555555555';
const row = {id, label:'Test'};
const tab = () => ({input:{viewType:'chatgpt.conversationEditor',
  uri:{scheme:'openai-codex',authority:'route',path:'/local/'+id}}});

test('match the writer parent to the current editor host and ignore unrelated readers', () => {
  assert.equal(writerScope('p123\nR77\nccodex\nf4\n',77),'local');
  assert.equal(writerScope('p123\nR88\nccodex\nf4\n',77),'external');
  assert.equal(writerScope('p123\nR88\ncother\nf4\np456\nR77\nccodex\n',77),'local');
  for (const raw of ['', 'p123\nccodex\n', 'p123\nR88\ncother\n']) {
    assert.equal(writerScope(raw,77),undefined);
  }
});

function setup(t, owner, initial) {
  const calls = [];
  const group = {activeTab:initial};
  const groups = {activeTabGroup:group,
    onDidChangeTabs(fn){this.changed=fn;return {dispose(){}};},
    onDidChangeTabGroups(){return {dispose(){}};}};
  const window={state:{focused:true},tabGroups:groups,showErrorMessage:s=>calls.push(s),
    onDidChangeWindowState(fn){this.changed=fn;return {dispose(){}};}};
  const vscode={window};
  const context={subscriptions:[]};
  const panel={lookup:async key=>key===id ? row : undefined};
  const shared={open:(r,side)=>calls.push(['shared',r.id,side])};
  const native=(path,side)=>calls.push(['native',path,side]);
  const open=installRouting(vscode,context,panel,shared,native,owner);
  t.after(()=>context.subscriptions.forEach(s=>s.dispose()));
  return {calls,group,groups,open,window};
}

test('normal click, open by ID and open beside use a shared editor for a foreign writer',async t=>{
  const {calls,open}=setup(t,async()=>'external');
  await open(id);
  await open(id,true);
  assert.deepEqual(calls,[['shared',id,false],['shared',id,true]]);
});

test('a session owned here or without a live writer retains its native editor',async t=>{
  for (const owner of ['local',undefined]) {
    const {calls,open}=setup(t,async()=>owner);
    await open(id);
    assert.deepEqual(calls,[['native','/local/'+id,false]]);
  }
});

test('recover a restored blocked tab once without reopening it on shared tab close',async t=>{
  const {calls,groups}=setup(t,async()=>'external',tab());
  await new Promise(resolve=>setImmediate(resolve));
  groups.changed({closed:[],opened:[]});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,[['shared',id,false]]);
});

test('a late writer check cannot take focus away from a different tab',async t=>{
  const pending=Promise.withResolvers();
  const {calls,group}=setup(t,()=>pending.promise,tab());
  group.activeTab={input:{}};
  pending.resolve('external');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,[]);
});

test('restored chat waits until the window regains focus if the writer check finishes late',async t=>{
  const pending=Promise.withResolvers();
  const {calls,window}=setup(t,()=>pending.promise,tab());
  window.state.focused=false;
  pending.resolve('external');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,[]);
  window.state.focused=true;
  window.changed(window.state);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,[['shared',id,false]]);
});

test('a delayed open never activates a background editor',async t=>{
  for (const owner of ['local','external']) {
    const pending=Promise.withResolvers();
    const {calls,open,window}=setup(t,()=>pending.promise);
    const opening=open(id);
    window.state.focused=false;
    pending.resolve(owner);
    await opening;
    assert.deepEqual(calls,[]);
  }
});

function switchSetup(t) {
  const {installInputSwitch} = require('../routing');
  const status = {show(){this.visible=true;},hide(){this.visible=false;},dispose(){}};
  const calls = [];
  const group = {activeTab:tab()};
  const groups = {activeTabGroup:group,
    onDidChangeTabs(fn){this.changed=fn;return {dispose(){}};},
    onDidChangeTabGroups(){return {dispose(){}};}};
  const window = {state:{focused:true},tabGroups:groups,createStatusBarItem:()=>status,
    showErrorMessage:message=>calls.push(message)};
  const commands = {
    executeCommand:async(...args)=>calls.push(args),
    registerCommand(name,fn){assert.equal(name,'codexTabs.switchInput');this.run=fn;return {dispose(){}};}
  };
  const shared = {open:r=>calls.push(['shared',r.id]),active:()=>shared.current,
    onChange(fn){this.changed=fn;return {dispose(){}};}};
  const panel = {lookup:async key=>key===id ? row : undefined};
  const context = {subscriptions:[]};
  installInputSwitch({window,commands,workspace:{isTrusted:true},StatusBarAlignment:{Right:1}},context,panel,shared);
  t.after(()=>context.subscriptions.forEach(s=>s.dispose()));
  return {group,groups,panel,shared,window,status,calls,run:commands.run};
}

test('switch targets the same saved chat in both directions and hides for files and new chats', async t=>{
  const {group,groups,shared,status,calls,run}=switchSetup(t);
  assert.equal(status.visible,true);
  assert.equal(status.command,'codexTabs.switchInput');
  assert.match(status.text,/Shared Chat/);
  assert.deepEqual(calls.shift(),['setContext','codexTabs.canSwitchInput',true]);
  group.activeTab.isPreview=true;
  await run();
  assert.deepEqual(calls,[['workbench.action.keepEditor'],['shared',id]]);
  group.activeTab={input:{viewType:'webviewPanel.codexTabs.shared'}};
  shared.current={switchToNative:()=>calls.push('back')};
  shared.changed();
  assert.match(status.text,/Codex/);
  await run();
  assert.equal(calls.at(-1),'back');
  shared.current=undefined;
  for (const path of ['/new','/local/bad','/local/'+id+'/other']) {
    group.activeTab=tab();
    group.activeTab.input.uri.path=path;
    groups.changed();
    assert.equal(status.visible,false);
    await run();
  }
  assert.deepEqual(calls.at(-1),['setContext','codexTabs.canSwitchInput',false]);
  const {menus,commands}=require('../package.json').contributes;
  assert.ok(commands.some(c=>c.command===status.command && c.icon==='$(arrow-swap)'));
  assert.ok(menus['editor/title'].some(c=>c.command===status.command &&
    c.when.includes('codexTabs.canSwitchInput') && c.group.startsWith('navigation')));
});

test('a late switch cannot take focus from another app or tab, or open a different conversation', async t=>{
  for (const change of ['focus','tab','mismatch','duplicate']) {
    const {calls,run,group,panel,window}=switchSetup(t);
    const pending=Promise.withResolvers();
    panel.lookup=()=>pending.promise;
    const opening=run();
    if (change==='focus') window.state.focused=false;
    if (change==='tab') group.activeTab=tab();
    if (change==='duplicate') await run();
    pending.resolve(change==='mismatch'?{id:'another'}:row);
    await opening;
    assert.equal(calls.filter(c=>c[0]==='shared').length,change==='duplicate'?1:0);
    if (change==='mismatch') assert.match(calls.at(-1),/history/i);
  }
});
