const {ipcMain,app,dialog,shell}=require('electron'),fs=require('fs'),path=require('path')
const root=()=>path.join(app.getPath('documents'),'Workbench-Origin')
let busy=false
ipcMain.handle('origin:template',async()=>{
 const r=await dialog.showOpenDialog({properties:['openFile'],filters:[{name:'Origin',extensions:['otpu']}]})
 if(r.canceled)return
 const f=r.filePaths[0],id=require('crypto').randomUUID()
 if(path.extname(f).toLowerCase()!=='.otpu')throw Error('需要 OTPU 文件')
 fs.mkdirSync(root(),{recursive:true})
 fs.copyFileSync(f,path.join(root(),id+'.otpu'))
 return {id,name:path.basename(f)}
})
ipcMain.handle('origin:plot',async(e,d)=>{
 if(busy)throw Error('Origin 正在绘制')
 const n=d.names.length
 if(n<2||n>64||![200,201,202,203].includes(d.kind)||![1,1.5,2,3].includes(d.width)||![14,16,18,20,22].includes(d.size)||![d.x,d.y,...d.names].every(v=>typeof v==='string'&&/^[\p{L}\p{N} .,+()°%⁻−·/_^–-]{1,90}$/u.test(v)&&v.trim())||!d.rows.length||d.rows.length*n>2000000||!d.rows.every(r=>Array.isArray(r)&&r.length===n&&r.every(Number.isFinite))||d.colors.length!==n-1||!d.colors.every(c=>/^\d{1,3},\d{1,3},\d{1,3}$/.test(c)))throw Error('检查表头与轴名，请使用文字、数字、空格或常见单位符号。最多 64 列、200 万个数值。')
 busy=true
 try{
 const dir=path.join(root(),new Date().toISOString().replace(/[:.]/g,'-'))
 if(/[$";\r\n%]/.test(dir))throw Error('输出路径含特殊字符')
 fs.mkdirSync(dir,{recursive:true})
 if(d.custom){
 if(!/^[a-f0-9-]{36}$/.test(d.custom))throw Error('模板无效')
 fs.copyFileSync(path.join(root(),d.custom+'.otpu'),path.join(dir,'custom.otpu'))
 }
 fs.writeFileSync(path.join(dir,'data.json'),JSON.stringify(d))
 await new Promise((ok,no)=>require('child_process').execFile('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'origin.ps1')],{cwd:dir,windowsHide:true,timeout:180000},err=>err?no(Error(err.message.slice(-420))):ok()))
 const file=path.join(dir,'Figure.opju')
 if(!fs.statSync(file).size)throw Error('工程为空')
 shell.showItemInFolder(file)
 return dir
 }finally{busy=false}
})
