'use strict';

const {dialog, BrowserWindow, nativeImage} = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const {execFile} = require('node:child_process');
const store = require('./store');
const sizeLimit = 16 * 1024 * 1024;
const maxBatch = 4 * sizeLimit;
const safeId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.(png|jpg)$/;
const formats = ['png','jpg','jpeg','webp','gif'];
// Only newly imported, unreleased files in this renderer are draft candidates.
const draftImages = new WeakMap();

function checkSender(event) {
  if (event.sender.isDestroyed() || event.senderFrame !== event.sender.mainFrame)
    throw new Error('请从工作台主窗口操作。');
}

async function imageFolder() {
  const dir = path.join(store.dataDir(), 'experiment-images');
  await fs.mkdir(dir, {recursive:true});
  const stat = await fs.lstat(dir);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('实验图片目录不可用。');
  return dir;
}

async function image(event, id) {
  checkSender(event);
  if (typeof id !== 'string' || !safeId.test(id)) throw new Error('实验图片编号无效。');
  const file = path.join(await imageFolder(),id);
  const stat = await fs.lstat(file);
  if (!stat.isFile() || stat.size>sizeLimit) throw new Error('实验图片无法读取。');
  const content = await fs.readFile(file);
  return 'data:image/'+(id.endsWith('.png')?'png':'jpeg')+';base64,'+content.toString('base64');
}

async function pickImages(event) {
  checkSender(event);
  const chosen = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
    title:'插入实验图片', properties:['openFile','multiSelections'],
    filters:[{name:'实验图片',extensions:formats}]
  });
  if (chosen.canceled || !chosen.filePaths?.length) return [];
  if (chosen.filePaths.length > 12) throw new Error('一次可选择 12 张图片，请分批添加。');
  checkSender(event);
  const dir = await imageFolder();
  const list = [];
  let rawSize=0,stored=0;
  try {
    for (const file of chosen.filePaths) {
      const stat=await fs.stat(file);
      const name=path.basename(file);
      if (!stat.isFile() || !formats.includes(path.extname(file).slice(1).toLowerCase())) throw new Error('请选择 PNG、JPG、GIF 或 WebP 图片。');
      if (stat.size>sizeLimit || (rawSize+=stat.size)>maxBatch) throw new Error('图片每张不超过 16 MB，单次合计不超过 64 MB。');
      let buffer=await fs.readFile(file);
      const prefix=buffer.subarray(0,16);
      let ext='png';
      if (prefix.subarray(0,3).toString('hex')==='ffd8ff') ext='jpg';
      else if (prefix.subarray(0,8).toString('hex')!=='89504e470d0a1a0a') {
        // The first still frame is stored for formats Word cannot display reliably.
        if (!(prefix.toString('ascii',0,3)==='GIF' || prefix.toString('ascii',8,12)==='WEBP')) throw new Error(name+' 不是可识别的实验图片。');
        const preview=await nativeImage.createThumbnailFromPath(file,{width:4096,height:4096});
        if (preview.isEmpty()) throw new Error(name+' 不能转换为 PNG，请另存后添加。');
        buffer=preview.toPNG();
      }
      if (buffer.length>sizeLimit || (stored+=buffer.length)>maxBatch) throw new Error('转换后的图片太大，请缩小后添加。');
      const id=randomUUID()+'.'+ext;
      const dest=path.join(dir,id);
      const output=await fs.open(dest,'wx');
      list.push({id,name});
      try {await output.writeFile(buffer);} finally {await output.close();}
    }
    if (!draftImages.has(event.sender)) draftImages.set(event.sender,new Map());
    const drafts=draftImages.get(event.sender);
    for (const item of list) drafts.set(item.id,dir);
    return list;
  } catch (error) {
    await Promise.allSettled(list.map(item=>fs.unlink(path.join(dir,item.id))));
    throw error;
  }
}

async function finishImages(event, ids) {
  checkSender(event);
  const drafts=draftImages.get(event.sender);
  if (!drafts || !Array.isArray(ids) || !ids.length) return;
  const dir=await imageFolder();
  const linked=new Set();
  for (const record of store.list('experiments')) {
    for (const item of record.images || []) linked.add(item.id);
  }
  for (const id of ids) {
    if (drafts.get(id)!==dir || !safeId.test(id)) continue;
    drafts.delete(id);
    if (!linked.has(id)) await fs.unlink(path.join(dir,id)).catch(()=>{});
  }
}

function makeDoc(payload) {
  return new Promise((resolve,reject)=>{
    const proc=execFile(require('./asset-storage').python,
      ['-I','-B','-X','utf8',path.join(__dirname,'writing_export.py')],
      {encoding:'utf8',windowsHide:true,timeout:60000,maxBuffer:32768},(error,stdout)=>{
        if (error) return reject(new Error(error.killed?'文档生成超时，请分批导出。':'本地 Word 文档生成程序未能启动。'));
        try {
          const result=JSON.parse(stdout);
          if (!result.ok) reject(new Error(result.error || '生成失败。'));
          else resolve(result);
        } catch {reject(new Error('生成文档失败，请核对保存位置。'));}
      });
    proc.stdin.on('error',()=>{});
    proc.stdin.end(JSON.stringify(payload),'utf8');
  });
}

async function exportDocument(event, info) {
  try {
    checkSender(event);
    if (!Array.isArray(info?.blocks) || !info.blocks.length || info.blocks.length>50000) throw new Error('内容为空或过长，请调整后导出。');
    const blocks=info.blocks.map(b=>{
      if (b.kind==='image') {
        if (typeof b.id!=='string' || !safeId.test(b.id)) throw new Error('实验图片编号无效。');
        return {kind:'image',id:b.id};
      }
      const kind=['title','heading','p','muted','before','after'].includes(b.kind)?b.kind:'p';
      return {kind,text:String(b.text??'')};
    });
    if (JSON.stringify(blocks).length>4500000) throw new Error('内容过长，请按章节导出。');
    const name=String(info.suggestedName||info.title||'科研工作台').replace(/\.docx$/i,'')
      .replace(/[\u0000-\u001f<>:"/\\|?*]+/g,'_').slice(0,100).trim().replace(/[. ]+$/,'');
    const result=await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender),{
      title:'导出 Word 文档',defaultPath:(name||'科研工作台')+'.docx',
      filters:[{name:'Word 文档',extensions:['docx']}],properties:['showOverwriteConfirmation']
    });
    if (result.canceled || !result.filePath) return {ok:false,canceled:true};
    checkSender(event);
    const output=result.filePath;
    if (!/\.docx$/i.test(output)) throw new Error('请使用 .docx 扩展名。');
    const {isSelected}=require('./manuscript-service');
    const canonical=await fs.realpath(output).catch(error=>{
      if (error.code==='ENOENT') return output;
      throw error;
    });
    if (isSelected(event.sender,output) || isSelected(event.sender,canonical))
      throw new Error('这是已经选中的论文原稿，请使用其他文件名，以免覆盖。');
    const directory=blocks.some(b=>b.kind==='image') ? await imageFolder() : null;
    return await makeDoc({blocks,output,directory,title:String(info.title||name).slice(0,300)});
  } catch (error) {
    return {ok:false,canceled:false,error:error.message || '导出失败，请重试。'};
  }
}
function register(ipcMain) {
  ipcMain.handle('writing:pickImages',pickImages);
  ipcMain.handle('writing:finishImages',finishImages);
  ipcMain.handle('writing:image',image);
  ipcMain.handle('writing:exportDocument',exportDocument);
}
module.exports={register};
