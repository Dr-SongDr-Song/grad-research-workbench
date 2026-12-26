'use strict';
// Only figure IDs cross the iframe boundary. Resolve titles and publisher URLs
// from the bundled index, never from a page-provided URL or file path.
const fs = require('fs');
const path = require('path');
const {nativeImage, net, shell} = require('electron');
const store = require('./store');
const crypto = require('crypto');
const MAX_FILE = 50 * 1024 * 1024;
const MAX_IMAGE = 12 * 1024 * 1024;
const imageExt = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp']);
const allowed = new Set([...imageExt, 'pdf','doc','docx','ppt','pptx','xls','xlsx','csv','tsv','txt','md','tex','bib','ris','opju','opj','zip','tiff','tif','eps','ai','psd','svg','py','m','r','json']);
const publishers = new Set(['media.springernature.com','ars.els-cdn.com','pmc-oa-opendata.s3.amazonaws.com']);
const labels = {'graphical-abstract':'摘要附图',mechanism:'机理图',pipeline:'流程图',multipanel:'组图排版',characterization:'表征图'};
const requests = new Map();
let data;
async function index() {
  if (!data) data = (async () => {
    const figures = new Map();
    for (const name of ['figures','result_figures']) {
      const file = path.join(__dirname,'..','cns-gallery','data',name+'.json');
      const records = JSON.parse(await fs.promises.readFile(file,'utf8')).figures;
      for (const fig of records) {
        const {id,title,journal_short,doi,image,figure_label,pattern} = fig;
        figures.set(id,{id,title,journal:journal_short,doi,image,figure_label,
          sub:name==='result_figures' ? '实验结果图' : labels[pattern] || '其他'});
      }
    }
    return figures;
  })().catch(error => { data=null; throw error; });
  return data;
}
function folder(dir) {
  const target = path.join(dir,'treasure-files');
  fs.mkdirSync(target,{recursive:true});
  if (fs.lstatSync(target).isSymbolicLink()) throw new Error('收藏附件目录不可用。');
  return target;
}
function filePath(dir,record) {
  const name = record.file?.stored;
  if (!/^[a-f0-9-]{36}\.[a-z0-9]{1,6}$/.test(name || '')) throw new Error('无效的收藏文件。');
  const file = path.join(folder(dir),name);
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.size>MAX_FILE) throw new Error('无法读取收藏文件。');
  return file;
}
function addFile(bytes,name,details) {
  const ext = path.extname(String(name)).slice(1).toLowerCase();
  if (!allowed.has(ext)) throw new Error('暂不支持这种文件，请使用图片、文档、数据或常用科研文件。');
  if (!(bytes instanceof Uint8Array) || !bytes.byteLength || bytes.byteLength>MAX_FILE)
    throw new Error('请添加小于等于 50 MB 的非空文件。');
  const file = {name:String(name).slice(0,256),size:bytes.length,stored:crypto.randomUUID()+'.'+ext,image:imageExt.has(ext)};
  const dest = path.join(folder(store.dataDir()),file.stored);
  const {title,note,category,sub,projectKey,url,tags,liked} = details;
  try {
    fs.writeFileSync(dest,bytes,{flag:'wx'});
    return store.create('treasures',{title,note,category,sub,projectKey,url,tags,liked,file});
  } catch (error) {
    if (error.code!=='EEXIST') { try { fs.unlinkSync(dest); } catch {} }
    throw error;
  }
}
async function sync(change={}) {
  const dir = store.dataDir();
  const ids = Array.isArray(change.ids) ? [...new Set(change.ids)] : [];
  const additions = [];
  if (ids.length) {
    const figures = await index();
    for (const id of ids) {
      const f = figures.get(id);
      if (!f) continue;
      additions.push({galleryId:id, title:f.title,category:'art',sub:f.sub,
        journal:f.journal, figure:f.figure_label, url:f.doi ? 'https://doi.org/'+f.doi : ''});
    }
    if (!additions.length && !change.init) throw new Error('当前图库索引中找不到这张图。');
  }
  if (dir!==store.dataDir()) throw new Error('数据目录已切换，请重新打开图库。');
  const starred = store.syncTreasureStars(additions, change.remove);
  // Cache a new star's display image when available. Never crawl the gallery on import.
  if (!change.init && additions.length===1) {
    const row=store.list('treasures').find(r=>r.galleryId===additions[0].galleryId);
    if(row) cachedImage(dir,row).catch(()=>{});
  }
  return starred;
}
async function fetchPreview(dir, record, target) {
  const entry = (await index()).get(record.galleryId);
  if (!entry?.image) return null;
  const url = new URL(entry.image);
  if (url.protocol!=='https:' || url.port || !publishers.has(url.hostname)) return null;
  const response = await net.fetch(url.href, {credentials:'omit',redirect:'error',signal:AbortSignal.timeout(12000)});
  if (!response.ok || !/^image\/(png|jpeg|webp|gif|bmp)\b/i.test(response.headers.get('content-type')||'')
      || Number(response.headers.get('content-length'))>MAX_IMAGE) return null;
  const parts = [];
  let size=0;
  for await (const chunk of response.body) {
    size+=chunk.length;
    if (size>MAX_IMAGE) return null;
    parts.push(chunk);
  }
  const bytes = Buffer.concat(parts);
  if (!bytes.length || nativeImage.createFromBuffer(bytes).isEmpty()) return null;
  if (store.dataDir()===dir && store.get('treasures',record.id)?.galleryId===record.galleryId) {
    const tmp=path.join(dir,'.treasure-'+crypto.randomUUID()+'.tmp');
    try {
      fs.writeFileSync(tmp,bytes,{flag:'wx'});
      fs.renameSync(tmp,target);
    } finally { try { fs.unlinkSync(tmp); } catch {} }
  }
  return bytes;
}
async function cachedImage(dir,record) {
  if (!/^[a-f0-9-]{36}$/.test(record.id)) return null;
  const target=path.join(folder(dir),record.id+'.preview');
  if (fs.existsSync(target)) {
    const s=fs.lstatSync(target);
    if (!s.isFile() || s.size>MAX_IMAGE) return null;
    return fs.promises.readFile(target);
  }
  if (!requests.has(target)) {
    requests.set(target,fetchPreview(dir,record,target).finally(()=>requests.delete(target)));
  }
  return requests.get(target);
}
async function preview(id,full) {
  const dir = store.dataDir(), row=store.get('treasures',id);
  if (!row) return '';
  let bytes;
  if (row.galleryId) bytes = await cachedImage(dir,row);
  else if (row.file?.image) bytes = await fs.promises.readFile(filePath(dir,row));
  if (!bytes || dir!==store.dataDir()) return '';
  let img=nativeImage.createFromBuffer(bytes);
  if (img.isEmpty()) return '';
  const {width,height}=img.getSize(), limit=full ? 2400 : 540;
  if (Math.max(width,height)>limit) img=img.resize(width>=height?{width:limit}:{height:limit});
  return img.toDataURL();
}
function register(ipc) {
  function handle(name,fn) {
    ipc.handle('treasures:'+name,(event,...args)=>{
      if(event.senderFrame!==event.sender.mainFrame) throw new Error('仅工作台主窗口可访问收藏。');
      return fn(...args);
    });
  }
  handle('stars',sync);
  handle('preview',preview);
  handle('addFile',addFile);
  handle('reveal',id=>shell.showItemInFolder(filePath(store.dataDir(),store.get('treasures',id))));
}
module.exports = {register};
