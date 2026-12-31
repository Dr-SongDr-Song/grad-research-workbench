'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');

function read(file) {
  try {
    const value = JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
    throw new Error('设置文件格式错误');
  } catch (e) {
    if (e.code === 'ENOENT') return {};
    throw e;
  }
}
function write(file, value) {
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const tmp = file + '.workbench-' + process.pid;
  fs.writeFileSync(tmp,JSON.stringify(value),'utf8');
  try { fs.renameSync(tmp,file); }
  catch (e) { try { fs.unlinkSync(tmp); } catch {} throw e; }
}
function create(app, onExit) {
  const dir = path.join(app.getPath('userData'),'DeskStacks');
  const exe = path.join(__dirname,'DeskStacks.exe');
  const prefs = path.join(dir,'integration.json');
  const settings = path.join(dir,'settings.json');
  const output = path.join(dir,'workbench.json');
  const config = read(prefs);
  let enabled = false, visible = config.visible === true, child = null, closing = false;
  const available = () => process.platform === 'win32' && fs.existsSync(exe);
  function state() {
    const p = read(settings);
    const transparency = Number.isFinite(p.GlassV2) && p.GlassV2 >= 0 ? p.GlassV2
      : Number.isFinite(p.Glass) ? 100-p.Glass : 42;
    return {available:available(),enabled,visible,liquid:p.Liquid !== false,
      transparency:Math.max(0,Math.min(100,transparency)),edge:p.GlassEdge ?? 1};
  }
  function launch(arg) {
    if (!available()) throw new Error('未找到桌面叠放组件，请使用完整 Windows 便携包。');
    return new Promise((resolve,reject) => {
      const proc = spawn(exe,[arg],{
        windowsHide:true,stdio:'ignore',cwd:path.dirname(exe),
        env:{...process.env,WORKBENCH_DESKTOP_DIR:dir}
      });
      proc.once('error',reject);
      proc.once('spawn',() => {
        if (arg === '--login') {
          child = proc;
          proc.once('exit',() => {
            if (child !== proc || closing) return;
            child = null;
            enabled = false;
            try { persist(); hideFeed(); } catch (e) { console.warn('[desktop]',e.message); }
            onExit();
          });
        }
        proc.unref();
        resolve();
      });
    });
  }
  function persist() { write(prefs,{enabled,visible}); }
  function hideFeed() { write(output,{visible:false,tasks:[],metrics:[],options:[]}); }
  async function apply(patch) {
    if (!patch || typeof patch !== 'object') throw new TypeError('桌面设置无效');
    const p = read(settings);
    let changed = false;
    if (Number.isFinite(patch.transparency)) {
      p.GlassV2 = Math.max(0,Math.min(100,Math.round(patch.transparency)));
      p.Glass = 100-p.GlassV2;
      changed = true;
    }
    if (typeof patch.liquid === 'boolean') { p.Liquid = patch.liquid; changed = true; }
    if ([0,1,2].includes(patch.edge)) { p.GlassEdge = patch.edge; changed = true; }
    if (changed) write(settings,p);
    if (typeof patch.visible === 'boolean' && patch.visible !== visible) {
      if (!patch.visible && enabled) hideFeed();
      visible = patch.visible;
    }
    if (patch.enabled === true && !enabled) {
      hideFeed();
      await launch('--login');
      enabled = true;
    } else if (patch.enabled === false && enabled) {
      await launch('--quit');
      child = null;
      enabled = false;
      hideFeed();
    }
    persist();
  }
  return {
    state,apply,
    restore:async () => { if (config.enabled === true && available()) await apply({enabled:true}); },
    manage:async () => {
      if (!enabled) throw new Error('请先启用桌面叠放。');
      await launch('--manage');
    },
    active:() => enabled && visible && !closing,
    publish:feed => { if (enabled && visible && !closing) write(output,feed); },
    close() {
      closing = true;
      if (!enabled) return;
      launch('--quit').catch(e => console.warn('[desktop]',e.message));
      try { hideFeed(); } catch (e) { console.warn('[desktop]',e.message); }
    }
  };
}
module.exports = {create, read, write};
