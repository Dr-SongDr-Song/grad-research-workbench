const {ipcMain, shell}=require('electron')
const path=require('path')
const {execFile}=require('child_process')
let busy=false
ipcMain.handle('figure:export',async (e,file)=>{
 if(busy) throw Error('正在导出，请稍候')
 if(typeof file!=='string'||!path.isAbsolute(file)||!/[.](pptx?|pdf)$/i.test(file)) throw Error('请选择 PPT、PPTX 或 PDF')
 busy=true
 try{
 const python=path.join(require('os').homedir(),'.codex','runtimes','nature-skills','venv','Scripts','python.exe')
 const raw=await new Promise((resolve,reject)=>execFile(python,['-I',path.join(__dirname,'figure.py'),file],{windowsHide:true},(err,out)=>err?reject(err):resolve(out)))
 const result=JSON.parse(raw.trim().split(/\r?\n/).pop())
 if(result.folder) await shell.openPath(result.folder)
 return result
 }finally{busy=false}
})
