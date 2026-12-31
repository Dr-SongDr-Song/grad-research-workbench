'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {EventEmitter} = require('node:events');
const {PassThrough} = require('node:stream');
const Module = require('node:module');
const api = require('../main/desktop-snapshot');
const catalog = require('../main/strip-catalog');
const placement = require('../main/strip-placement');
const now = new Date(2027,0,17,11);
const store={list(k){return {
  tasks:[{title:'Finish',id:1,status:'done',dueDate:'2027-01-17'},{title:'Work',id:2,status:'doing',dueDate:'2027-01-17'},{title:'Past',id:3,status:'todo',dueDate:'2027-01-14'}],
  dailyPlans:[{date:'2027-01-17',items:[{taskId:1},{taskId:2,startTime:'13:00'}]}],
  timeLogs:[{date:'2027-01-17',minutes:20,source:'pomodoro'}]
}[k]}};
test('network units and sampling',()=>{
  assert.equal(api.rate(-1),'—');
  assert.equal(api.rate(1024),'1.0KB/s');
  assert.equal(api.rate(10*1024*1024),'10MB/s');
  const check = api.systemReader(__dirname);
  const a=check(1024,1024);
  assert.equal(a.speed,'2.0KB/s');
  assert.match(a.ram,/%$/);
});
test('summary opt-in, date matching, completion and category shape',()=>{
  const hidden=api.agenda(store,false,now);
  assert.deepEqual(hidden.tasks,[]);
  assert.equal(hidden.values.plans,'1/2');
  assert.equal(hidden.values.next,'13:00');
  assert.equal(hidden.values.focus,'20分');
  assert.equal(hidden.values.late,1);
  const all = api.agenda(store,true,now);
  assert.equal(all.tasks.length,3);
  assert.equal(all.tasks[1].title,'13:00  Work');
  const result=api.feed(api.readings(all.values),all.tasks);
  assert.ok(result.options.every(row=>row.length===5&&row.every(x=>typeof x==='string')));
  assert.equal(result.options.length,result.metrics.length+22);
});
test('all layouts validated and fit within measured work area',()=>{
  assert.equal(catalog.clean([[['ram'],['ram']]]),null);
  assert.equal(catalog.clean([[['__proto__'],[]]]),null);
  for(const {groups} of catalog.presets){
    assert.deepEqual(catalog.clean(groups),groups);
    for(const dpi of [96,120,144,192]){
      const cfg={on:true,widths:catalog.widths(groups)};
      const m=[1490,995,1920,1080,0,1,1,1080,1170,dpi];
      const p = placement(cfg,m);
      assert.ok(p && p.bounds.x*dpi/96>=m[8] && (p.bounds.x+p.bounds.width)*dpi/96<m[0]);
      m[8]=-1;assert.equal(placement(cfg,m),null);
      m[8]=1495;assert.equal(placement(cfg,m),null);
      m[4]=1;assert.equal(placement(cfg,m),null);
    }
  }
});
test('desktop and strip opt-in with mocked Electron and native children',async()=>{
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'workbench-desktop-'));
  const ipcMain = new EventEmitter(), channels=new Map();
  ipcMain.handle=(key,fn)=>channels.set(key,fn);
  const app = new EventEmitter();
  app.getPath=()=>dir;
  const screen=new EventEmitter();
  screen.getPrimaryDisplay=()=>({workArea:{width:1600,height:900}});
  const view=new EventEmitter();view.mainFrame={};view.isDestroyed=()=>false;
  const event={sender:view,senderFrame:view.mainFrame};
  const calls=[],windows=[];
  class BrowserWindow extends EventEmitter{
    constructor(){
      super(); windows.push(this);this.visible=false;
      const web=this.webContents=new EventEmitter();web.mainFrame={};web.setWindowOpenHandler=()=>{};web.send=()=>{};
      this.box={x:0,y:0,width:120,height:40};
    }
    setAlwaysOnTop(){}
    loadFile(){setImmediate(()=>this.webContents.emit('did-finish-load')); return Promise.resolve();}
    getNativeWindowHandle(){return Buffer.from([1,0,0,0]);}
    showInactive(){this.visible=true;}
    hide(){this.visible=false;}
    isVisible(){return this.visible;}
    isDestroyed(){return false;}
    isMinimized(){return false;}
    getBounds(){return this.box;}
    setBounds(box){this.box=box;}
    destroy(){this.emit('closed');}
  }
  function spawn(exe,args,opts){
    const proc=new EventEmitter();proc.stdin=new PassThrough();proc.stdout=new PassThrough();proc.unref=()=>{};
    proc.kill=()=>{proc.stdin.end();proc.stdout.end();proc.emit('close')};
    calls.push({exe,args,opts,proc});process.nextTick(()=>proc.emit('spawn'));return proc;
  }
  const original = Module._load;
  const exists=fs.existsSync;
  fs.existsSync=name=>/DeskStacks\.exe$|TrayBand\.exe$/.test(name) || exists(name);
  Module._load=function(name,parent,...args){
    if(name==='electron')return {app,ipcMain,screen,BrowserWindow};
    if(name==='node:child_process')return {spawn};
    if(name==='./store'&&parent.filename.endsWith('strip.js'))return store;
    return original.call(this,name,parent,...args);
  };
  try {
    const desk=require('../main/desk-control');
    desk.install(()=>({webContents:view}),()=>{});
    const call=(name,data)=>channels.get('desk:'+name)(event,data);
    const initial=await call('state');
    assert.equal(initial.stacks.enabled,false);
    assert.equal(initial.stacks.visible,false);
    assert.equal(initial.strip.on,false);
    assert.equal(calls.length,0);
    assert.deepEqual(fs.readdirSync(dir),[]);
    assert.throws(()=>channels.get('desk:strip:set')({...event,senderFrame:{}},{on:true}));
    const f=path.join(dir,'DeskStacks','workbench.json');
    await call('stacks:set',{enabled:true});
    assert.equal(calls.at(-1).opts.env.WORKBENCH_DESKTOP_DIR,path.dirname(f));
    assert.equal(JSON.parse(fs.readFileSync(f)).visible,false);
    await call('stacks:set',{visible:true});
    assert.equal(calls.at(-1).args[1],'--traffic');
    assert.equal(JSON.parse(fs.readFileSync(f)).tasks.length,3);
    await call('strip:set',{on:true});
    await new Promise(resolve=>setImmediate(resolve));
    calls.at(-1).proc.stdout.write('[1500,1032,1920,1080,0,1234,9999,1080,500,96]\n');
    assert.equal((await call('state')).strip.visible,true);
    await call('stacks:set',{visible:false});
    assert.deepEqual(JSON.parse(fs.readFileSync(f)).tasks,[]);
    await call('stacks:set',{enabled:false});
    await call('strip:set',{on:false});
    assert.equal(calls.at(-1).args[0],'--quit');
  } finally {
    app.emit('before-quit');
    Module._load=original;
    fs.existsSync=exists;
    for (const file of ['integration.json','settings.json','workbench.json']) fs.rmSync(path.join(dir,'DeskStacks',file),{force:true});
  }
});
