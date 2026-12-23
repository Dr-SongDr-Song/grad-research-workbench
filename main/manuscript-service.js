'use strict';

// Keep file access in the main process. Paths are usable only after the native
// picker issued a token to the current document of this WebContents.
const { dialog, BrowserWindow } = require('electron');
const { execFile } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

const sessions = new WeakMap();
const extensions = ['docx', 'txt', 'md'];
const invalid = '请重新选择本地文稿。';
const isAllowed = file => typeof file === 'string' && path.isAbsolute(file) &&
  (process.platform !== 'win32' || /^[A-Za-z]:\\[^:]*$/.test(file)) &&
  extensions.includes(path.extname(file).slice(1).toLowerCase());

function sessionFor(event) {
  const { sender, senderFrame } = event;
  if (sender.isDestroyed() || (sender.mainFrame && senderFrame !== sender.mainFrame)) {
    throw new Error(invalid);
  }
  if (!sessions.has(sender)) {
    const session = { grants: new Map(), busy: false, child: null };
    const reset = () => {
      session.grants.clear();
      session.child?.kill();
    };
    sender.on('did-start-navigation', (_event, _url, inPlace, mainFrame) => {
      if (mainFrame && !inPlace) reset();
    });
    sender.on('render-process-gone', reset);
    sender.once('destroyed', reset);
    sessions.set(sender, session);
  }
  return sessions.get(sender);
}

async function inspect(file) {
  if (!isAllowed(file)) throw new Error('请选择本地的 DOCX、TXT 或 MD 文件。');
  let real, stats;
  try {
    real = await fs.realpath(file);
    stats = await fs.stat(real);
  } catch {
    throw new Error('找不到文稿或没有读取权限，请重新选择。');
  }
  if (!isAllowed(real) || !stats.isFile()) throw new Error(invalid);
  const max = path.extname(real).toLowerCase() === '.docx' ? 100 : 2;
  if (stats.size > max * 1024 * 1024) throw new Error(`文件超过 ${max} MB，请按章节拆分后重试。`);
  return real;
}

async function pick(event) {
  const session = sessionFor(event);
  const selected = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
    title: '选择论文稿件', buttonLabel: '使用此稿件',
    properties: ['openFile'],
    filters: [{ name: 'Word 文稿、纯文本或 Markdown', extensions }]
  });
  if (selected.canceled || !selected.filePaths?.length) return null;
  const file = selected.filePaths[0];
  const real = await inspect(file);
  if (event.sender.isDestroyed() || event.senderFrame !== event.sender.mainFrame) throw new Error(invalid);
  const token = randomUUID();
  const name = path.basename(file);
  if (session.grants.size >= 32) session.grants.delete(session.grants.keys().next().value);
  session.grants.set(token, { path: file, real, name });
  return { name, path: file, token };
}

async function source(session, item, label) {
  if (typeof item?.text === 'string' && !item.path && !item.token) {
    // A Unicode scalar occupies at most two UTF-16 code units. Count actual
    // scalars in the worker rather than allocating a character array in Electron.
    if (item.text.length > 800000) {
      throw new Error(`${label}超过 40 万字符，请按章节拆分后重试。`);
    }
    return { name: typeof item.name === 'string' && item.name ? item.name.slice(0, 255) : label, text: item.text };
  }
  const grant = session.grants.get(item?.token);
  if (!grant || grant.path !== item.path || item.text !== undefined) throw new Error(invalid);
  if (await inspect(grant.path) !== grant.real || session.grants.get(item.token) !== grant) {
    throw new Error(invalid);
  }
  return { path: grant.real, name: grant.name };
}

function run(session, input) {
  const python = require('./asset-storage').python;
  const script = path.join(__dirname, 'manuscript_compare.py');
  return new Promise((resolve, reject) => {
    const child = execFile(python, ['-I', '-B', '-X', 'utf8', script], {
      encoding: 'utf8', windowsHide: true, timeout: 25000, maxBuffer: 16 * 1024 * 1024
    }, (error, stdout) => {
      if (error) {
        if (error.killed) return reject(new Error('比较超时，请缩短文稿或按章节比较。'));
        if (error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') return reject(new Error('差异过多，请按章节比较。'));
        return reject(new Error('本地比较程序无法运行，请检查工作台安装文件。'));
      }
      let data;
      try { data = JSON.parse(stdout); }
      catch { return reject(new Error('无法读取比较结果，请重新选择文稿。')); }
      if (data.error) reject(new Error(data.error));
      else resolve(data);
    });
    session.child = child;
    // Keep unpublished text out of command-line arguments and temporary files.
    child.stdin.on('error', () => { /* early child exit is handled in the callback */ });
    child.stdin.end(JSON.stringify(input), 'utf8');
  });
}

async function compare(event, before, after) {
  const session = sessionFor(event);
  if (session.busy) throw new Error('正在比较文稿，请等待本次比较完成。');
  session.busy = true;
  try {
    const items = await Promise.all([source(session, before, '原稿'), source(session, after, '修订稿')]);
    if (event.sender.isDestroyed() || event.senderFrame !== event.sender.mainFrame) throw new Error(invalid);
    return await run(session, items);
  } finally {
    session.child = null;
    session.busy = false;
  }
}

// Used by the report writer to avoid overwriting either selected manuscript.
function isSelected(sender, filePath) {
  const session = sessions.get(sender);
  if (!session || typeof filePath !== 'string' || !path.isAbsolute(filePath)) return false;
  for (const grant of session.grants.values()) {
    if (!path.relative(filePath, grant.path) || !path.relative(filePath, grant.real)) return true;
  }
  return false;
}

module.exports = {
  isSelected,
  register(ipcMain) {
    ipcMain.handle('manuscript:pick', pick);
    ipcMain.handle('manuscript:compare', compare);
  }
};
