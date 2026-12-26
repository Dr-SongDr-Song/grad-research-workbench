'use strict';

/**
 * 本地数据存储层
 * 每个数据域一个 JSON 文件，保存在 Electron userData/data 目录下，
 * 全部数据严格本地存储。写入采用「临时文件 + 原子重命名」，避免损坏。
 */
const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const assets = require('./asset-storage');

const DOMAINS = ['recycleBin', 'workspaceState', 'figurePlots', 'figureLayouts', 'originStyles', 'experiments', 'revisions', 'tasks', 'projects', 'literature', 'inspirations', 'treasures', 'treasureFolders', 'reports', 'githubSubs', 'agentTasks', 'activity', 'settings', 'timeLogs', 'dailyPlans', 'dailyTemplates', 'weeklyTemplates', 'fitnessPlans', 'fitnessLogs', 'assistantSessions', 'assistantMessages', 'litCollections', 'litRelations', 'achievements', 'honorGoals', 'pmProjects', 'pmFiles', 'monthlyFinances', 'dailyFinances', 'submissions', 'graduation'];

const memoryCache = {};
let dirCache = null;

/* 写入订阅：只通知主进程内部服务（如提醒引擎），不改动任何数据结构与写入流程 */
const writeListeners = new Set();

function onWrite(fn) {
  if (typeof fn === 'function') writeListeners.add(fn);
  return () => writeListeners.delete(fn);
}

function emitWrite(domain, action, record) {
  if (!writeListeners.size) return;
  writeListeners.forEach((fn) => {
    try { fn(domain, action, record); } catch (e) { /* 订阅者异常不得影响写入 */ }
  });
}

/** 自定义数据目录指针文件：写在 userData 下，切换后重启依然生效 */
function pointerPath() {
  return path.join(app.getPath('userData'), 'data-dir.txt');
}

function defaultDataDir() {
  const dir = path.join(app.getPath('userData'), 'data');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** 当前数据目录：优先使用用户指定的独立文件夹，否则回落到默认 userData/data */
function dataDir() {
  if (dirCache) return dirCache;
  try {
    const custom = fs.readFileSync(pointerPath(), 'utf-8').trim();
    if (custom && fs.existsSync(custom) && fs.statSync(custom).isDirectory()) {
      dirCache = custom;
      return dirCache;
    }
  } catch (e) { /* 指针缺失或损坏时回落到默认目录 */ }
  dirCache = defaultDataDir();
  return dirCache;
}

function clearCache() {
  Object.keys(memoryCache).forEach((k) => delete memoryCache[k]);
  dirCache = null;
}

function fileFor(domain) {
  return path.join(dataDir(), `${domain}.json`);
}

function ensureDomain(domain) {
  if (!DOMAINS.includes(domain)) throw new Error(`未知数据域: ${domain}`);
}

function load(domain) {
  ensureDomain(domain);
  if (memoryCache[domain]) return memoryCache[domain];
  const fp = fileFor(domain);
  let data = [];
  let raw;
  try {
    raw = fs.readFileSync(fp, 'utf-8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error(`无法读取 ${domain}.json，请检查目录权限或磁盘状态。`);
  }
  if (raw !== undefined) {
    try {
      data = JSON.parse(raw.replace(/^\uFEFF/, ''));
      if (!Array.isArray(data)) throw new Error('invalid collection');
    } catch {
      // 读失败时不能在内存中伪装为空集合，否则下一次新增会覆盖原文件。
      try { fs.copyFileSync(fp, fp+'.corrupt.bak', fs.constants.COPYFILE_EXCL); } catch {}
      throw new Error(`${domain}.json 内容异常，已暂停读写该文件。请检查数据目录或从备份还原。`);
    }
  }
  memoryCache[domain] = data;
  return data;
}

function persist(domain, data) {
  const fp = fileFor(domain);
  const tmp = `${fp}.${process.pid}.${crypto.randomUUID().slice(0, 8)}.tmp`;
  try {
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmp, fp);
  } finally {
    if (fs.existsSync(tmp)) {
      try { fs.unlinkSync(tmp); } catch (e) { /* 忽略清理失败 */ }
    }
  }
}

function newId() {
  return crypto.randomUUID();
}

/* ---------------- 通用 CRUD ---------------- */

function list(domain) {
  return load(domain);
}

function get(domain, id) {
  return load(domain).find((x) => x.id === id) || null;
}

function create(domain, record) {
  const listRef = load(domain);
  const item = { id: newId(), createdAt: new Date().toISOString(), ...record };
  persist(domain, [...listRef, item]);
  listRef.push(item);
  emitWrite(domain, 'create', item);
  return item;
}

// 先提交磁盘再发布内存变更，失败时保留原集合及引用。expected 仅用于校验编辑过的字段。
function update(domain, id, patch, expected) {
  const listRef = load(domain);
  const idx = listRef.findIndex(x => x.id === id);
  if (idx < 0) return null;
  const current = listRef[idx];
  if (expected && typeof expected === 'object' &&
      Object.keys(expected).some(key => (current[key] ?? null) !== (expected[key] ?? null))) {
    throw new Error('这条记录刚刚发生变化，请核对最新内容后再保存。');
  }
  const item = { ...current, ...patch, updatedAt: new Date().toISOString() };
  const next = listRef.slice();
  next[idx] = item;
  persist(domain, next);
  listRef[idx] = item;
  emitWrite(domain, 'update', item);
  return item;
}

// Commit the bin and live collections under one synchronous main-process operation.
// If a disk write fails, repair already-written files before publishing any cache changes.
function commitBin(changes, action, domain, id) {
  const done=[];
  try {
    for (const [d,rows] of Object.entries(changes)) {
      const original=load(d);
      persist(d,rows);
      done.push([d,original,rows]);
    }
  } catch(error) {
    let failed=false;
    for(const [d,original] of done.reverse()) {
      try { persist(d,original); } catch { failed=true; }
    }
    if (failed) {
      clearCache();
      throw new Error('回收站写入中断，请检查磁盘和现有副本。'+error.message);
    }
    throw error;
  }
  for(const [,items,rows] of done) {
    items.length=rows.length;
    for(let i=0;i<rows.length;i++) items[i]=rows[i];
  }
  for(const [d] of done) emitWrite(d,d===domain?action:'batch',d===domain&&id?{id}:null);
}

const bin=require('../renderer/js/recycle-core').create({read:load,commit:commitBin,uuid:newId});
function remove(domain,id,expected) {
  return bin.remove(domain,id,expected);
}

// A star may arrive while the collection is being edited. Merge on the main
// process's current list, preserving the user's categories, notes and links.
function syncTreasureStars(added, removed) {
  const domain = 'treasures', rows = load(domain);
  const pending = new Map(added.map(row => [row.galleryId, row]));
  const now = new Date().toISOString();
  let changed = false;
  const next = rows.map(row => {
    if (!row.galleryId) return row;
    const add = pending.delete(row.galleryId);
    if (!add && removed !== '*' && removed !== row.galleryId) return row;
    if (add === !!row.starredAt) return row;
    changed = true;
    return { ...row, starredAt: add ? now : '' };
  });
  const fresh = [...pending.values()].map(r => ({ ...r, id:newId(), createdAt:now, starredAt:now }));
  if (changed || fresh.length) {
    const items = fresh.concat(next);
    persist(domain, items);
    memoryCache[domain] = items;
    emitWrite(domain,'batch',fresh);
  }
  return load(domain).filter(r=>r.galleryId && r.starredAt)
    .sort((a,b)=>b.starredAt.localeCompare(a.starredAt)).map(r=>r.galleryId);
}

function batchCreate(domain, records) {
  const listRef = load(domain);
  const created = (records || []).map(r => ({ id:newId(), createdAt:new Date().toISOString(), ...r }));
  if (created.length) {
    persist(domain, listRef.concat(created));
    for (const record of created) listRef.push(record);
    emitWrite(domain, 'batch', created);
  }
  return created;
}

// Build from the current cache under one IPC request. Persist once per changed file.
function importZotero(input) {
  const plan = require('../renderer/js/zotero-import');
  const local = load('literature'), folders = load('litCollections');
  const result = plan(local, folders, input, newId);
  const papersChanged = result.counts.imported + result.counts.updated;
  if (result.foldersChanged) persist('litCollections', result.folders);
  try {
    if (papersChanged) persist('literature', result.rows);
  } catch (error) {
    if (result.foldersChanged) {
      try { persist('litCollections', folders); }
      catch (rollbackError) {
        clearCache();
        throw new Error('文献未写入，分类回退失败，请确认磁盘可用空间。' + rollbackError.message);
      }
    }
    throw error;
  }
  const replace = (target, rows) => {
    for (let i = 0; i < rows.length; i++) target[i] = rows[i];
  };
  if (result.foldersChanged) replace(folders, result.folders);
  if (papersChanged) replace(local, result.rows);
  if (result.foldersChanged) emitWrite('litCollections', 'batch', result.folders);
  if (papersChanged) emitWrite('literature', 'batch', result.rows);
  return result.counts;
}

function upsertBy(domain, keyField, record) {
  const key = record[keyField];
  const old = key === undefined || key === null || key === '' ? null : load(domain).find(x => x[keyField] === key);
  if (old) return { item: update(domain, old.id, record), created:false };
  return { item:create(domain, record), created:true };
}

/* ---------------- 设置 ---------------- */

function getSettings() {
  const s = load('settings');
  if (!s || s.length === 0) return {};
  return s[0];
}

function saveSettings(patch) {
  const listRef = load('settings');
  const next = { id:'settings', ...listRef[0], ...patch };
  persist('settings', [next, ...listRef.slice(1)]);
  listRef[0] = next;
  emitWrite('settings','update',null);
  return listRef[0];
}

/* ---------------- 数据目录工具 ---------------- */

function getDataDirPath() {
  return dataDir();
}

/* ---------------- 成果证明材料（随数据文件夹一起复制 / 还原） ---------------- */

const ATTACH_DIR = 'achievements-files';

function attachmentDir() {
  const dir = path.join(dataDir(), ATTACH_DIR);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function safeAttachmentRel(stored) {
  const rel = String(stored || '');
  if (!rel.startsWith(`${ATTACH_DIR}/`) || rel.includes('..') || rel.includes('\\')) {
    throw new Error('无效的附件路径');
  }
  return rel;
}

/** 把外部文件复制进数据目录，返回可随数据文件夹迁移的相对路径记录 */
function addAttachmentFiles(filePaths) {
  const paths = (filePaths || []).map((p) => String(p || '')).filter((p) => fs.existsSync(p) && fs.statSync(p).isFile());
  for (const p of paths) {
    if (fs.statSync(p).size > 50 * 1024 * 1024) throw new Error(`${path.basename(p)} 超过 50MB，请先压缩后再上传`);
  }
  const dir = attachmentDir();
  return paths.map((p) => {
    const name = path.basename(p);
    const ext = path.extname(name).toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 12);
    const filename = `${crypto.randomUUID()}${ext}`;
    fs.copyFileSync(p, path.join(dir, filename));
    return { name, stored: `${ATTACH_DIR}/${filename}`, size: fs.statSync(p).size, addedAt: new Date().toISOString() };
  });
}

function removeAttachment(stored) {
  const rel=safeAttachmentRel(stored);
  const uses=record=>record?.files?.some(f=>f.stored===rel);
  if(load('achievements').some(uses)||load('recycleBin').some(t=>t.domain==='achievements'&&
      (t.item?.stored===rel||t.rows?.some(row=>uses(row.value))))) {
    throw new Error('该附件仍在个人成果或回收站中使用，已保留文件。');
  }
  const fp = path.join(dataDir(), rel);
  if (fs.existsSync(fp) && fs.statSync(fp).isFile()) fs.unlinkSync(fp);
  return true;
}

function attachmentPath(stored) {
  return path.join(dataDir(), safeAttachmentRel(stored));
}

/** 复制附件目录（平铺文件）；replace=true 时先清空目标，保证还原结果与副本一致 */
function copyFileDirectory(srcRoot, destRoot, name, replace) {
  const src = path.join(srcRoot, name);
  const dest = path.join(destRoot, name);
  const clearDest = () => {
    if (!fs.existsSync(dest)) return;
    fs.readdirSync(dest).forEach((f) => {
      const fp = path.join(dest, f);
      if (fs.statSync(fp).isFile()) fs.unlinkSync(fp);
    });
  };
  if (!fs.existsSync(src)) { if (replace) clearDest(); return 0; }
  fs.mkdirSync(dest, { recursive: true });
  if (replace) clearDest();
  let count = 0;
  fs.readdirSync(src).forEach((f) => {
    const fp = path.join(src, f);
    if (!fs.statSync(fp).isFile()) return;
    fs.copyFileSync(fp, path.join(dest, f));
    count += 1;
  });
  return count;
}

function syncPowerMonitorPointer(dir) {
  try {
    const base = path.join(process.env.LOCALAPPDATA || '', 'WorkbenchPower');
    const target = path.join(dir || dataDir(), 'power-monitor');
    fs.mkdirSync(target, { recursive: true });
    if (fs.existsSync(base)) {
      fs.writeFileSync(path.join(base, 'data-dir.txt'), target, 'utf-8');
    }
  } catch (e) { /* 忽略采集器指针同步异常 */ }
}

function copyAttachments(srcRoot, destRoot, { replace = true } = {}) {
  const attachments = copyFileDirectory(srcRoot, destRoot, ATTACH_DIR, replace);
  copyFileDirectory(srcRoot, destRoot, 'experiment-images', replace);
  copyFileDirectory(srcRoot, destRoot, 'treasure-files', replace);
  copyFileDirectory(srcRoot, destRoot, 'project-versions', replace);
  copyFileDirectory(srcRoot, destRoot, 'power-monitor', replace);
  return attachments;
}

function backupAll(protect = '') {
  const dir = dataDir();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 23) + '-' + newId().slice(0, 8);
  const backupDir = path.join(app.getPath('userData'), 'backups', `backup-${stamp}`);
  fs.mkdirSync(backupDir, { recursive: true });
  DOMAINS.forEach((d) => {
    const fp = fileFor(d);
    if (fs.existsSync(fp)) fs.copyFileSync(fp, path.join(backupDir, `${d}.json`));
  });
  copyAttachments(dir, backupDir, { replace: false });
  assets.copyBetween(dir, backupDir);
  writeBackupInventory(backupDir);
  // Manual and pre-restore copies are retained. Only the dedicated auto-backups worker rotates its own copies.
  return backupDir;
}

/**
 * 切换数据目录到用户指定的独立文件夹。
 * - 空文件夹：把现有数据整体迁移（复制）过去；
 * - 已有数据文件的文件夹：直接挂载（相当于把拷回来的文件夹接回来用）。
 * 原目录数据一律保留，不删除；指针写入 userData，重启后仍生效。
 */
function sameOrInside(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith('..'+path.sep) && !path.isAbsolute(rel));
}

// The inventory is only required for newly generated backups. Older folders stay readable.
function backupInventory(dir) {
  const files = {};
  for (const d of DOMAINS) {
    const relative = d + '.json', fp = path.join(dir, relative);
    if (fs.existsSync(fp)) files[relative] = fs.statSync(fp).size;
  }
  for (const name of [ATTACH_DIR, 'treasure-files', 'experiment-images', 'project-versions', 'power-monitor']) {
    const folder = path.join(dir, name);
    if (!fs.existsSync(folder)) continue;
    for (const f of fs.readdirSync(folder, { withFileTypes: true })) {
      if (f.isFile()) files[name + '/' + f.name] = fs.statSync(path.join(folder, f.name)).size;
    }
  }
  return files;
}

function writeBackupInventory(dir) {
  const manifest = { app: 'grad-research-workbench', kind: 'automatic', version: app.getVersion(),
    exportedAt: new Date().toISOString(), domains: DOMAINS, sizes: backupInventory(dir) };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
}

function checkBackupInventory(dir) {
  const file = path.join(dir, 'manifest.json');
  if(/^auto-\d{8}-\d{9}-[0-9a-f]{16}$/.test(path.basename(dir))){
    if(!fs.existsSync(file)||!path.basename(dir).endsWith('-'+crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0,16))) {
      throw new Error('自动副本的校验清单缺失或有变化。未修改当前数据。');
    }
  }
  if (!fs.existsSync(file)) return;
  let info;
  try { info = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); }
  catch { throw new Error('副本清单不完整，未修改当前数据。'); }
  if (info?.app !== 'grad-research-workbench' || !info.sizes) return;
  const files = backupInventory(dir);
  const missing = Object.entries(info.sizes).find(([name]) => !Object.hasOwn(files, name));
  if (missing) throw new Error(`副本不完整，缺少 ${missing[0]}。未修改当前数据。`);
  // A writable exported folder may have been used as live data and subsequently modified.
  // Only immutable automatic backups are checked for truncation by byte count.
  if (info.kind === 'automatic') {
    if (info.automatic?.hashes) {
      const all={...info.sizes,...info.assetSizes,...info.profileSizes};
      const hashes=info.automatic.hashes;
      const incomplete=()=>{throw new Error('自动副本校验失败，请选择其他完整副本。未修改当前数据。');};
      if(Object.keys(all).length!==Object.keys(hashes).length) incomplete();
      const buf=Buffer.alloc(1024*1024);
      for (const [key,size] of Object.entries(all)) {
        if(!Object.hasOwn(files,key)&&!/^asset-center\/[a-zA-Z0-9_.-]+$/.test(key)&&!/^profile-settings\/(site-sync|pet-pos|reminder-state)\.json$/.test(key)) incomplete();
        if(key.split('/').some(p=>!p||p==='.'||p==='..'||/[\\:]/.test(p))) incomplete();
        const fp=path.join(dir,key);
        if (!fs.existsSync(fp)||fs.lstatSync(path.dirname(fp)).isSymbolicLink()) incomplete();
        const stat=fs.lstatSync(fp);
        if(!stat.isFile()||stat.size!==size) incomplete();
        const fd=fs.openSync(fp,'r');
        const hash=crypto.createHash('sha256');
        try {
          let n;
          while ((n=fs.readSync(fd,buf,0,buf.length,null))) hash.update(buf.subarray(0,n));
        } finally {fs.closeSync(fd);}
        if(hash.digest('hex')!==hashes[key]) incomplete();
      }
      if(Object.keys(files).some(k=>!Object.hasOwn(all,k))) incomplete();
    }
    const bad = Object.entries(info.sizes).find(([name, size]) => files[name] !== size);
    if (bad) throw new Error(`自动备份文件 ${bad[0]} 大小发生变化，请检查副本。未修改当前数据。`);
  }
}

function validateCollections(dir, domains) {
  for (const d of domains) {
    const file = path.join(dir, d+'.json');
    try {
      const data = JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/, ''));
      if (!Array.isArray(data)) throw new Error('array');
    } catch {
      throw new Error(`${d}.json 不完整或格式错误，未修改当前数据。`);
    }
  }
}

function setDataDir(targetDir) {
  const dir = path.resolve(String(targetDir || ''));
  if (!dir || dir === path.resolve('')) throw new Error('无效的文件夹路径');
  fs.mkdirSync(dir, { recursive: true });
  const cur = dataDir();
  if (path.relative(fs.realpathSync(cur), fs.realpathSync(dir)) !== '') {
    validateCollections(dir, DOMAINS.filter(d => fs.existsSync(path.join(dir, d+'.json'))));
    const hasData = fs.existsSync(path.join(dir, 'treasure-files')) || fs.existsSync(path.join(dir, 'experiment-images')) || DOMAINS.some((d) => fs.existsSync(path.join(dir, `${d}.json`))) ||
      fs.existsSync(path.join(assets.rootFor(dir), 'asset-history.sqlite'));
    let mode = 'mount';
    if (!hasData) {
      DOMAINS.forEach((d) => {
        const src = path.join(cur, `${d}.json`);
        if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dir, `${d}.json`));
      });
      copyAttachments(cur, dir, { replace: false });
      assets.copyBetween(cur, dir);
      mode = 'migrate';
    }
    const tmp = pointerPath() + '.' + newId() + '.tmp';
    try {
      fs.writeFileSync(tmp, dir, 'utf8');
      fs.renameSync(tmp, pointerPath());
    } finally {
      try { fs.unlinkSync(tmp); } catch {}
    }
    clearCache();
    syncPowerMonitorPointer(dir);
    return { dir, mode };
  }
  return { dir, mode: 'unchanged' };
}

/** 切回默认的 userData/data 目录（自定义文件夹内的数据仍保留） */
function resetDataDir() {
  try { fs.unlinkSync(pointerPath()); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  clearCache();
  const d = dataDir();
  syncPowerMonitorPointer(d);
  return d;
}

/** 把当前数据完整复制成一个可拷走、可拷回的独立文件夹 */
function copyToFolder(targetDir) {
  const dir = path.resolve(String(targetDir || ''));
  const src = dataDir();
  if (!targetDir) throw new Error('请选择副本文件夹');
  fs.mkdirSync(dir, { recursive: true });
  if (!path.relative(fs.realpathSync(src), fs.realpathSync(dir))) throw new Error('目标文件夹就是当前数据目录，无需复制');
  let files = 0;
  DOMAINS.forEach((d) => {
    const fp = path.join(src, `${d}.json`);
    if (fs.existsSync(fp)) { fs.copyFileSync(fp, path.join(dir, `${d}.json`)); files += 1; }
  });
  const attachments = copyAttachments(src, dir, { replace: false });
  assets.copyBetween(src, dir);
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({
    app: 'grad-research-workbench',
    version: app.getVersion(),
    exportedAt: new Date().toISOString(),
    domains: DOMAINS,
    sizes: backupInventory(dir),
    attachments
  }, null, 2), 'utf-8');
  return { dir, files, attachments };
}

/**
 * 从独立文件夹全量还原：先自动备份当前数据，再用文件夹里的 json 覆盖当前数据目录。
 * 文件夹里没有的域会清空，保证还原结果与备份时一致。
 */
function restoreFromFolder(sourceDir) {
  const dir = path.resolve(String(sourceDir || ''));
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new Error('所选文件夹不存在');
  const dest = dataDir();
  if (!path.relative(fs.realpathSync(dest), fs.realpathSync(dir))) throw new Error('不能从当前数据目录还原到自身');
  const found = DOMAINS.filter((d) => fs.existsSync(path.join(dir, `${d}.json`)));
  if (!found.length) throw new Error('该文件夹里没有找到可还原的数据文件');
  // 写入前先全部校验，避免还原到一半才发现文件损坏
  validateCollections(dir, found);
  checkBackupInventory(dir);
  const sourceRoot = fs.realpathSync(dir), destRoot = fs.realpathSync(dest);
  const folders = [ATTACH_DIR, 'treasure-files', 'experiment-images', 'project-versions', 'power-monitor', 'asset-center'];
  for (const folder of folders) {
    if (sameOrInside(path.join(sourceRoot, folder), destRoot) || sameOrInside(path.join(destRoot, folder), sourceRoot)) {
      throw new Error('不能从当前正在使用的资料子目录还原。请先将副本放在独立目录。');
    }
    for (const root of [sourceRoot, destRoot]) {
      const fp = path.join(root, folder);
      if (fs.existsSync(fp) && (fs.lstatSync(fp).isSymbolicLink() || !fs.statSync(fp).isDirectory())) {
        throw new Error(`${folder} 不是独立的资料目录，请检查文件夹后重试。`);
      }
    }
  }
  const backupDir = backupAll(dir);
  const scratch = fs.mkdtempSync(path.join(destRoot, '.workbench-restore-'));
  const incoming = path.join(scratch, 'incoming'), old = path.join(scratch, 'previous');
  const undo = [];
  let preserve = false;
  try {
    fs.mkdirSync(incoming);
    fs.mkdirSync(old);
    for (const d of found) {
      const fp = d + '.json';
      fs.copyFileSync(path.join(sourceRoot, fp), path.join(incoming, fp));
    }
    validateCollections(incoming, found);
    const attachments = copyAttachments(sourceRoot, incoming, { replace: false });
    // No destination file changes until all incoming files have been copied successfully.
    const previous = backupInventory(destRoot), next = backupInventory(incoming);
    for (const name of new Set([...Object.keys(previous), ...Object.keys(next)])) {
      const target = path.join(destRoot, name);
      const staged = path.join(incoming, name), original = path.join(old, name);
      const had = Object.hasOwn(previous, name), has = Object.hasOwn(next, name);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      if (had) {
        fs.mkdirSync(path.dirname(original), { recursive: true });
        fs.renameSync(target, original);
      }
      const entry = { target, staged, original, had, installed: false };
      undo.push(entry);
      if (has) {
        fs.renameSync(staged, target);
        entry.installed = true;
      }
    }
    // The asset handler stages its own SQLite backup and directory swap. Run it last.
    assets.copyBetween(dir, dest);
    return { dir, restored: found.length, backupDir, attachments };
  } catch (error) {
    for (const entry of undo.reverse()) {
      try {
        if (entry.had) fs.renameSync(entry.original, entry.target);
        else if (entry.installed) fs.renameSync(entry.target, entry.staged);
      } catch { preserve = true; }
    }
    const status = preserve ? `个别文件无法回退。保留的现场目录为 ${scratch}。` : '本地文档与附件已回退。';
    throw new Error(`还原未完成。${status}原数据备份在 ${backupDir}。${error.message}`);
  } finally {
    clearCache();
    if (!preserve && path.dirname(scratch) === destRoot && path.basename(scratch).startsWith('.workbench-restore-')) {
      try { fs.rmSync(scratch, { recursive: true, force: true }); } catch { /* 文件被占用时保留临时目录 */ }
    }
  }
}

/* ---------------- 统计（看板用） ---------------- */

function localDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function taskStats() {
  const tasks = load('tasks');
  const today = localDateKey();
  const stats = {
    total: tasks.length,
    todo: 0, doing: 0, done: 0,
    doneToday: 0,
    overdue: 0,
    byPriority: { high: 0, medium: 0, low: 0 },
    last7Days: []
  };
  const dayMap = {};
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const key = localDateKey(d);
    dayMap[key] = { date: key, done: 0, created: 0 };
  }
  tasks.forEach((t) => {
    stats[t.status] = (stats[t.status] || 0) + 1;
    stats.byPriority[t.priority] = (stats.byPriority[t.priority] || 0) + 1;
    if (t.dueDate && t.dueDate < today && t.status !== 'done') stats.overdue += 1;
    const doneDate = t.completedAt ? localDateKey(new Date(t.completedAt)) : '';
    if (t.status === 'done' && doneDate === today) stats.doneToday += 1;
    const createdKey = t.createdAt ? localDateKey(new Date(t.createdAt)) : '';
    if (dayMap[createdKey]) dayMap[createdKey].created += 1;
    if (dayMap[doneDate] && t.status === 'done') dayMap[doneDate].done += 1;
  });
  stats.last7Days = Object.keys(dayMap).sort().map((k) => dayMap[k]);
  stats.doneRate = stats.total ? Math.round((stats.done / stats.total) * 100) : 0;
  return stats;
}

module.exports = {
  DOMAINS,
  onWrite,
  notifySync(domain) { ensureDomain(domain); emitWrite(domain,'sync',null); },
  list, get, create, update, remove, bin, syncTreasureStars, batchCreate, importZotero, upsertBy,
  getSettings, saveSettings,
  getDataDirPath, backupAll,
  setDataDir, resetDataDir, copyToFolder, restoreFromFolder,
  addAttachmentFiles, removeAttachment, attachmentPath,
  taskStats,
  dataDir,
  syncPowerMonitorPointer
};
