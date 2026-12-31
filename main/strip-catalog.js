'use strict';
const fields = {
  load: ['CPU 使用率', 'CPU', 'resources', 76],
  ram: ['内存使用率', '内存', 'resources', 72],
  used: ['已用内存 · GiB', '已用', 'resources', 86],
  free: ['可用内存 · GiB', '可用', 'resources', 86],
  ramTotal: ['物理内存 · GiB', '总内存', 'resources', 98],
  disk: ['工作台数据盘可用空间 · GiB', '磁盘', 'resources', 92],
  uptime: ['系统运行时间', '开机', 'resources', 90],
  down: ['网络下载速率', '下载', 'resources', 100],
  up: ['网络上传速率', '上传', 'resources', 100],
  speed: ['上下行合计速率', '合计', 'resources', 100],
  todo: ['未完成任务', '待办', 'tasks', 65],
  due: ['今日到期的未完成任务', '到期', 'tasks', 65],
  late: ['逾期任务', '逾期', 'tasks', 65],
  doing: ['进行中的任务', '进行', 'tasks', 65],
  completed: ['今日已完成任务', '完成', 'tasks', 65],
  week: ['七天内到期 · 含今天', '七天', 'tasks', 65],
  plans: ['今日计划 · 完成数与总数', '计划', 'dailyPlan', 78],
  next: ['下一项计划开始时间', '下项', 'dailyPlan', 78],
  progress: ['今日时间进度', '今日', 'dailyPlan', 72],
  focus: ['今日番茄专注时长', '专注', 'time', 78],
  logs: ['今日记录时长', '记录', 'time', 78],
  pom: ['今日番茄次数', '番茄', 'time', 72]
};
const items = Object.fromEntries(Object.entries(fields).map(([id,[name,label,page,width]]) =>
  [id, {name,label,page,width}]));
const categories = [
  ['系统监控', ['load','ram','used','free','ramTotal','disk','uptime']],
  ['网络速率', ['down','up','speed']],
  ['任务进度', ['todo','due','late','doing','completed','week']],
  ['计划与专注', ['plans','next','progress','focus','logs','pom']]
];
const columns = (...pairs) => pairs.map(([first,second]) => [[first],[second]]);
const presets = [
  {name:'常用', groups:columns(['load','ram'],['down','up'],['plans','focus'])},
  {name:'精简', groups:columns(['load','ram'],['down','up'])},
  {name:'科研日程', groups:columns(['plans','next'],['due','late'],['focus','pom'])},
  {name:'系统监控', groups:columns(['load','ram'],['used','free'],['down','up'],['disk','uptime'])}
];

function clean(groups) {
  if (!Array.isArray(groups) || groups.length > Object.keys(items).length) return null;
  const used = new Set(), result = [];
  for (const pair of groups) {
    if (!Array.isArray(pair) || pair.length !== 2) return null;
    for (const row of pair) {
      if (!Array.isArray(row) || row.length > 3) return null;
      for (const id of row) {
        if (typeof id !== 'string' || !Object.hasOwn(items,id) || used.has(id)) return null;
        used.add(id);
      }
    }
    if (pair[0].length || pair[1].length) result.push(pair.map(row => row.slice()));
  }
  return result.length ? result : null;
}
function widths(groups) {
  return groups.map(pair => Math.max(64,...pair.map(row => row.reduce((n,id) => n+items[id].width,0))));
}
module.exports = {items, categories, presets, clean, widths};
