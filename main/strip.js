'use strict';
const {app, BrowserWindow, Menu, screen, ipcMain} = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const readline = require('node:readline');
const placement = require('./strip-placement');
const catalog = require('./strip-catalog');
const snapshot = require('./desktop-snapshot');
const {read, write} = require('./desktop-integration');
const exe = path.join(__dirname,'TrayBand.exe');

function install(desktop, navigate) {
  const file = path.join(app.getPath('userData'),'taskbar-strip.json');
  const supported = () => process.platform === 'win32' && fs.existsSync(exe);
  const old = read(file);
  let cfg = {
    on:old.on === true && supported(), compact:old.compact !== false,
    groups:catalog.clean(old.groups) || catalog.presets[0].groups,
    theme:['dark','light'].includes(old.theme) ? old.theme : 'auto',
    transparency:Number.isFinite(old.transparency) ? old.transparency : 100
  };
  let win, editor, worker, retry, repair, timer, loaded=false, closing=false;
  let measurements=[], latest={}, signature='', revision=0, lastNetwork=0, lastPin=-1;
  const system = snapshot.systemReader(app.getPath('userData'));
  function plan() {
    return placement({...cfg,widths:catalog.widths(cfg.groups)},measurements);
  }
  function state() {
    return {available:supported(),on:cfg.on,compact:cfg.compact,theme:cfg.theme,transparency:cfg.transparency,
      ids:cfg.groups.flat(2),pages:plan()?.style.pages.length || 0,visible:!!win?.isVisible()};
  }
  function apply(patch) {
    if (!patch || typeof patch !== 'object') throw new TypeError('任务栏设置无效');
    const next = {...cfg};
    if (patch.on && !supported()) throw new Error('缺少任务栏组件，请使用完整 Windows 便携包。');
    if (typeof patch.on === 'boolean') next.on = patch.on;
    if (typeof patch.compact === 'boolean') next.compact = patch.compact;
    if (['auto','light','dark'].includes(patch.theme)) next.theme = patch.theme;
    if (Number.isFinite(patch.transparency)) next.transparency = Math.max(0,Math.min(100,Math.round(patch.transparency)));
    if (patch.groups !== undefined) {
      next.groups = catalog.clean(patch.groups);
      if (!next.groups) throw new Error('至少选择一项，每项只能选择一次，每格最多三项。');
    }
    write(file,next);
    if (next.groups !== cfg.groups || cfg.compact !== next.compact) revision++;
    cfg = next;
    sync();
  }
  function permitted(event, window) {
    return window && !window.isDestroyed() && event.sender === window.webContents &&
      event.senderFrame && event.senderFrame === event.sender.mainFrame;
  }
  function refresh() {
    if (closing || (!cfg.on && !desktop.active() && !editor)) return;
    try {
      const live = Date.now()-lastNetwork < 6000;
      const values = system(live ? measurements[5] : -1, live ? measurements[6] : -1);
      const ids = cfg.groups.flat(2);
      const needsAgenda = desktop.active() || editor || ids.some(id => catalog.items[id].page !== 'resources');
      let agenda;
      if (needsAgenda) {
        try { agenda = snapshot.agenda(require('./store'),desktop.active()); Object.assign(values,agenda.values); }
        catch (error) { console.warn('[desktop] 日程暂不可用',error.message); }
      }
      latest = snapshot.readings(values);
      if (win && loaded && cfg.on) win.webContents.send('strip-data',Object.fromEntries(ids.map(id => [id,latest[id]])));
      if (editor) editor.webContents.send('band-values',latest);
      if (desktop.active()) desktop.publish(snapshot.feed(latest,agenda?.tasks || []));
    } catch (error) { console.warn('[desktop] 暂时无法更新',error.message); }
  }
  function pin(size) {
    if (!worker?.stdin.writable || lastPin === size) return;
    worker.stdin.write(String(size)+'\n'); lastPin=size;
  }
  function layout() {
    if (!win || !loaded || closing) return;
    const p = plan();
    if (!p) { pin(0); if (win.isVisible()) win.hide(); return; }
    const {bounds,style} = p;
    const current = win.getBounds();
    if (Object.keys(bounds).some(k => Math.abs(bounds[k]-current[k])>2)) win.setBounds(bounds);
    pin(bounds.width*100+bounds.height);
    const ids = cfg.groups.flat(2);
    const payload = {...style,groups:cfg.groups,items:Object.fromEntries(ids.map(id => [id,catalog.items[id]]))};
    const key = JSON.stringify(payload);
    if (signature !== key) {
      signature = key;
      win.webContents.send('strip-style',payload);
      win.webContents.send('strip-data',Object.fromEntries(ids.map(id => [id,latest[id]])));
    }
    if (!win.isVisible() || win.isMinimized()) win.showInactive();
  }
  function stopWorker() {
    clearTimeout(retry); retry = null;
    const oldWorker = worker;
    worker = null; measurements=[]; lastNetwork=0; lastPin=-1;
    if (oldWorker) oldWorker.kill();
  }
  function startWorker() {
    if (closing || worker || !supported() || (!cfg.on && !desktop.active() && !editor)) return;
    // Dashboard-only mode samples traffic without creating or inspecting any windows.
    const mode = win ? String(win.getNativeWindowHandle().readUInt32LE(0)) : '--traffic';
    const child = worker = spawn(exe,[String(process.pid),mode],{windowsHide:true,stdio:['pipe','pipe','ignore']});
    function lost() {
      if (child !== worker) return;
      worker = null; measurements=[]; lastNetwork=0; lastPin=-1;
      layout();
      retry = setTimeout(startWorker,4000);
    }
    child.once('error',lost);
    child.once('close',lost);
    child.stdin.on('error',()=>{});
    readline.createInterface({input:child.stdout}).on('line',line => {
      if (child !== worker || closing) return;
      let next;
      try { next = JSON.parse(line); } catch { return; }
      if (!Array.isArray(next) || next.length !== 10 || !next.every(Number.isFinite)) return;
      measurements=next; lastNetwork=Date.now(); layout();
    });
  }
  function createWindow(name,options) {
    const w = new BrowserWindow({...options,show:false,autoHideMenuBar:true,
      webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,
        preload:path.join(__dirname,name+'-preload.js')}});
    w.webContents.on('will-navigate',e => e.preventDefault());
    w.webContents.setWindowOpenHandler(() => ({action:'deny'}));
    w.loadFile(path.join(__dirname,name+'.html')).catch(e => console.warn('[strip]',e.message));
    return w;
  }
  function mount() {
    win = createWindow('strip',{title:'科研工作台常驻条',width:248,height:40,frame:false,
      transparent:true,hasShadow:false,skipTaskbar:true,resizable:false,minimizable:false});
    win.setAlwaysOnTop(true,'pop-up-menu');
    win.webContents.on('context-menu',() => Menu.buildFromTemplate([
      {label:'监控与排列…',click:edit},
      {label:'桌面与任务栏设置',click:()=>navigate('desktop')},
      {label:'隐藏任务栏常驻条',click:()=>{try{apply({on:false});}catch(e){console.warn('[strip]',e.message);}}}
    ]).popup({window:win}));
    win.webContents.on('did-finish-load',()=>{ loaded=true; signature=''; layout(); });
    win.on('close',e=>{if (!closing && cfg.on) e.preventDefault();});
    for (const event of ['hide','move','resize','restore']) win.on(event,()=>{
      clearTimeout(repair); repair=setTimeout(layout,160);
    });
  }
  function sync() {
    if (closing) return;
    if (cfg.on && !win) { stopWorker(); mount(); }
    if (!cfg.on && win) {
      stopWorker(); loaded=false; win.destroy(); win=null;
    }
    if (!cfg.on && !desktop.active() && !editor) {
      stopWorker(); clearInterval(timer); timer=null; return;
    }
    if (!worker && !retry) startWorker();
    if (!timer) timer=setInterval(refresh,2500);
    refresh(); layout();
  }
  function edit() {
    if (editor) { editor.show(); editor.focus(); return; }
    const {width,height}=screen.getPrimaryDisplay().workArea;
    const w=editor=createWindow('strip-editor',{title:'监控与排列 · 科研工作台',
      width:Math.min(1240,width),height:Math.min(816,height),
      minWidth:Math.min(880,width),minHeight:Math.min(590,height),backgroundColor:'#f4f7f7'});
    w.once('ready-to-show',()=>{w.show();w.focus();});
    w.on('closed',()=>{editor=null;sync();});
    sync();
  }
  ipcMain.on('strip-open',(e,id)=>{
    if (permitted(e,win) && cfg.groups.flat(2).includes(id)) navigate(catalog.items[id].page);
  });
  ipcMain.handle('band-init',e=>{
    if (!permitted(e,editor)) return null;
    return {items:catalog.items,categories:catalog.categories,presets:catalog.presets,
      groups:cfg.groups,compact:cfg.compact,values:latest,revision};
  });
  ipcMain.handle('band-save',(e,request)=>{
    if (!permitted(e,editor)) return null;
    if (request?.revision !== revision) return {error:'设置已经更改，请重新打开排列窗口。'};
    try {
      apply({groups:request.groups,compact:request.compact});
      return {revision,on:cfg.on,pages:state().pages};
    } catch (error) { return {error:error.message}; }
  });
  ipcMain.on('band-close',e=>{ if (permitted(e,editor)) editor.close(); });
  screen.on('display-metrics-changed',layout);
  app.once('before-quit',()=>{
    closing=true;
    screen.removeListener('display-metrics-changed',layout);
    stopWorker(); clearInterval(timer); clearTimeout(repair);
    editor?.destroy(); win?.destroy(); desktop.close();
  });
  return {state,apply,sync,edit};
}
module.exports = {install};
