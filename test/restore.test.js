'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {runInNewContext} = require('node:vm');
const {installShared} = require('../shared');
const {sharedHtml} = require('../sharedView');

const id = '11111111-2222-7333-8444-555555555555';
const row = {id, label:'عنوان پروژه', cwd:'/sample'};

test('a shared tab persists just its ID before any transcript or draft is available', () => {
  assert.ok(require('../package.json').activationEvents.includes('onWebviewPanel:codexTabs.shared'));
  assert.throws(() => sharedHtml(), /Invalid shared chat/);
  assert.throws(() => sharedHtml(id + '</script>'), /Invalid shared chat/);
  const saved = [];
  const noop = () => {};
  const script = sharedHtml(id).match(/<script[^>]*>([\s\S]+?)<\/script>/)[1];
  runInNewContext(script, {
    document:{querySelector:()=>({addEventListener:noop})}, window:{addEventListener:noop},
    acquireVsCodeApi:()=>({postMessage:noop, setState:v=>saved.push(JSON.parse(JSON.stringify(v)))})
  }, {timeout:1000});
  assert.deepEqual(saved,[{id}]);
});

function setup(t, lookup = async key => key === id ? row : undefined) {
  const calls = [], posts = [], context = {subscriptions:[]};
  const panel = {
    visible:true, active:true, title:'Incorrect title', onDidChangeViewState(fn){this.changed=fn;},
    onDidDispose(fn){this.dispose=fn;return {dispose(){}};}, reveal(){calls.push('reveal');},
    webview:{onDidReceiveMessage(fn){this.receive=fn;}, postMessage(event){posts.push(event);}}
  };
  let restore;
  const vscode = {
    EventEmitter:class {fire(){} dispose(){}},
    workspace:{isTrusted:true}, extensions:{getExtension:()=>({extensionPath:'/test'})},
    window:{state:{focused:true}, createWebviewPanel(){assert.fail('restoration must reuse the editor');},
      registerWebviewPanelSerializer(type, serializer){
        assert.equal(type,'codexTabs.shared');
        restore=serializer.deserializeWebviewPanel;
        return {dispose(){}};
      }}
  };
  const shared=installShared(vscode,context,{
    lookup,activateCodex:async()=>{calls.push('activate');},
    writer:async()=>undefined,readSettings:async()=>undefined,
    client:()=>({async initialize(){},close(){},async enqueue(){assert.fail('automatic send');},
      async sharedMessages(key,limit){
        calls.push([key,limit]);
        return {turns:[{status:'completed',items:[{type:'agentMessage',text:'Saved reply'}]}],queue:[]};
      }
    })
  });
  t.after(()=>context.subscriptions.forEach(s=>s.dispose()));
  assert.equal(typeof restore,'function');
  return {vscode,panel,shared,restore,calls,posts};
}

test('reload reuses the saved panel, replaces a stale title, and reads only that conversation',async t=>{
  const {panel,shared,restore,calls,posts}=setup(t);
  await restore(panel,{id,label:'Stale title',text:'do not send'});
  assert.equal(panel.title,row.label);
  assert.deepEqual(panel.webview.options,{enableScripts:true,localResourceRoots:[]});
  assert.deepEqual(calls,['activate']);
  await panel.webview.receive({type:'ready'});
  assert.deepEqual(calls,['activate',[id,20]]);
  assert.equal(posts[0].messages[0].text,'Saved reply');
  assert.equal(posts[0].label,row.label);
  assert.equal(posts[0].id,id);
  assert.equal(posts[0].online,false);
  shared.open(row);
  assert.equal(calls.at(-1),'reveal');
});

test('hidden restored conversation reloads its messages only when shown',async t=>{
  const {panel,restore,calls,posts}=setup(t);
  panel.active=panel.visible=false;
  await restore(panel,{id});
  await panel.webview.receive({type:'ready'});
  assert.deepEqual(calls,['activate']);
  panel.active=panel.visible=true;
  panel.changed();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(posts[0].messages[0].text,'Saved reply');
});

test('closing a tab during history lookup cancels its restoration',async t=>{
  const pending=Promise.withResolvers();
  const {panel,restore,calls,shared}=setup(t,()=>pending.promise);
  const opening=restore(panel,{id});
  panel.dispose();
  pending.resolve(row);
  await opening;
  assert.deepEqual(calls,[]);
  assert.equal(panel.webview.html,undefined);
  assert.equal(shared.active(),undefined);
});

test('restoring the same thread twice keeps one tab and one client',async t=>{
  const {panel,restore,calls,shared}=setup(t);
  await restore(panel,{id});
  let closed=false;
  const duplicate={onDidDispose(){return {dispose(){}};},dispose(){closed=true;}};
  await restore(duplicate,{id});
  assert.equal(closed,true);
  assert.equal(shared.active().panel,panel);
  await panel.webview.receive({type:'ready'});
  assert.deepEqual(calls,['activate',[id,20]]);
});

test('invalid, untrusted or missing restored identities never open a different conversation',async t=>{
  for (const [state,trust,lookup] of [
    [null,true], [{id:'../file'},true], [{id},false], [{id},true,async()=>undefined],
    [{id},true,async()=>({...row,id:'22222222-2222-7333-8444-555555555555'})]
  ]) {
    const {vscode,panel,restore,calls}=setup(t,lookup);
    vscode.workspace.isTrusted=trust;
    await restore(panel,state);
    assert.deepEqual(calls,[]);
    assert.match(panel.webview.html,/Codex History/);
    assert.doesNotMatch(panel.webview.html,/<script/);
  }
});
