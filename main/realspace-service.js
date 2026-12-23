'use strict';

/**
 * RealSpace 集成服务：按需启动本机 RealSpace FastAPI 后端（独立 .venv），
 * 为科研工作台内嵌页面提供本地 URL，并为第一人称漫游打开独立 Electron 窗口。
 * 不修改系统环境；退出科研工作台时终止子进程。
 */
const { app, BrowserWindow, shell, session } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const path = require('path');

const CONFIG_FILE = path.join(__dirname, '..', 'realspace-home.json');
const DEFAULT_HOME = path.join(app.getPath('home'), 'RealSpace');
const LOCAL_ORIGIN_RE = /^http:\/\/127\.0\.0\.1:\d+(\/|$)/;

let child = null;
let baseUrl = '';
let homeDir = '';
let logPath = '';
let starting = null;
let lastError = '';
const roamWindows = new Set();

function configuredHome() {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    if (raw && typeof raw.home === 'string' && raw.home.trim()) return path.resolve(__dirname, '..', raw.home.trim());
  } catch (e) { /* 使用默认 */ }
  return '';
}

function resolveHome() {
  const candidates = [
    process.env.REALSPACE_HOME,
    configuredHome(),
    path.resolve(__dirname, '../../../..', 'RealSpace'),
    DEFAULT_HOME
  ].filter(Boolean);
  for (const dir of candidates) {
    const resolved = path.resolve(dir);
    if (fs.existsSync(path.join(resolved, 'realspace', 'server.py')) && fs.existsSync(path.join(resolved, '.venv', 'Scripts', 'python.exe'))) {
      return resolved;
    }
  }
  return path.resolve(candidates[0] || DEFAULT_HOME);
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

function ping(url, timeout = 1500) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      if (res.statusCode !== 200) { res.resume(); resolve(false); return; }
      let body = '';
      res.setEncoding('utf8');
      res.on('error', () => resolve(false));
      res.on('data', chunk => { body += chunk; if (body.length > 8192) req.destroy(); });
      res.on('end', () => {
        try { const info = JSON.parse(body); resolve(info.ok === true && info.name === 'RealSpace'); }
        catch { resolve(false); }
      });
    });
    req.on('error', () => resolve(false));
    req.setTimeout(timeout, () => { req.destroy(); resolve(false); });
  });
}

async function waitHealthy(origin, timeoutMs) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await ping(origin + '/api/health')) return true;
    await sleep(300);
  }
  return false;
}

async function ensureRunning() {
  if (child && child.exitCode === null && baseUrl && await ping(baseUrl + '/api/health')) return baseUrl;
  if (starting) return starting;
  if (child && child.exitCode === null) {
    throw new Error('RealSpace 服务暂时无响应，请稍后重新加载或重启工作台');
  }
  starting = (async () => {
    const home = resolveHome();
    homeDir = home;
    const python = path.join(home, '.venv', 'Scripts', 'python.exe');
    if (!fs.existsSync(python)) {
      throw new Error('未找到 RealSpace 运行环境：' + python + '。请先在 RealSpace 目录运行 setup.ps1，或在 Workbench/resources/app/realspace-home.json 中设置 home 路径。');
    }
    if (!fs.existsSync(path.join(home, 'realspace', 'server.py'))) {
      throw new Error('RealSpace 源码不完整：缺少 realspace/server.py（' + home + '）');
    }
    logPath = path.join(home, 'data', 'workbench-backend.log');
    try { fs.mkdirSync(path.dirname(logPath), { recursive: true }); } catch (e) { /* ignore */ }
    const bundled = path.join(home, 'python');
    if (fs.existsSync(path.join(bundled, 'python.exe'))) {
      const cfg = path.join(home, '.venv', 'pyvenv.cfg');
      const old = fs.readFileSync(cfg, 'utf8');
      const next = old.replace(/^home = .*$/m, () => 'home = ' + bundled);
      if (old !== next) fs.writeFileSync(cfg, next);
    }
    const port = await freePort();
    const out = fs.openSync(logPath, 'a');
    try {
      fs.writeSync(out, '\n[' + new Date().toISOString() + '] starting RealSpace backend at 127.0.0.1:' + port + ' (home=' + home + ')\n');
    } catch (e) { /* ignore */ }
    const env = Object.assign({}, process.env, { PYTHONUNBUFFERED: '1', PYTHONIOENCODING: 'utf-8' });
    const proc = spawn(python, ['-m', 'realspace.server', '--host', '127.0.0.1', '--port', String(port)], {
      cwd: home, env, windowsHide: true, stdio: ['ignore', out, out]
    });
    try { fs.closeSync(out); } catch (e) { /* ignore */ }
    child = proc;
    proc.on('error', (error) => { lastError = error.message; if (child === proc) { child = null; baseUrl = ''; } });
    proc.on('exit', (code) => {
      if (child === proc) { child = null; baseUrl = ''; }
      if (code !== 0 && code !== null) lastError = 'RealSpace 后端已退出（code ' + code + '）';
    });
    const origin = 'http://127.0.0.1:' + port;
    const ok = await waitHealthy(origin, 60000);
    if (!ok) {
      try { proc.kill(); } catch (e) { /* ignore */ }
      child = null;
      lastError = 'RealSpace 后端启动超时';
      throw new Error('RealSpace 本地服务启动超时，请查看日志：' + logPath);
    }
    baseUrl = origin;
    lastError = '';
    return origin;
  })();
  try { return await starting; } finally { starting = null; }
}

function iconPath() {
  return path.join(__dirname, '..', 'renderer', 'assets', 'brand', 'app-icon.ico');
}

async function openRoam(pid) {
  const id = String(pid == null ? '' : pid).trim();
  if (!/^[A-Za-z0-9._-]{1,120}$/.test(id)) throw new Error('无效的场景编号');
  const origin = await ensureRunning();
  // Electron 31 的 Dawn WebGPU 管线对 SuperSplat Viewer 的 work-buffer 着色器存在兼容问题（画面全黑），
  // 因此嵌入科研工作台时强制走 WebGL2 渲染器；独立浏览器/RealSpace 桌面窗口仍默认使用 WebGPU。
  const url = origin + '/roam/' + encodeURIComponent(id) + '?webgl=1';
  const ses = session.fromPartition('persist:realspace-roam');
  try {
    ses.setPermissionRequestHandler((wc, permission, callback) => {
      const pageUrl = wc && typeof wc.getURL === 'function' ? wc.getURL() : '';
      callback(LOCAL_ORIGIN_RE.test(pageUrl));
    });
    ses.setPermissionCheckHandler((wc, permission, requestingOrigin) => LOCAL_ORIGIN_RE.test(String(requestingOrigin || '')));
  } catch (e) { /* 权限处理失败时仍尝试打开 */ }
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    title: 'RealSpace 实景漫游',
    backgroundColor: '#05060c',
    autoHideMenuBar: true,
    icon: iconPath(),
    webPreferences: {
      partition: 'persist:realspace-roam',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false
    }
  });
  roamWindows.add(win);
  win.on('closed', () => roamWindows.delete(win));
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    if (/^https?:\/\//i.test(String(target))) shell.openExternal(String(target));
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, target) => {
    const value = String(target);
    if (value === url || value.startsWith(origin + '/')) return;
    event.preventDefault();
    if (/^https?:\/\//i.test(value)) shell.openExternal(value);
  });
  await win.loadURL(url);
  win.show();
  return url;
}

async function openExternal() {
  const origin = await ensureRunning();
  await shell.openExternal(origin + '/');
  return origin + '/';
}

function status() {
  return {
    ok: true,
    running: Boolean(child && child.exitCode === null && baseUrl),
    url: baseUrl,
    home: homeDir || resolveHome(),
    logPath,
    error: lastError
  };
}

function stop() {
  for (const win of roamWindows) {
    try { if (!win.isDestroyed()) win.destroy(); } catch (e) { /* ignore */ }
  }
  roamWindows.clear();
  if (child && child.exitCode === null) {
    try { child.kill(); } catch (e) { /* ignore */ }
  }
  child = null;
  baseUrl = '';
}

module.exports = { ensureRunning, openRoam, openExternal, status, stop, resolveHome };
