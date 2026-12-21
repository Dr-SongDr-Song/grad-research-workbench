'use strict';

/**
 * CNS 顶刊论文主图灵感画廊（本地静态站点托管）
 *
 * 站点文件随应用放在 resources/app/cns-gallery/，纯静态、零构建。
 * 画廊前端用相对路径 fetch 加载索引数据，file:// 下会被跨域限制拦住，
 * 所以这里在主进程起一个只监听 127.0.0.1 的极简静态服务，供渲染层 iframe 内嵌。
 * 只读、不落盘、不访问外网（图片本身由画廊页直连出版社 CDN / PMC）。
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'cns-gallery');
const ONLINE_URL = 'https://daydayup-xq.github.io/cns-paper-figure-gallery/';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8'
};

let server = null;
let baseUrl = '';
let starting = null;

function send(res, status, body, headers) {
  res.writeHead(status, Object.assign({
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  }, headers || {}));
  res.end(body);
}

function serve(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    send(res, 405, 'Method Not Allowed');
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(String(req.url || '/').split('?')[0].split('#')[0]);
  } catch (error) {
    send(res, 400, 'Bad Request');
    return;
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const target = path.normalize(path.join(ROOT, pathname));
  if (target !== ROOT && !target.startsWith(ROOT + path.sep)) {
    send(res, 403, 'Forbidden');
    return;
  }
  fs.stat(target, (statError, stat) => {
    if (statError || !stat.isFile()) {
      send(res, 404, 'Not Found');
      return;
    }
    const ext = path.extname(target).toLowerCase();
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=86400'
    };
    if (req.method === 'HEAD') {
      res.writeHead(200, headers);
      res.end();
      return;
    }
    res.writeHead(200, headers);
    const stream = fs.createReadStream(target);
    stream.on('error', () => { try { res.destroy(); } catch (error) { /* ignore */ } });
    stream.pipe(res);
  });
}

function start() {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(path.join(ROOT, 'index.html'))) {
      reject(new Error('找不到内置的 CNS 图库文件（resources/app/cns-gallery）'));
      return;
    }
    const srv = http.createServer(serve);
    srv.on('error', (error) => {
      server = null;
      baseUrl = '';
      reject(new Error('图库本地服务启动失败：' + error.message));
    });
    srv.listen(0, '127.0.0.1', () => {
      const address = srv.address();
      server = srv;
      baseUrl = `http://127.0.0.1:${address.port}/`;
      resolve(baseUrl);
    });
  });
}

function ensureRunning() {
  if (baseUrl) return Promise.resolve(baseUrl);
  if (!starting) {
    starting = start().finally(() => { starting = null; });
  }
  return starting;
}

function stop() {
  if (starting) starting.catch(() => {});
  if (server) {
    try { server.close(); } catch (error) { /* ignore */ }
    try { if (typeof server.closeAllConnections === 'function') server.closeAllConnections(); } catch (error) { /* ignore */ }
    server = null;
  }
  baseUrl = '';
  return true;
}

function currentUrl() {
  return baseUrl;
}

async function openExternal() {
  let url = baseUrl;
  if (!url) {
    try { url = await ensureRunning(); } catch (error) { url = ONLINE_URL; }
  }
  const { shell } = require('electron');
  await shell.openExternal(url);
  return url;
}

module.exports = { ensureRunning, stop, currentUrl, openExternal, ROOT, ONLINE_URL };
