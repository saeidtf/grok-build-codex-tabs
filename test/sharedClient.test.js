'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {mkdtempSync, mkdirSync, writeFileSync, rmSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {connect} = require('../sharedClient');

const thread = '11111111-2222-7333-8444-555555555555';
const turn = '11111111-2222-7333-8444-555555555556';

test('native RPC matches both IDs, accepts either event order and handles unsupported safely', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'codex-tabs-client-'));
  const bin = join(dir, 'bin', process.arch === 'arm64' ? 'macos-aarch64' : 'macos-x86_64');
  mkdirSync(bin,{recursive:true});
  writeFileSync(join(bin,'codex'), `#!/usr/bin/env node
const assert = require('node:assert/strict');
let count = 0;
const emit = message => console.log(JSON.stringify(message));
require('node:readline').createInterface({input:process.stdin}).on('line', line => {
  const {id, method, params} = JSON.parse(line);
  if (method === 'initialize') return emit({id,result:{}});
  if (method === 'initialized') return;
  assert.equal(method,'thread/prediction/request');
  assert.deepEqual(params,{threadId:'${thread}',sourceTurnId:'${turn}'});
  const update = (text,extra={}) => emit({method:'thread/prediction/updated',
    params:{...params,...extra,result:{type:'completed',text}}});
  count++;
  if (count === 1) return emit({id,error:{code:-32601,message:'private'}});
  update('wrong chat',{threadId:'${turn}'});
  update('wrong reply',{sourceTurnId:'${thread}'});
  if (count === 2) update('تست');
  emit({id,result:{}});
  if (count === 3) update(null);
  if (count === 4) update(123);
  if (count === 5) update('next');
});
`,{mode:0o700});
  const api=connect(dir);
  t.after(()=>{ api.close(); rmSync(dir,{recursive:true,force:true}); });
  await api.initialize();
  assert.deepEqual(await api.requestPrediction(thread,''),{status:'failed'});
  const request = ()=>api.requestPrediction(thread,turn);
  assert.deepEqual(await request(),{status:'unsupported'});
  assert.deepEqual(await request(),{status:'ready',text:'تست'});
  assert.deepEqual(await request(),{status:'empty'});
  assert.deepEqual(await request(),{status:'failed'});
  assert.deepEqual(await request(),{status:'ready',text:'next'});
  const pending = request();
  api.close();
  assert.deepEqual(await pending,{status:'failed'});
});

test('server-initiated requests receive -32601 without closing the connection', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'codex-tabs-client-'));
  const bin = join(dir, 'bin', process.arch === 'arm64' ? 'macos-aarch64' : 'macos-x86_64');
  mkdirSync(bin,{recursive:true});
  writeFileSync(join(bin,'codex'), `#!/usr/bin/env node
const emit = message => console.log(JSON.stringify(message));
let sawRejection = false;
require('node:readline').createInterface({input:process.stdin}).on('line', line => {
  const msg = JSON.parse(line);
  if (msg.method === 'initialize') return emit({id:msg.id,result:{}});
  if (msg.method === 'initialized') return emit({id:99,method:'server/ping',params:{}});
  if (msg.id === 99 && msg.error?.code === -32601) { sawRejection = true; return; }
  if (msg.method === 'thread/queue/list') return emit({id:msg.id,result:{data:[]}});
  if (msg.method === 'thread/turns/list') return emit({id:msg.id,result:{data:sawRejection ? [{id:'ok',items:[]}] : []}});
});
`,{mode:0o700});
  const api=connect(dir);
  t.after(()=>{ api.close(); rmSync(dir,{recursive:true,force:true}); });
  await api.initialize();
  await new Promise(r => setTimeout(r, 30));
  const res = await api.sharedMessages(thread, 40);
  assert.equal(api.isClosed(), false);
  assert.equal(res.turns[0]?.id, 'ok');
});
