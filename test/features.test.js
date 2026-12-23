'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {tabLabel, mergeLabels, newlyCreated} = require('../labels');
const {windows} = require('../usage');

test('custom labels leave existing and manually changed values untouched', () => {
  const prior = {'/local/one':'Mine', '**/*.ts':'Tests'};
  const wanted = new Map([['/local/one','A'],['/local/two','B']]);
  const result = mergeLabels(prior, {}, wanted);
  assert.deepEqual(result.patterns,{ ...prior, '/local/two':'B' });
  assert.deepEqual(mergeLabels(result.patterns,result.owners,new Map()).patterns,prior);
  const edited = { ...result.patterns, '/local/two':'Edited' };
  assert.deepEqual(mergeLabels(edited,result.owners,new Map()).patterns,edited);
});

test('use Codex titles without prefixes or truncation and escape template variables', () => {
  assert.equal(tabLabel('گفتگوی من'), 'گفتگوی من · Codex');
  assert.equal(tabLabel('a'.repeat(50)), 'a'.repeat(50));
  assert.ok(!tabLabel('${filename}').includes('${'));
});

test('new tab matches only one new IDE thread in the same project', () => {
  const row = { id:'a', created:100, originator:'codex_vscode', cwd:'/folder' };
  assert.equal(newlyCreated([row],100,['/folder']),'a');
  assert.equal(newlyCreated([row],101,['/folder']),undefined);
  assert.equal(newlyCreated([row],100,['/other']),undefined);
  assert.equal(newlyCreated([{...row,originator:'Codex Desktop'}],100,['/folder']),undefined);
  assert.equal(newlyCreated([row,{...row,id:'b'}],100,['/folder']),undefined);
});

test('real limits are converted from used to remaining, with reset in milliseconds', () => {
  const weekly={usedPercent:37,windowDurationMins:10080,resetsAt:1800000000};
  const short={usedPercent:100,windowDurationMins:300,resetsAt:1799990000};
  assert.deepEqual(windows({rateLimits:{limitId:'codex',primary:weekly}}),
    [{period:'Weekly',left:63,reset:1800000000000}]);
  assert.deepEqual(windows({rateLimitsByLimitId:{codex:{primary:short,secondary:weekly}}}).map(r=>r.left),[0,63]);
  assert.equal(windows({rateLimits:{primary:{...short,usedPercent:0}}})[0].left,100);
});

test('missing, malformed and unrelated usage data do not imply a full quota', () => {
  for (const bad of [null, {}, {rateLimits:{primary:{usedPercent:-1}}},
    {rateLimits:{limitId:'other',primary:{usedPercent:10}}}]) assert.deepEqual(windows(bad),[]);
});

test('pinned items precede recent chats, workspace boundaries respect sibling names', () => {
  const {selectChats} = require('../history');
  const rows = ['/work/app2','/work/app','/work/app/src','/other'].map((cwd,id)=>({cwd,id}));
  const pins = new Set([2]);
  assert.deepEqual(selectChats(rows,pins,['/work/app']).map(row=>row.id),[2,1]);
  assert.deepEqual(selectChats(rows,pins,null).map(row=>row.id),[2,0,1,3]);
  assert.deepEqual(selectChats(rows,pins,[]),[]);
  assert.equal(rows[2].pinned,undefined);
});
