import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {marked} from 'marked';
import hljs from 'highlight.js';
const core=vm.runInNewContext(fs.readFileSync(new URL('../src/redaction-rules.js',import.meta.url),'utf8')+'\n'+fs.readFileSync(new URL('../src/worker-core.js',import.meta.url),'utf8')+';workerDomainCore()',{marked,hljs,structuredClone,Date,Map,Set,Blob});
core.configure({lang:'en'});
const root='00000000-0000-4000-8000-000000000000';
// Run the shipped buildPath/buildFullTree extracted from viewer.html so the single-file viewer stays the source of truth
const viewer=fs.readFileSync(new URL('../viewer.html',import.meta.url),'utf8');
const viewerCore=vm.runInNewContext(
  viewer.match(/^function buildPath\(msgs\)\{[^\r\n]*$/m)[0]+'\n'+
  viewer.match(/^function buildFullTree\(msgs\)\{[^\r\n]*$/m)[0]+
  '\n({buildPath,buildFullTree})',{workerDomainCore:()=>core,branchChoices:{},brMeta:{}});
const orphanedChat=[
  {uuid:'a',parent_message_uuid:root,text:'main a',created_at:'2026-01-01T00:00:00Z'},
  {uuid:'b',parent_message_uuid:'a',text:'main b',created_at:'2026-01-02T00:00:00Z'},
  {uuid:'c',parent_message_uuid:'deleted-branch',text:'orphan c',created_at:'2026-01-03T00:00:00Z'},
  {uuid:'d',parent_message_uuid:'c',text:'orphan d',created_at:'2026-01-04T00:00:00Z'}
];

test('buildPath flattens the orphan warning into a top-level divider before the orphan block',()=>{
  const linear=Array.from(viewerCore.buildPath(orphanedChat));
  const dividers=linear.filter(m=>m&&m._divider);
  assert.equal(dividers.length,1);
  assert.equal(dividers[0]._divider,'orphan');
  assert.equal(dividers[0].count,2);
  assert.equal(linear.indexOf(dividers[0]),2);
  assert.deepEqual(linear.filter(m=>m&&!m._divider).map(m=>m.uuid),['a','b','c','d']);
});

test('buildPath turns a missing-standard-root structure into a leading linear divider',()=>{
  const chat=[
    {uuid:'x',parent_message_uuid:'missing-1',text:'x',created_at:'2026-01-01T00:00:00Z'},
    {uuid:'y',parent_message_uuid:'x',text:'y',created_at:'2026-01-02T00:00:00Z'}
  ];
  const linear=Array.from(viewerCore.buildPath(chat));
  assert.equal(linear[0]._divider,'linear');
  assert.deepEqual(linear.filter(m=>m&&!m._divider).map(m=>m.uuid),['x','y']);
});

test('buildFullTree keeps every message and renders no dividers because full mode carries no warning markers',()=>{
  const full=Array.from(viewerCore.buildFullTree(orphanedChat));
  assert.deepEqual(full.filter(m=>m&&!m._divider).map(m=>m.uuid).sort(),['a','b','c','d']);
  assert.equal(full.filter(m=>m&&m._divider).length,0);
});
