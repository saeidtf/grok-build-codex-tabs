'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {mkdtempSync, mkdirSync, writeFileSync, rmSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {windows, usageSnapshot, usageText, installUsage, readUsage} = require('../usage');

const now = 1800000000000;
const hour = 3600000;
const weekly = {windowDurationMins:10080, usedPercent:37, resetsAt:(now + 53 * hour) / 1000};
const short = {windowDurationMins:300, usedPercent:10};
const response = (primary=weekly, count=0) => ({rateLimits:{limitId:'codex',primary},
  rateLimitResetCredits:{availableCount:count,credits:null}});

test('recover a missing weekly window only from the same Codex snapshot, preferring the mapped percentage', () => {
  const result = {rateLimitsByLimitId:{codex:{primary:short}},
    rateLimits:{limitId:'codex',primary:short,secondary:weekly}};
  assert.deepEqual(windows(result).map(r=>r.left),[90,63]);
  result.rateLimits.limitId = 'other';
  assert.deepEqual(windows(result).map(r=>r.left),[90]);
  result.rateLimits.limitId = 'codex';
  result.rateLimitsByLimitId.codex.secondary = {...weekly,usedPercent:100};
  assert.deepEqual(windows(result).map(r=>r.left),[90,0]);
});

test('weekly windows match the one-minute tolerance of the official Codex composer', () => {
  for (const mins of [10079,10080,10081]) {
    assert.equal(windows(response({...weekly,windowDurationMins:mins}))[0].period,'Weekly');
  }
  assert.notEqual(windows(response({...weekly,windowDurationMins:10082}))[0].period,'Weekly');
});

test('weekly percentage comes first and the reset uses a live duration, never a calendar date', () => {
  const data = response(short);
  data.rateLimits.secondary = weekly;
  const snapshot = usageSnapshot(data);
  const view = usageText(snapshot,now);
  assert.match(view.status,/Weekly 63% left.*2d 5h.*5h 90%/);
  assert.match(view.panel,/^Weekly 63%/);
  assert.doesNotMatch(view.panel,/\$\(/);
  assert.match(view.summary,/Resets in 2d 5h/);
  assert.doesNotMatch(view.summary,/\d{4}|\//);
  assert.match(usageText(snapshot,now + 53 * hour - 1800000).status,/30m/);
  assert.match(usageText(snapshot,now + 53 * hour - 5000).status,/<1m/);
  const expired = usageText(snapshot,now + 53 * hour);
  assert.doesNotMatch(expired.status,/63%|100%|\$\(gift\)/);
  assert.match(expired.summary,/refresh/i);
});

test('gift is driven by the official available count, not upsells, missing data or quota level', () => {
  const gift = usageText(usageSnapshot(response(weekly,2)),now);
  assert.match(gift.status,/\$\(gift\) 2/);
  assert.match(gift.summary,/2 reset credits available/);
  for (const count of [null,0,-1,0.5,'1',undefined]) {
    const r = {...response({...weekly,usedPercent:100},count),rateLimitUpsell:{title:'Fake credit'}};
    assert.doesNotMatch(usageText(usageSnapshot(r),now).status,/gift/);
  }
  assert.doesNotMatch(usageText(usageSnapshot(response(short,1)),now).status,/gift/);
  assert.doesNotMatch(usageText(usageSnapshot(response(weekly,1)),now+54*hour).status,/gift/);
});

test('usage RPC requests only the reset count and discards private fields', async t=>{
  const dir = mkdtempSync(join(tmpdir(),'codex-tabs-usage-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const bin = join(dir,'bin',process.arch === 'arm64' ? 'macos-aarch64' : 'macos-x86_64');
  mkdirSync(bin,{recursive:true});
  writeFileSync(join(bin,'codex'),`#!/usr/bin/env node
const assert = require('node:assert/strict');
require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
  const {method,params,id} = JSON.parse(line);
  if (method==='initialize') return console.log(JSON.stringify({id,result:{}}));
  if (method==='initialized') return;
  assert.equal(method,'account/rateLimits/read');
  assert.deepEqual(params,{excludeResetCreditDetails:true});
  console.log(JSON.stringify({id,result:{accountId:'private',...${JSON.stringify(response(weekly,2))}}}));
});
`,{mode:0o700});
  const snapshot=await readUsage(dir,new AbortController().signal);
  assert.deepEqual(snapshot,{rows:[{period:'Weekly',left:63,reset:now+53*hour}],resetCredits:2});
});

function setup(t,mode,read) {
  t.mock.timers.enable({apis:['Date','setInterval'],now});
  const context = {subscriptions:[]};
  const state = {mode,focused:true,focus:undefined};
  const status = {show(){this.visible=true;},hide(){this.visible=false;},dispose(){}};
  const disposable = {dispose(){}};
  const vscode = {
    StatusBarAlignment:{Right:1},extensions:{getExtension:()=>({extensionPath:'/synthetic'})},
    window:{state,createStatusBarItem:()=>status,onDidChangeWindowState(fn){state.focus=fn;return disposable;},
      showInformationMessage(text){state.info=text;}},
    workspace:{getConfiguration:()=>({get:()=>state.mode}),onDidChangeConfiguration(fn){state.configure=()=>fn({affectsConfiguration:()=>true});return disposable;}},
    commands:{registerCommand(name,fn){assert.equal(name,'codexTabs.usage');state.click=fn;return disposable;}}
  };
  installUsage(vscode,context,{setUsage(value){state.panel=value;}},read);
  t.after(()=>context.subscriptions.forEach(d=>d.dispose()));
  return {state,status};
}

const tick = () => new Promise(resolve=>setImmediate(resolve));

test('countdown updates locally, keeps the weekly percentage while checking and drops expired offers', async t => {
  let calls=0;
  const pending=Promise.withResolvers();
  const {state,status}=setup(t,'manual',async()=>++calls===1?usageSnapshot(response(weekly,1)):pending.promise);
  assert.equal(calls,0);
  await state.click();
  assert.match(status.text,/Weekly 63% left.*2d 5h.*gift/);
  assert.match(state.info,/1 reset credit available/);
  t.mock.timers.tick(hour);
  assert.equal(calls,1);
  assert.match(status.text,/2d 4h/);
  assert.match(state.panel,/Weekly 63%/);
  const refreshing=state.click();
  assert.match(status.text,/Weekly 63%/);
  pending.resolve(usageSnapshot(response()));
  await refreshing;
  assert.doesNotMatch(status.text,/gift/);
  state.mode='hidden';state.configure();t.mock.timers.tick(hour);
  assert.equal(status.visible,false);assert.equal(state.panel,'');assert.equal(calls,2);
});

test('automatic usage recovers after a failed startup check, only in a focused window', async t=>{
  let calls=0;
  const {state,status}=setup(t,'auto',async()=>{
    if(++calls===1)throw new Error('unavailable');
    return usageSnapshot(response());
  });
  await tick();state.focused=false;t.mock.timers.tick(60000);await tick();
  assert.equal(calls,1);
  state.focused=true;state.focus();await tick();
  assert.equal(calls,2);
  assert.match(status.text,/Weekly 63% left/);
  t.mock.timers.tick(60000);await tick();assert.equal(calls,2);
});
