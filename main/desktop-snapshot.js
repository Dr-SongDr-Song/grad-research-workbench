'use strict';
const os = require('node:os');
const fs = require('node:fs');
const { items, categories } = require('./strip-catalog');

const dayOf = d => new Date(+d - d.getTimezoneOffset()*60000).toISOString().slice(0,10);
const validDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s);
const gib = n => (n / 2**30).toFixed(1)+'G';
function rate(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  const units = ['B','KB','MB','GB','TB'];
  let i = 0;
  while (bytes >= 1024 && i < units.length-1) { i++; bytes /= 1024; }
  return bytes.toFixed(i && bytes < 10 ? 1 : 0) + units[i] + '/s';
}

function systemReader(dir) {
  let baseline;
  return (down, up) => {
    const total=os.totalmem(), free=os.freemem();
    const minutes = Math.floor(os.uptime()/60);
    const values = {
      ram: Math.round(100*(1-free/total))+'%', used:gib(total-free), free:gib(free), ramTotal:gib(total),
      uptime: Math.floor(minutes/60)+'h'+String(minutes%60).padStart(2,'0'),
      down:rate(down), up:rate(up), speed:rate(down >= 0 && up >= 0 ? down+up : -1)
    };
    const sample = {idle:0, total:0};
    for (const {times} of os.cpus()) {
      sample.idle += times.idle;
      sample.total += Object.values(times).reduce((sum,n) => sum+n,0);
    }
    if (baseline && sample.total > baseline.total) {
      const load = 100*(1-(sample.idle-baseline.idle)/(sample.total-baseline.total));
      values.load = Math.max(0,Math.min(100,Math.round(load)))+'%';
    }
    baseline = sample;
    try {
      const disk = fs.statfsSync(dir);
      values.disk = Math.floor(disk.bavail * disk.bsize / 2**30)+'G';
    } catch { /* removable media */ }
    return values;
  };
}

// Only these short fields are needed by the desktop. No descriptions, links or full store objects.
function agenda(store, includeTitles, now = new Date()) {
  const day = dayOf(now), end = new Date(now);
  end.setDate(end.getDate()+6);
  const last = dayOf(end), clock = now.toTimeString().slice(0,5);
  const all = store.list('tasks'), byId = new Map(all.map(t => [t.id,t]));
  const open = all.filter(t => t.status !== 'done');
  const tasks = [], seen = new Set(), times = [];
  let count = 0, done = 0;
  for (const plan of store.list('dailyPlans')) {
    if (!validDate(plan.date) || !Array.isArray(plan.items)) continue;
    if (!includeTitles && plan.date !== day) continue;
    for (const entry of plan.items) {
      if (!entry) continue;
      const task = byId.get(entry.taskId);
      const completed = task ? task.status === 'done' : !!entry.done;
      const time = /^\d\d:\d\d$/.test(entry.startTime) ? entry.startTime : '';
      if (plan.date === day) {
        count++;
        if (completed) done++;
        else if (time && time >= clock) times.push(time);
      }
      if (!includeTitles) continue;
      const title = String(task?.title || entry.title || '').trim().slice(0,120);
      if (!title) continue;
      if (task) seen.add(task.id+'|'+plan.date);
      tasks.push({date:plan.date, title:(time ? time+'  ' : '')+title,
        state:completed ? 'done' : task?.status || 'todo'});
    }
  }
  if (includeTitles) for (const task of all) {
    const date = validDate(task.dueDate) ? task.dueDate : validDate(task.startDate) ? task.startDate : '';
    if (!task.title || seen.has(task.id+'|'+date) || (!date && task.status === 'done')) continue;
    tasks.push({date, title:String(task.title).slice(0,120), state:task.status || 'todo'});
  }
  const logs = store.list('timeLogs').filter(x => x.date === day);
  const pom = logs.filter(x => x.source === 'pomodoro');
  const duration = rows => Math.round(rows.reduce((sum,x) => sum+(Number(x.minutes)||0),0))+'分';
  const values = {
    todo:open.length, due:open.filter(t => t.dueDate === day).length,
    late:open.filter(t => validDate(t.dueDate) && t.dueDate < day).length,
    doing:open.filter(t => t.status === 'doing').length,
    week:open.filter(t => t.dueDate >= day && t.dueDate <= last).length,
    completed:all.filter(t => t.status === 'done' && Number.isFinite(Date.parse(t.completedAt))
      && dayOf(new Date(t.completedAt)) === day).length,
    plans:done+'/'+count, next:times.sort()[0], progress:Math.floor((now.getHours()*60+now.getMinutes())/14.4)+'%',
    focus:duration(pom), logs:duration(logs), pom:pom.length
  };
  return {tasks, values};
}
function readings(values) {
  return Object.fromEntries(Object.keys(items).map(id => [id,{
    value:String(values[id] ?? '—'),alert:id==='late' && values[id]>0
  }]));
}
function feed(data,tasks) {
  const val = key => data[key]?.value ?? '—';
  const metrics = [
    ['处理器',val('load')],['内存',val('ram')+'  '+val('used')],
    ['下载',val('down')],['上传',val('up')],['可用内存',val('free')],
    ['磁盘可用',val('disk')],['开机时长',val('uptime')],['今日计划',val('plans')],
    ['今日专注',val('focus')],['待办',val('todo')],['今日到期',val('due')]
  ];
  const options = metrics.map(([name,value]) => ['常用组合','@'+name,name,name,value]);
  for (const [group,keys] of categories) for (const id of keys) {
    options.push([group,id,items[id].name,items[id].label,val(id)]);
  }
  return {visible:true,metrics,options,tasks,plans:val('plans'),focus:val('focus')};
}
module.exports = {systemReader,agenda,readings,feed,rate};
