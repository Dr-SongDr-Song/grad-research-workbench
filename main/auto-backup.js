'use strict';

// The main process schedules jobs only. Inventory, copying, SQLite and verification
// run off the UI thread, with a second lock on disk for a fast application restart.
const path = require('node:path');
const { execFile } = require('node:child_process');

function createAutoBackup({
  store, app, python, keep = 10, startDelayMs = 1500, debounceMs = 30000,
  periodMs = 15 * 60 * 1000, maxWaitMs = 120000, timeoutMs = 15 * 60 * 1000,
  backgroundMs = 6 * 60 * 60 * 1000,
  onError = () => {}
}) {
  const folder = path.join(app.getPath('userData'), 'auto-backups');
  if (!Number.isSafeInteger(keep) || keep < 1) throw new TypeError('请设置有效的自动备份保留数量。');
  let started = false, scheduled, period, unsubscribe, dirtyAt = 0, active = null, pending = false;
  let info = {lastAt:'', latest:'', count:0, latestBytes:0, totalBytes:0, error:'', warning:'', lastCheckedAt:''};
  const status = () => ({ ...info, folder, keep, busy:!!active });
  function execute(force) {
    return new Promise((resolve,reject)=>{
      const payload = {
        data:store.getDataDirPath(), folder, version:app.getVersion(), domains:store.DOMAINS,
        force, keep, backgroundMs
      };
      const worker = execFile(python || require('./asset-storage').python,
        ['-I','-B','-X','utf8',path.join(__dirname,'auto_backup.py')],
        { windowsHide:true, encoding:'utf8', timeout:timeoutMs, maxBuffer:65536 },
        (err, stdout)=>{
          if (err) return reject(new Error(err.killed?'自动备份超时，请检查磁盘和文件是否被占用。':'自动备份程序未能运行，请检查随附的 Python 环境。'));
          try { resolve(JSON.parse(stdout)); }
          catch { reject(new Error('自动备份未返回有效结果，请稍后重试。')); }
        });
      worker.stdin.on('error',()=>{});
      worker.stdin.end(JSON.stringify(payload),'utf8');
    });
  }
  function schedule(delay) {
    clearTimeout(scheduled);
    scheduled = setTimeout(()=>{ scheduled=null; check(false); },delay);
    scheduled.unref?.();
  }
  function notify() {
    if (!started || (scheduled && !info.lastCheckedAt)) return;
    if (!dirtyAt) dirtyAt=Date.now();
    schedule(Math.min(debounceMs, Math.max(0, maxWaitMs-(Date.now()-dirtyAt))));
  }
  function check(force) {
    if (active) {
      if (!force) pending=true;
      // A manual request arriving during a no-change scan must still produce
      // a copy. Multiple callers share a single forced run.
      const previous=active;
      return previous.promise.then(result=>{
        if (force && !previous.force && result.skipped && !result.error) return check(true);
        return result;
      });
    }
    clearTimeout(scheduled);
    scheduled=null; dirtyAt=0;
    const job={force};
    active=job;
    job.promise=execute(force).then(result=>{
      info={...info,...result};
    }).catch(error=>{
      info={...info, skipped:false, retry:false, error:error.message||'自动备份失败，请检查磁盘状态。'};
    }).then(()=>{
      info.lastCheckedAt=new Date().toISOString();
      active=null;
      if (started && (pending || info.retry) && !scheduled) schedule(debounceMs);
      pending=false;
      if (info.error) {
        try { onError(info.error); } catch { /* Notification failures do not stop polling. */ }
      }
      return status();
    });
    return job.promise;
  }
  function start() {
    if (started) return;
    started=true;
    unsubscribe=store.onWrite(notify);
    schedule(startDelayMs);
    // Settings, asset collection, the power monitor and mobile updates can write
    // directly without emitting store.onWrite.
    period=setInterval(()=>{ if (!active) check(false); },periodMs);
    period.unref?.();
  }
  function stop({flush=false}={}) {
    const needsCheck=flush&&started&&!!(scheduled||pending||dirtyAt);
    started=false;
    clearTimeout(scheduled);
    clearInterval(period);
    scheduled=period=null;
    pending=false; dirtyAt=0;
    unsubscribe?.(); unsubscribe=null;
    // Normal quit shares the application's bounded shutdown period. A crash
    // cannot publish a partial copy and the next launch checks for changes.
    const finish=active?.promise || Promise.resolve(status());
    return needsCheck?finish.then(()=>check(false)):finish;
  }
  return {start, stop, status, notify, run:()=>check(true)};
}

module.exports = { createAutoBackup };
