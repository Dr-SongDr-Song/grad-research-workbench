'use strict'
const {ipcRenderer,contextBridge}=require('electron')
contextBridge.exposeInMainWorld('studio',{
 init:()=>ipcRenderer.invoke('band-init'),
 values:f=>ipcRenderer.on('band-values',(_,v)=>f(v)),
 save:request=>ipcRenderer.invoke('band-save',request),
 close:()=>ipcRenderer.send('band-close')
})
