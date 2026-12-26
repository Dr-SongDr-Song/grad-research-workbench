'use strict';
const path=require('node:path');
const fs=require('node:fs');
const io=fs.promises;
const {spawn}=require('node:child_process');
const readline=require('node:readline');
const filePattern=/^load-(\d{4}-\d\d-\d\d)\.jsonl$/;
function dayOf(ms=Date.now()){
  const d=new Date(ms);
  return new Date(ms-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
function cutoff(now=Date.now()){
  const d=new Date(now);
  d.setDate(d.getDate()-6);
  return dayOf(+d);
}
function validDay(day){
  return typeof day==='string' && /^\d{4}-\d\d-\d\d$/.test(day) && day>=cutoff() && day<=dayOf();
}
const fileName=(dir,day)=>path.join(dir,'load-'+day+'.jsonl');
async function rotate(dir,now=Date.now()){
  const names=await io.readdir(dir,{withFileTypes:true});
  const oldest=cutoff(now);
  for(const entry of names){
    const m=entry.name.match(filePattern);
    if(entry.isFile() && m && m[1]<oldest) await io.unlink(path.join(dir,entry.name));
  }
}
function valid(row){
  return row && Number.isSafeInteger(row.at) && Number.isFinite(row.cpu) && row.total>0 &&
    Array.isArray(row.apps) && row.apps.length<=40 && row.apps.every(a=>Array.isArray(a)&&typeof a[0]==='string'&&a.length===6) &&
    (row.net===null || (Array.isArray(row.net)&&row.net.length<=30&&row.net.every(a=>Array.isArray(a)&&typeof a[0]==='string'&&a.length===3)));
}
function create(dir,exe=path.join(__dirname,'ResourceMeter.exe')){
  let timer=null,watch=null,child=null,enabled=false,closed=false,latest=0,note='',dayChecked='',ready=false;
  let cache=null,revision=0,init=null,remaining=0,streak=0,writing=Promise.resolve();
  const enabledFile=path.join(dir,'enabled.flag');
  function clear(){
    clearTimeout(timer); clearTimeout(watch);
    const old=child;child=null;ready=false;
    if(old){
      old.stdin.end(); // EOF also ends the worker if the workbench exits unexpectedly.
      const guard=setTimeout(()=>{if(old.exitCode===null)old.kill();},5000);
      guard.unref();
      old.once('exit',()=>clearTimeout(guard));
    }
  }
  function schedule(fn,ms){
    clearTimeout(timer);
    if(!closed && enabled){timer=setTimeout(fn,ms);timer.unref();}
  }
  function fail(p,msg){
    if(child!==p)return;
    clear();note=msg;revision++;
    schedule(start,Math.min(600000,30000*Math.pow(2,Math.min(5,streak++))));
  }
  async function save(row){
    const d=dayOf(row.at);
    if(dayChecked!==d){await rotate(dir);dayChecked=d;}
    const str=JSON.stringify(row)+'\n';
    await io.appendFile(fileName(dir,d),str,'utf8');
    latest=row.at;revision++;note='';
  }
  function request(){
    const p=child;
    if(!p||!enabled||closed)return;
    remaining=Date.now()+30000;
    watch=setTimeout(()=>fail(p,'采集超时，稍后重试'),18000);
    p.stdin.write('sample\n');
  }
  function start(){
    if(!enabled||child||closed)return;
    ready=false;
    let p;
    try{p=spawn(exe,[],{windowsHide:true,stdio:['pipe','pipe','ignore']});}
    catch(e){fail(null,'无法启动采集器，稍后重试');return;}
    child=p;
    const stopped=()=>fail(p,'采集器暂不可用，稍后重试');
    p.once('error',stopped);p.once('exit',stopped);p.stdin.on('error',stopped);p.stdout.on('error',stopped);
    const lines=readline.createInterface({input:p.stdout,crlfDelay:Infinity});
    lines.on('line',line=>{
      if(child!==p || closed || !enabled)return;
      clearTimeout(watch);
      let row;
      try{row=JSON.parse(line);}catch{stopped();return;}
      if(row?.baseline){
        ready=false;
        schedule(request,2000);
        return;
      }
      if(!valid(row)){fail(p,'系统计数器暂不可用，稍后重试');return;}
      ready=true;streak=0;
      writing=writing.then(()=>save(row)).catch(()=>{note='无法保存，请检查磁盘空间和写入权限';revision++;});
      schedule(request,Math.max(50,remaining-Date.now()));
    });
    request();
  }
  async function boot(){
    await io.mkdir(dir,{recursive:true});
    enabled=fs.existsSync(enabledFile);
    try{await rotate(dir);dayChecked=dayOf();}catch{note='历史记录清理未完成';}
    if(!closed && enabled)start();
  }
  async function status(){
    await init;
    const days=(await io.readdir(dir)).map(n=>filePattern.exec(n)?.[1]).filter(validDay).sort().reverse();
    return {enabled,latest,ready,note,days,today:dayOf(),revision};
  }
  async function setEnabled(flag){
    if(typeof flag!=='boolean')throw new TypeError('无效开关');
    await init;
    if(flag===enabled || closed)return status();
    if(flag){
      if (!fs.existsSync(exe)) throw new Error('缺少本地采集器，请使用 Windows 便携版或运行 main/BuildResourceMeter.ps1');
      await io.writeFile(enabledFile,'enabled\n');
      enabled=true;note='';streak=0;start();
    }else{
      await io.unlink(enabledFile).catch(e=>{if(e.code!=='ENOENT')throw e;});
      enabled=false;clear();await writing;note='';
    }
    revision++;
    return status();
  }
  // Keep the selected day's timeline and byte offsets, never seven days of process lists.
  async function index(day){
    if(!validDay(day))throw new TypeError('日期超出保留范围');
    await init;await writing;
    const file=fileName(dir,day);
    let st;
    try{st=await io.lstat(file);}catch(e){if(e.code==='ENOENT')return {points:[],offsets:new Map()};throw e;}
    if(!st.isFile() || st.size>64*1024*1024)throw new Error('日志格式异常');
    if(cache?.day===day && cache.size===st.size && cache.stamp===st.mtimeMs)return cache;
    const old=cache?.day===day&&cache.size<st.size ? cache : null;
    const points=old?old.points.slice():[], offsets=old?new Map(old.offsets):new Map();
    const begin=old?.end||0;
    const handle=await io.open(file,'r');
    const data=Buffer.alloc(st.size-begin);
    try{await handle.read(data,0,data.length,begin);}finally{await handle.close();}
    let pos=0,lines=0;
    for(let next;(next=data.indexOf(10,pos))>=0;pos=next+1){
      if(++lines%100===0)await new Promise(resolve=>setImmediate(resolve));
      try{
        const r=JSON.parse(data.toString('utf8',pos,next));
        if(!valid(r)||dayOf(r.at)!==day)continue;
        points.push([r.at,r.cpu,100*r.mem/r.total,r.up,r.down,r.read,r.write]);
        offsets.set(r.at,[begin+pos,next-pos]);
      }catch{} // Isolate an incomplete line after power loss.
    }
    return cache={day,stamp:st.mtimeMs,size:st.size,points,offsets,end:begin+pos};
  }
  async function detail(day,at){
    if(!Number.isSafeInteger(at))throw new Error('采样时间无效');
    const data=await index(day);
    const found=data.offsets.get(at);
    if(!found)return null;
    const [pos,bytes]=found;
    if(bytes>65536)throw new Error('采样记录异常');
    const buf=Buffer.alloc(bytes);
    const handle=await io.open(fileName(dir,day),'r');
    try{await handle.read(buf,0,bytes,pos);}finally{await handle.close();}
    const row=JSON.parse(buf.toString('utf8'));
    return valid(row)&&row.at===at?row:null;
  }
  init=boot();
  init.catch(()=>{note='请检查监控目录权限';});
  return {init,status,setEnabled,detail,history:async day=>(await index(day)).points,
    close(){closed=true;clear();return writing;}};
}
function install(app,mainWindow){
  const {ipcMain,shell}=require('electron');
  const dir=path.join(app.getPath('userData'),'resource-meter');
  const monitor=create(dir);
  app.once('before-quit',()=>monitor.close());
  function bind(channel,handler){
    ipcMain.handle('resources:'+channel,(event,...args)=>{
      if(!event.senderFrame || event.sender!==mainWindow()?.webContents || event.senderFrame!==event.sender.mainFrame)
        throw new Error('仅支持工作台主页面');
      return handler(...args);
    });
  }
  bind('status',monitor.status);
  bind('enabled',monitor.setEnabled);
  bind('history',monitor.history);
  bind('detail',monitor.detail);
  bind('folder',()=>shell.openPath(dir));
}
module.exports={install,create,dayOf,rotate};
