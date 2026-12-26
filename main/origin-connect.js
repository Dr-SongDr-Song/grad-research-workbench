'use strict';
const {execFile}=require('node:child_process');
const {randomBytes}=require('node:crypto');
const {fileURLToPath}=require('node:url');
const path=require('node:path');
const style=require('../renderer/js/origin-style');
const index=path.resolve(__dirname,'../renderer/index.html');
let busy=false;

function validSender({sender,senderFrame}){
  try{
    return !sender.isDestroyed()&&senderFrame===sender.mainFrame&&
      path.relative(index,fileURLToPath(senderFrame.url))==='';
  }catch{return false;}
}

// Only data crosses the preload boundary. Never accept LabTalk from a page.
function makeRequest(input,stamp){
  if(!input||Object.getPrototypeOf(input)!==Object.prototype||
    Object.keys(input).some(k=>!Object.hasOwn(style.initial,k))||
    typeof input.duplicate!=='boolean')throw Error('请重新选择要应用的样式。');
  for(const [key,v] of Object.entries(input)){
    if(typeof v==='string'&&v.length<=(key==='layers'?400:key==='palette'?95:64))continue;
    if(typeof v!=='boolean'&&!Number.isFinite(v))throw Error('样式参数格式有误，请重新选择。');
  }
  const receipt='rw'+randomBytes(8).toString('hex');
  const {code,settings:o,pageOnly}=style.build(input,receipt);
  const layers=o.scope==='pick'?style.parseLayers(o.layers):[];
  if(o.palette && (typeof stamp!=='string' || !stamp.length || stamp.length>200000))throw Error('请重新检测 Origin 当前图窗。');
  return {mode:'apply',code,receipt,palette:!!o.palette,stamp:o.palette?stamp:undefined,duplicate:o.duplicate,pageOnly,scope:o.scope,
    colors:o.palette?o.palette.toUpperCase().split(','):[],required:layers.at(-1)||1,selected:layers.length};
}

function result(data){
  if(!data?.ok){
    const errors={
      palette:'当前图层没有可换色的普通折线、散点或柱条系列。热图请在导出中使用渐变色板。',
      stale:'图窗、图层或曲线已切换，本次未应用。请重新检测后再试。',
      closed:'请先打开 Origin，点选要修改的二维图窗，再回到工作台。',
      many:'检测到多个 Origin 实例，无法确定目标。请仅保留一个实例，或使用“复制 LabTalk”。',
      busy:'Origin 暂时没有响应。请先完成编辑或关闭对话框，再重试。',
      connect:'无法连接到已打开的 Origin。请确认两款软件的运行权限相同，且 Origin 已完成启动。',
      changed:'连接时目标发生变化，请重新选中图窗再试。',
      graph:'当前窗口不是图页。请在 Origin 点选要修改的二维图窗。',
      name:'图窗短名称无法安全识别，请改用“复制 LabTalk”。',
      dimension:'当前图层不是普通二维图层。请选中要修改的二维图层。',
      range:'当前图窗只有 '+Number(data?.layers)+' 层，请检查指定的图层编号。',
      reverted:'Origin 刷新后的配色与目标不一致。请检查已生成的图窗和组内样式，确认后再保存。',
      uncertain:'未能确认修改完整执行。请先在 Origin 核对图窗和参数，避免重复应用。'
    };
    return {ok:false,error:Object.hasOwn(errors,data?.reason)?errors[data.reason]:errors.connect};
  }
  if(data.partialColor)data.warning='部分颜色未能核对，请在 Origin 中检查后再保存。';
  else if(data.frameSkipped)data.warning='联动或等比例图层已跳过图层框调整，请在 Origin 核对。';
  else if(data.skipped)data.warning='部分图层不支持二维样式，已跳过。请在 Origin 核对。';
  return data;
}

function run(request){
  const shell=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
  return new Promise(resolve=>{
    const child=execFile(shell,['-NoProfile','-NonInteractive','-STA','-ExecutionPolicy','Bypass',
      '-File',path.join(__dirname,'origin-connect.ps1')],{
      windowsHide:true,timeout:45000,maxBuffer:768*1024,encoding:'utf8'
    },(err,stdout)=>{
      if(!err)try{return resolve(result(JSON.parse(stdout.trim())));}catch{}
      resolve(result({reason:err?.code==='ENOENT'||request.mode==='inspect'?'connect':'uncertain'}));
    });
    child.stdin?.on('error',()=>{}); // Process exit is handled by execFile.
    child.stdin?.end(JSON.stringify(request),'utf8');
  });
}
async function invoke(event,inspect,input,stamp){
  if(!validSender(event)||process.platform!=='win32')return {ok:false,error:'请使用 Windows 版科研工作台。'};
  if(busy)return {ok:false,error:'正在连接 Origin，请等待本次操作完成。'};
  busy=true;
  try{
    let request;
    try{request=inspect?{mode:'inspect',palette:inspect==='palette'}:makeRequest(input,stamp);}
    catch(e){return {ok:false,error:e.message};}
    return await run(request);
  }catch{return result({reason:'connect'});}
  finally{busy=false;}
}
function register(ipcMain){
  ipcMain.handle('origin-style:inspect',event=>invoke(event,true));
  ipcMain.handle('origin-style:inspect-palette',event=>invoke(event,'palette'));
  ipcMain.handle('origin-style:apply',(event,input,stamp)=>invoke(event,false,input,stamp));
}
module.exports={register,makeRequest,run,result};
