'use strict';
const {app,ipcMain} = require('electron');
const {create} = require('./desktop-integration');
const taskbar = require('./strip');

function install(mainWindow, showWindow) {
  function navigate(page) {
    showWindow();
    const view = mainWindow()?.webContents;
    if (!view || view.isDestroyed()) return;
    const send = () => { if (!view.isDestroyed()) view.send('desk:navigate',page); };
    if (view.isLoading()) view.once('did-finish-load',send);
    else send();
  }
  const desktop = create(app,()=>strip.sync());
  const strip = taskbar.install(desktop,navigate);
  let queue = desktop.restore().catch(error=>console.warn('[desktop]',error.message)).then(strip.sync);
  function state() { return {stacks:desktop.state(),strip:strip.state()}; }
  function handle(channel,fn) {
    ipcMain.handle(channel,(event,...args)=>{
      if (!event.senderFrame || event.sender !== mainWindow()?.webContents ||
          event.senderFrame !== event.sender.mainFrame) throw new Error('仅支持工作台主页面');
      const run = queue.then(async()=>{await fn(...args);return state();});
      queue = run.catch(()=>{});
      return run;
    });
  }
  handle('desk:state',()=>{});
  handle('desk:stacks:set',async patch=>{await desktop.apply(patch);strip.sync();});
  handle('desk:stacks:manage',desktop.manage);
  handle('desk:strip:set',strip.apply);
  handle('desk:strip:edit',strip.edit);
  return {open:()=>navigate('desktop')};
}
module.exports = {install};
