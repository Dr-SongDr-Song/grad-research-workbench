'use strict';

const { BrowserWindow, dialog }=require('electron');
const fs=require('node:fs/promises');
const path=require('node:path');
const { fileURLToPath }=require('node:url');
const { randomUUID }=require('node:crypto');
const { types }=require('node:util');

const indexFile=path.resolve(__dirname,'../renderer/index.html');
const busy=new WeakSet();
const maxBytes=128*1024*1024;
const pngHead=Buffer.from('89504e470d0a1a0a0000000d49484452','hex');
const pngEnd=Buffer.from('0000000049454e44ae426082','hex');

function validSender(event) {
  try {
    const {sender,senderFrame}=event;
    return !sender.isDestroyed() && senderFrame===sender.mainFrame &&
      path.relative(indexFile,fileURLToPath(senderFrame.url))==='';
  } catch { return false; }
}

function imageBytes(format,data) {
  if (format==='svg') {
    if (typeof data!=='string' || data.length>maxBytes || Buffer.byteLength(data)>maxBytes ||
        !/^\s*(?:<\?xml\s[^?]*\?>\s*)?<svg[\s>]/i.test(data) || !/<\/svg>\s*$/i.test(data) ||
        /<\s*(?:[a-z0-9_-]+:)?(?:script|foreignObject|iframe|object|embed|image|animate\w*|set)\b|<!DOCTYPE|<\?xml-stylesheet/i.test(data) ||
        /<[^>]*\s(?:on[a-z0-9_-]+|(?:xlink:)?href|src)\s*=/i.test(data)) return null;
    return Buffer.from(data,'utf8');
  }
  if (format!=='png' || !(types.isArrayBuffer(data) || types.isUint8Array(data)) ||
      data.byteLength>maxBytes || data.byteLength<57) return null;
  const png=types.isArrayBuffer(data)?Buffer.from(data):Buffer.from(data.buffer,data.byteOffset,data.byteLength);
  if (!png.subarray(0,16).equals(pngHead) || !png.subarray(-12).equals(pngEnd)) return null;
  const width=png.readUInt32BE(16),height=png.readUInt32BE(20);
  if (!width || !height || width>16384 || height>16384 || width*height>100_000_000) return null;
  return png;
}

function suggestedName(name,format) {
  const clean=typeof name==='string'?name.slice(0,240).replace(/[\u0000-\u001f<>:"/\\|?*]+/g,'_')
    .trim().replace(/\.(?:svg|png)$/i,'').replace(/^[. ]+|[. ]+$/g,''):'';
  const base=[...clean].slice(0,96).join('') || '科研组图';
  const prefix=/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(base)?'_':'';
  return prefix+base+'.'+format;
}

async function writeImage(output,bytes) {
  // Rename only a fully flushed file in the same directory. Never truncate the old image.
  const stage=path.join(path.dirname(output),'.figure-'+randomUUID()+'.tmp');
  const file=await fs.open(stage,'wx',0o600);
  try {
    try {
      await file.writeFile(bytes);
      await file.sync();
    } finally { await file.close(); }
    await fs.rename(stage,output);
  } catch (error) {
    await fs.unlink(stage).catch(()=>{});
    throw error;
  }
}

async function saveImage(event,payload) {
  const failure=error=>({ok:false,canceled:false,error});
  if (!validSender(event)) return failure('请从科研工作台主窗口导出组图。');
  if (busy.has(event.sender)) return failure('正在保存其他组图，请稍后再试。');
  busy.add(event.sender);
  try {
    const {format,name,data}=payload || {};
    const bytes=imageBytes(format,data);
    if (!bytes) return failure('组图格式或大小不受支持，请重新生成 SVG 或 PNG。');
    const owner=BrowserWindow.fromWebContents(event.sender);
    if (!owner || owner.isDestroyed()) return failure('工作台窗口已关闭，组图未保存。');
    const selected=await dialog.showSaveDialog(owner,{
      title:'导出组图',buttonLabel:'保存',defaultPath:suggestedName(name,format),
      filters:[{name:format==='svg'?'SVG 矢量图':'PNG 图片',extensions:[format]}],
      properties:['showOverwriteConfirmation','createDirectory']
    });
    if (selected.canceled || !selected.filePath) return {ok:false,canceled:true};
    const output=selected.filePath;
    if (!validSender(event)) return failure('导出已中止，请重新打开组图。');
    if (!path.isAbsolute(output) || path.extname(output).toLowerCase()!=='.'+format ||
        /[\u0000-\u001f<>:"/\\|?*]/.test(path.basename(output))) {
      return failure('请使用 .'+format+' 扩展名，并检查文件名。');
    }
    await writeImage(output,bytes);
    return {ok:true};
  } catch (error) {
    if (error.code==='ENOSPC') return failure('磁盘空间不足，原文件已保留。请更换保存位置。');
    if (['EPERM','EBUSY','EACCES'].includes(error.code)) return failure('文件可能被占用或目录不可写，原文件已保留。请关闭文件或更换位置。');
    return failure('组图保存失败，请检查文件名和保存位置。');
  } finally { busy.delete(event.sender); }
}

function register(ipcMain) {
  ipcMain.handle('figure:saveImage',saveImage);
}
module.exports={register};
