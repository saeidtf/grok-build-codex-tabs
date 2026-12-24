'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {installShared, transcript} = require('../shared');

const id = '11111111-2222-7333-8444-555555555555';
const input = text => [{type:'text', text}];

test('shared view shows chronological text and deduplicates messages crossing the queue boundary', () => {
  const turns = [
    {items:[{type:'userMessage', content:input('تست'), clientId:'a'},
      {type:'commandExecution', text:'log'}, {type:'agentMessage', text:'OK<oai-mem-citation>hidden'}]},
    {items:[{type:'userMessage', content:input('first')}]}
  ];
  const queue = [{input:input('تست'),clientUserMessageId:'a'},{input:input('pending'),clientUserMessageId:'b'}];
  assert.deepEqual(transcript({turns,queue}), [
    {role:'You',text:'first'}, {role:'You',text:'تست'}, {role:'Codex',text:'OK'},
    {role:'Queued',text:'pending'}
  ]);
});

async function setup(t) {
  const context = {subscriptions:[]};
  const state = {online:true, posts:[], calls:[], predictions:[], created:0};
  const panel = {
    visible:true, active:true, onDidChangeViewState(fn){this.changed=fn;}, onDidDispose(fn){this.dispose=fn;},
    reveal(){state.revealed=true;},
    webview:{onDidReceiveMessage(fn){state.receive=fn;}, postMessage(event){state.posts.push(event);}}
  };
  const vscode = {
    EventEmitter:class {fire(){} dispose(){}},
    workspace:{isTrusted:true}, extensions:{getExtension:()=>({extensionPath:'/test'})},
    ViewColumn:{Active:1},
    window:{state:{focused:true}, createWebviewPanel(){state.created++;return panel;}}
  };
  const shared = installShared(vscode,context,{client:()=>({
    async initialize(){}, close(){state.closed=true;},
    async sharedMessages(thread){assert.equal(thread,id);return state.page || {queue:[],turns:[]};},
    async requestPrediction(...args) {
      state.predictions.push(args);
      return state.result;
    },
    async enqueue(...args){state.calls.push(args);await state.delay;if(state.fail)throw new Error('private');}
  }), writer:async()=>state.online && (state.owner || 'external'),
    native:path=>{state.opened=path;}, readSettings:async()=>state.settings});
  t.after(()=>context.subscriptions.forEach(s=>s.dispose()));
  shared.open({id});
  await state.receive({type:'ready'});
  return {state, shared, panel};
}

test('reuses the panel and binds a single explicit send to its original ID', async t => {
  const {state,shared,panel}=await setup(t);
  shared.open({id});
  assert.equal(state.created,1);
  assert.ok(state.revealed);
  assert.equal(panel.active,true);
  await state.receive({type:'send',text:' '});
  assert.equal(state.calls.length,0);
  const event={type:'send',id:'untrusted',text:'سلام'};
  await Promise.all([state.receive(event),state.receive(event)]);
  assert.equal(state.calls.length,1);
  assert.deepEqual(state.calls[0].slice(0,2),[id,'سلام']);
  assert.match(state.calls[0][2],/^[a-f0-9-]{36}$/);
  assert.ok(state.posts.some(e=>e.type==='accepted'));
  panel.dispose();
  assert.ok(state.closed);
  shared.open({id});
  assert.equal(state.created,2);
});

test('loss of writer and inactive tabs block writes even after a successful read', async t => {
  const {state,panel}=await setup(t);
  panel.active=false;
  await state.receive({type:'send',text:'blocked'});
  panel.active=true;
  state.online=false;
  await state.receive({type:'send',text:'blocked'});
  assert.equal(state.calls.length,0);
  assert.equal(state.posts.filter(e=>e.type==='blocked').length,2);
});

test('unknown delivery never triggers an automatic resend or leaks the RPC error', async t => {
  const {state}=await setup(t);
  state.fail=true;
  await state.receive({type:'send',text:'message'});
  await state.receive({type:'ready'});
  assert.equal(state.calls.length,1);
  assert.ok(state.posts.some(e=>e.type==='uncertain'));
  assert.doesNotMatch(JSON.stringify(state.posts),/private/);
});

test('switching away during delivery preserves the receipt until the tab becomes visible', async t => {
  const {state,panel}=await setup(t);
  const deferred=Promise.withResolvers();
  state.delay=deferred.promise;
  const sending=state.receive({type:'send',text:'hello'});
  await new Promise(resolve=>setImmediate(resolve));
  panel.visible=false;
  panel.changed();
  deferred.resolve();
  await sending;
  assert.equal(state.posts.some(e=>e.type==='accepted'),false);
  panel.visible=true;
  panel.changed();
  panel.changed();
  assert.equal(state.posts.filter(e=>e.type==='accepted').length,1);
});

test('a live turn read by a second app is pending until Codex records a terminal outcome', () => {
  const turn = {status:'interrupted', completedAt:null, durationMs:null, error:null,
    items:[{type:'userMessage',content:input('hello')}]};
  const rows = changes => transcript({turns:[{...turn,...changes}],queue:[]}, true);
  assert.deepEqual(rows({}).at(-1), {role:'Status', text:'Waiting for reply…'});
  assert.deepEqual(rows({status:'inProgress'}),rows({}));
  assert.deepEqual(rows({status:'completed',completedAt:1}),[{role:'You',text:'hello'}]);
  for (const change of [{completedAt:1}, {durationMs:0}, {error:{message:'private'}}]) {
    assert.equal(rows(change).at(-1).text,'Turn interrupted. Check Codex.');
  }
  assert.equal(rows({status:'failed'}).at(-1).text,'Turn failed. Check Codex.');
  assert.doesNotMatch(JSON.stringify(transcript({turns:[turn],queue:[]},false)),/Waiting|interrupted/);
  const old = transcript({turns:[{status:'completed',items:[]},turn],queue:[]},true);
  assert.doesNotMatch(JSON.stringify(old),/Waiting/);
});

function fromApp(name, text) {
  return {type:'functionCallOutput',namespace:'codex_app',name,
    output:'<codex_delegation>\n  <source_thread_id>'+id+'</source_thread_id>\n  <input>'+text+'</input>\n</codex_delegation>'};
}

test('show only incoming Codex message text and decode XML exactly once', () => {
  for (const name of ['create_thread','send_message_to_thread']) {
    const incoming = fromApp(name,'تست &amp; &lt;tag&gt;\n&quot;A&quot; &apos;B&#39; &amp;lt;');
    const reply = {type:'agentMessage',text:'OK'};
    const rows = transcript({turns:[{items:[incoming,reply]}],queue:[]});
    assert.deepEqual(rows,[
      {role:'From Codex',text:'تست & <tag>\n"A" \'B\' &lt;'},
      {role:'Codex',text:'OK'}
    ]);
  }
});

test('reject other tools, invalid envelopes, nested data and source metadata', () => {
  const msg = fromApp('send_message_to_thread','secret');
  for (const change of [{namespace:'other'}, {name:'read_thread'}, {type:'commandExecution'},
    {output:null}, {output:msg.output.replace(id,'bad')}, {output:msg.output+'extra'},
    {output:msg.output.replace('secret','<private>secret</private>')}]) {
    assert.deepEqual(transcript({turns:[{items:[{...msg,...change}]}],queue:[]}),[]);
  }
});

function composer() {
  const {sharedHtml} = require('../sharedView');
  const {runInNewContext} = require('node:vm');
  const script = sharedHtml(id).match(/<script[^>]*>([\s\S]+?)<\/script>/)[1];
  const handlers = {};
  const elements = {};
  const sent = [];
  const noop = () => {};
  const listen = (name, fn) => { handlers[name] = fn; };
  const document = {querySelector(selector) {
    return elements[selector] ??= {
      value:'', addEventListener:listen, replaceChildren:noop,
      classList:{add:noop, remove:noop, toggle:noop},
      focus() { assert.fail('Message receipt took focus from another field'); }
    };
  }};
  runInNewContext(script, {document, window:{addEventListener:listen},
    acquireVsCodeApi:()=>({setState:noop, postMessage:m=>sent.push(m.type)})});
  const post = data => handlers.message({data});
  post({type:'messages', online:true, messages:[], turnId:'one'});
  return {handlers, elements, sent, noop, post};
}

test('late send receipts leave keyboard focus alone and only clear accepted text', () => {
  const {handlers, elements, sent, noop} = composer();
  for (const type of ['accepted','blocked','uncertain']) {
    const field = elements.textarea;
    field.value = 'draft';
    handlers.input();
    handlers.submit({preventDefault:noop});
    assert.equal(field.readOnly,true);
    handlers.message({data:{type}});
    assert.equal(field.readOnly,false);
    assert.equal(field.value,type==='accepted' ? '' : 'draft');
  }
  assert.deepEqual(sent,['ready','send','send','send']);
});

test('Shared Chat ignores old previews and leaves Tab and Escape to the editor', () => {
  const {handlers, elements, sent, post} = composer();
  const field = elements.textarea;
  for (const value of ['', 'متن خودم']) {
    field.value = value;
    handlers.input();
    post({type:'suggestion',turnId:'one',text:'stale'});
    for (const key of ['Tab','Escape']) {
      handlers.keydown({key,preventDefault:()=>assert.fail('intercepted ' + key)});
    }
    assert.equal(field.value,value);
    assert.notEqual(field.placeholder,'stale');
  }
  assert.deepEqual(sent,['ready']);
});

test('the extension does not offer a generator or launch model turns', () => {
  const manifest = require('../package.json');
  const {readFileSync} = require('node:fs');
  assert.doesNotMatch(JSON.stringify(manifest.contributes),/codexTabs\.(copySuggestion|suggest\w*)/i);
  for (const file of manifest.files.filter(f=>f.endsWith('.js'))) {
    const source = readFileSync(require.resolve('../' + file),'utf8');
    assert.doesNotMatch(source,/['"](?:thread|turn)\/start['"]|codexTabs\.suggestions\b/,file);
  }
});

const tick = () => new Promise(resolve=>setImmediate(resolve));
const source = '11111111-2222-7333-8444-555555555556';
const reply = (id=source) => ({turns:[{id,status:'completed',items:[{type:'agentMessage',text:'Hi'}]}],queue:[]});

test('native prediction is opt-in, bound to the latest reply and unsupported is terminal', async t => {
  const {state,panel}=await setup(t);
  state.page=reply();
  state.result={status:'unsupported'};
  panel.changed();
  await tick();
  assert.equal(state.predictions.length,0);
  await state.receive({type:'predictions',enabled:true,id:'different'});
  await tick();
  assert.deepEqual(state.predictions,[[id,source]]);
  assert.equal(state.posts.at(-1).prediction.status,'unsupported');
  state.page=reply(id);
  panel.changed();
  await tick();
  assert.equal(state.predictions.length,1);
  assert.equal(state.posts.at(-1).online,true);
  await state.receive({type:'send',text:'still works'});
  assert.equal(state.calls.length,1);
});

test('inactive, queued and unfinished threads skip predictions and late replies are dropped', async t => {
  const {state,panel}=await setup(t);
  const pending=Promise.withResolvers();
  state.result=pending.promise;
  state.page=reply();
  state.page.queue=[{input:input('queued')}];
  await state.receive({type:'predictions',enabled:true});
  state.page=reply();
  state.page.turns[0].status='inProgress';
  panel.changed(); await tick();
  state.page=reply();
  panel.active=false;
  panel.changed(); await tick();
  assert.equal(state.predictions.length,0);
  panel.active=true;
  panel.changed(); await tick();
  assert.equal(state.predictions.length,1);
  state.page=reply(id);
  state.result={status:'ready',text:'fresh'};
  pending.resolve({status:'ready',text:'stale'});
  await tick(); await tick();
  panel.changed(); await tick();
  assert.deepEqual(state.predictions,[[id,source],[id,id]]);
  assert.doesNotMatch(JSON.stringify(state.posts),/stale/);
  assert.equal(state.posts.at(-1).prediction.text,'fresh');
  assert.equal(state.calls.length,0);
});

test('Tab accepts native text once, Escape dismisses, neither sends nor takes focus', () => {
  const {handlers,elements,sent,post}=composer();
  const field=elements.textarea;
  const show=turnId=>post({type:'messages',online:true,messages:[],
    prediction:{status:'ready',turnId,text:'تست کن'}});
  const press=(key,extra={})=>{
    let prevented=false;
    handlers.keydown({key,...extra,preventDefault(){prevented=true;}});
    return prevented;
  };
  elements['#predictions'].checked=true;
  show('one');
  assert.equal(field.placeholder,'تست کن');
  assert.equal(field.value,'');
  for(const flag of ['isComposing','altKey','ctrlKey','metaKey','shiftKey','repeat']) {
    assert.equal(press('Tab',{[flag]:true}),false);
  }
  assert.equal(press('Tab'),true);
  assert.equal(field.value,'تست کن');
  field.value=''; handlers.input(); show('one');
  assert.equal(press('Tab'),false);
  show('two');
  assert.equal(press('Escape'),true);
  assert.equal(press('Tab'),false);
  field.value=' '; handlers.input(); show('three');
  assert.equal(press('Tab'),false);
  assert.equal(field.value,' ');
  post({type:'unavailable'});
  field.value=''; handlers.input();
  assert.equal(press('Tab'),false);
  assert.ok(!sent.includes('send'));
});

test('turning predictions off during a request discards its display and pauses future requests', async t => {
  const {state,panel}=await setup(t);
  const pending=Promise.withResolvers();
  state.result=pending.promise;
  state.page=reply();
  await state.receive({type:'predictions',enabled:true});
  await state.receive({type:'predictions',enabled:false});
  pending.resolve({status:'ready',text:'private'});
  await tick();
  state.page=reply(id);
  panel.changed(); await tick();
  assert.equal(state.predictions.length,1);
  assert.doesNotMatch(JSON.stringify(state.posts),/private/);
});

test('unsupported status turns off the control without changing the user draft', () => {
  const {handlers,elements,post}=composer();
  const toggle=elements['#predictions'];
  toggle.checked=true;
  elements.textarea.value='typed';
  handlers.input();
  post({type:'messages',online:true,messages:[],prediction:{status:'unsupported'}});
  assert.equal(toggle.checked,false);
  assert.equal(toggle.disabled,true);
  assert.match(elements['#hint'].textContent,/does not support/);
  assert.equal(elements.textarea.value,'typed');
  assert.equal(elements['#send'].disabled,false);
});

test('Enter queues a multiline draft once and Shift+Enter stays native', () => {
  const {handlers, elements, sent, noop, post} = composer();
  const field = elements.textarea;
  elements.form.requestSubmit = () => handlers.submit({preventDefault:noop});
  const press = (options = {}) => {
    let prevented = false;
    handlers.keydown({key:'Enter', ...options, preventDefault(){prevented=true;}});
    return prevented;
  };
  press();
  field.value = 'خط اول';
  handlers.input();
  for (const options of [{shiftKey:true}, {isComposing:true}, {keyCode:229}, {altKey:true}]) {
    assert.equal(press(options),false);
  }
  press({repeat:true});
  assert.deepEqual(sent,['ready']);
  field.value += '\nخط دوم';
  handlers.input();
  assert.equal(press(),true);
  assert.equal(field.readOnly,true);
  press();
  assert.deepEqual(sent,['ready','send']);
  post({type:'blocked'});
  assert.equal(field.value,'خط اول\nخط دوم');
  press({repeat:true});
  post({type:'unavailable'});
  press();
  assert.deepEqual(sent,['ready','send']);
});

test('Command+Enter and Control+Enter still submit an editable draft', () => {
  for (const modifier of ['metaKey','ctrlKey']) {
    const {handlers, elements, sent, noop} = composer();
    elements.form.requestSubmit = () => handlers.submit({preventDefault:noop});
    elements.textarea.value = 'Hello';
    handlers.input();
    handlers.keydown({key:'Enter',[modifier]:true,preventDefault:noop});
    assert.deepEqual(sent,['ready','send']);
  }
});

test('model and access actions respect the writer and never fork, enqueue or switch to another thread', async t => {
  const {state,panel} = await setup(t);
  const event = {type:'action',name:'owner',id:'untrusted'};
  await state.receive(event);
  assert.match(state.posts.at(-1).text,/Codex window/);
  assert.equal(state.opened,undefined);
  state.owner='local';
  panel.active=false;
  await state.receive(event);
  assert.equal(state.opened,undefined);
  panel.active=true;
  await state.receive(event);
  assert.equal(state.opened,'/local/'+id);
  assert.equal(state.calls.length,0);
  assert.equal(state.created,1);
});

test('switch back respects writer ownership, active view and disposal without sending', async t=>{
  const {state,shared,panel}=await setup(t);
  const target=shared.active();
  await target.switchToNative();
  assert.match(state.posts.at(-1).text,/another Codex window/);
  assert.equal(state.opened,undefined);
  state.owner='local';
  const opening=target.switchToNative();
  panel.active=false;
  await opening;
  assert.equal(shared.active(),undefined);
  assert.equal(state.opened,undefined);
  panel.active=true;
  await shared.active().switchToNative();
  assert.equal(state.opened,'/local/'+id);
  assert.deepEqual(state.calls,[]);
  panel.dispose();
  assert.equal(shared.active(),undefined);
});

test('multiple shared panels share one client and loadMore increases the turn limit', async t => {
  const id2 = '22222222-2222-7333-8444-555555555555';
  const context = {subscriptions:[]};
  const createdPanels = [];
  let clientCreates = 0, clientCloses = 0;
  const limits = [];
  const vscode = {
    EventEmitter:class {fire(){} dispose(){}},
    workspace:{isTrusted:true}, extensions:{getExtension:()=>({extensionPath:'/test'})},
    ViewColumn:{Active:1},
    window:{state:{focused:true}, createWebviewPanel() {
      const p = {
        visible:true, active:true,
        onDidChangeViewState(fn){this.changed=fn;},
        onDidDispose(fn){this.dispose=fn;},
        reveal(){},
        webview:{onDidReceiveMessage(fn){p.receive=fn;}, postMessage(){}}
      };
      createdPanels.push(p);
      return p;
    }}
  };
  const shared = installShared(vscode, context, {
    client: () => {
      clientCreates++;
      return {
        async initialize(){},
        close(){ clientCloses++; },
        async sharedMessages(_thread, limit){ limits.push(limit); return {queue:[], turns:[]}; }
      };
    },
    writer: async () => 'external',
    readSettings: async () => undefined
  });
  t.after(() => context.subscriptions.forEach(s => s.dispose()));
  shared.open({id});
  shared.open({id: id2});
  await createdPanels[0].receive({type:'ready'});
  await createdPanels[1].receive({type:'ready'});
  assert.equal(clientCreates, 1);
  assert.equal(clientCloses, 0);
  await createdPanels[0].receive({type:'action', name:'more'});
  assert.equal(limits.at(-1), 40);
  createdPanels[0].dispose();
  assert.equal(clientCloses, 0);
  createdPanels[1].dispose();
  assert.equal(clientCloses, 1);
});
