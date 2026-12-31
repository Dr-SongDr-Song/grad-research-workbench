'use strict'
const {ipcRenderer,contextBridge}=require('electron')
contextBridge.exposeInMainWorld('band',{
 onStyle:f=>ipcRenderer.on('strip-style',(_,s)=>f(s)),
 onData:f=>ipcRenderer.on('strip-data',(_,s)=>f(s)),
 open:id=>ipcRenderer.send('strip-open',id)
})
