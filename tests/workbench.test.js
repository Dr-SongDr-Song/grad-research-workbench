'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const origin = require('../renderer/js/origin-style');
const {makeRequest, result} = require('../main/origin-connect');
const {create} = require('../renderer/js/recycle-core');
const {detectOrder,recommend} = require('../renderer/js/origin-recommend');

test('grouped colors use independent editing before writing lines or bars', () => {
  for (const duplicate of [false,true]) {
    const input={duplicate,scope:'active',palette:'#0072b2,#E69F00',fixed:false,plots:false,usePage:false,useBox:false,text:false,lines:false};
    const {code,colors}=makeRequest(input,'snapshot');
    assert.deepEqual(colors,['#0072B2','#E69F00']);
    assert.ok(code.indexOf('set wbaRef -gm 1;')>0);
    assert.ok(code.indexOf('set wbaRef -gm 1;')<code.indexOf('set wpcData -pfb'));
    for(const type of [200,201,202,203,215])assert.match(code,new RegExp('wbaT=='+type+'\\b'));
    assert.doesNotMatch(code,/layer -gu|page\.width=|legend\.x=|\.line\.width=/);
    assert.equal(code.includes('win -d;'),duplicate);
    assert.throws(()=>makeRequest(input,''));
    assert.throws(()=>makeRequest({...input,scope:'all'},'snapshot'));
  }
  assert.equal(result({ok:false,reason:'reverted'}).ok,false);
});

test('legend positioning stays opt-in, limited to known corners and linear axes',()=>{
  const make=legendPos=>origin.build({legendPos}).code;
  assert.doesNotMatch(make(''),/legend\.x=/);
  assert.match(make('br'),/legend\.y=layer\.y\.from/);
  assert.match(make('tl'),/legend\.x=layer\.x\.from/);
  assert.match(make('br'),/layer\.x\.type==1 && layer\.y\.type==1/);
  assert.throws(()=>make('br;'));
  assert.doesNotMatch(origin.build({text:false,legendPos:'br'}).code,/legend\.x=/);
});

test('concentration ranks preserve plot order and ignore numeric sample IDs',()=>{
  assert.deepEqual(detectOrder(['5%','0%','1%']).ranks,[2,0,1]);
  assert.equal(detectOrder(['Sample-10','Sample-2']),null);
  assert.equal(detectOrder(['2%','3 h']),null);
  assert.equal(detectOrder(['1%','1%']),null);
  assert.equal(recommend({plots:Array.from({length:13},(_,i)=>({name:'Sample '+i,type:202}))},[]).items.length,0);
});

function memory(records) {
  return create({
    read: domain => records[domain] || [],
    commit: changes => Object.assign(records, changes),
    uuid: randomUUID
  });
}

test('Origin applies to a copy of the active layer by default', () => {
  const request = makeRequest({...origin.initial, tickSize:9.5, lineWidth:1.2});
  assert.match(request.code, /win -d;/);
  assert.match(request.code, /label\.pt=9\.5;/);
  assert.match(request.code, /line\.width=1\.2;/);
  assert.doesNotMatch(request.code, /page\.width=/);
  assert.equal(request.scope, 'active');
  assert.ok(request.code.includes(request.receipt));
  assert.notEqual(request.receipt, makeRequest(origin.initial).receipt);
});

test('Origin only accepts validated settings and layer ranges', () => {
  const make = options => makeRequest({...origin.initial, ...options});
  const plan = make({scope:'pick',layers:'1，3-5',duplicate:false});
  assert.equal(plan.selected, 4);
  assert.equal(plan.required, 5);
  assert.doesNotMatch(plan.code, /win -d;/);
  assert.equal(make({text:false,lines:false,plots:false,usePage:true}).pageOnly, true);
  for(const bad of [{font:'not a font'}, {lineWidth:Infinity}, {script:'test'},
    {tickSize:-1}, {scope:'pick',layers:'1,x'}, {scope:'all',useBox:true,boxW:2}]) {
    assert.throws(() => make(bad));
  }
  assert.equal(result({reason:'many'}).ok, false);
});

test('all revision rounds of one paper can be moved together and recovered', () => {
  const rounds = [1,2].map(round => ({
    id:'r'+round, paperId:'p1', title:'Paper', revision:'v'+round, round,
    entries:[{id:'review'+round,comment:'Check the axis label'}]
  }));
  const other = {id:'r3',paperId:'p2',title:'Other',round:1,entries:[]};
  const records = {revisions:[...rounds,other]};
  const bin = memory(records);
  const {trashId} = bin.move({domain:'revisions',kind:'paper',records:rounds});
  assert.deepEqual(records.revisions,[other]);
  assert.equal(bin.restore(trashId).ok,true);
  assert.deepEqual(records.revisions.map(r=>r.id),['r1','r2','r3']);
  assert.deepEqual(records.revisions[1].entries,rounds[1].entries);
  assert.equal(records.recycleBin.length,0);
});

test('restoring a style never silently replaces a newer style of the same name', () => {
  const old = {id:'a',name:'Single column',options:{lineWidth:1.2}};
  const records = {originStyles:[old]};
  const bin = memory(records);
  const {trashId} = bin.move({domain:'originStyles',kind:'record',record:old,id:'a'});
  records.originStyles.push({id:'b',name:old.name,options:{lineWidth:2}});
  assert.throws(() => bin.restore(trashId));
  assert.equal(records.recycleBin.length,1);
  assert.equal(records.originStyles[0].options.lineWidth,2);
});
