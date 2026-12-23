'use strict';

const TodayResearch = {
  templates: {
    literature: {
      title: '文献检索与精读',
      outcome: '把检索结果整理成可回溯的证据',
      note: '研究问题与检索范围：\n检索式与纳入标准：\nDOI / Zotero 条目：\n关键证据（页码、图表或段落）：\n完成标准：整理精读笔记并标注证据来源。'
    },
    experiment: {
      title: '实验与代码复现',
      outcome: '记录环境、对照和可重跑的结果',
      note: '实验问题与预期结果：\n项目路径、数据版本与运行环境：\n基线、对照与评价指标：\n运行命令与结果保存位置：\n完成标准：保留可复现步骤、结果及偏差说明。'
    },
    writing: {
      title: '论文写作与返修',
      outcome: '明确段落主张和对应证据',
      note: '稿件路径、章节或审稿意见编号：\n要解决的问题：\n支撑数据、图表与文献：\n需要核对的引文与结论：\n完成标准：保存修订稿，记录改动及仍需补充的证据。'
    },
    meeting: {
      title: '组会汇报与周总结',
      outcome: '整理进展、卡点和下一步',
      note: '汇报日期与材料位置：\n本周进展及对应产出：\n目前卡点与待讨论事项：\n下一步、负责人和截止日期：\n完成标准：整理汇报材料并记录会后的行动项。'
    }
  },

  view: 'agenda',
  limit: 8,
  async render() {
    const run = this.run = (this.run || 0) + 1;
    const today = App.todayStr();
    const [tasks, items, plans] = await Promise.all([
      window.api.store.list('tasks'), ResearchRecords.list(window.api.store), window.api.store.list('dailyPlans')
    ]);
    if (run !== this.run || App.state.activePage !== 'today') return;
    App.el('todayResearchDate').textContent = new Intl.DateTimeFormat('zh-CN',
      { year:'numeric', month:'long', day:'numeric', weekday:'long' }).format(new Date(today + 'T00:00:00')).replace('星期', '  星期');
    App.state.projects = items.filter(i => i.source === 'project').map(i => i.raw);
    App.state.projectChoices = items;
    this.day = today;
    this.tasks = tasks;
    this.plan = plans.find(plan => plan.date === today);
    this.names = new Map(items.map(item => [item.taskId, item.name]));
    const pending = tasks.filter(task => task.status !== 'done');
    const done = tasks.filter(task => task.status === 'done' && ResearchRecords.localDay(task.completedAt) === today);
    const overdue = pending.filter(t => t.dueDate && t.dueDate < today).length;
    const due = pending.filter(t => t.dueDate === today).length;
    App.el('todayResearchSummary').textContent =
      `${pending.length} 项待完成  ·  ${due} 项今日到期  ·  ${overdue} 项逾期`;
    const agenda = this.ganttTasksForToday(pending, today);
    const scheduled = new Set(agenda.map(t => t.id));
    this.groups = {
      agenda,
      next: pending.filter(t => !scheduled.has(t.id)).sort((a,b) =>
        String(a.dueDate || a.startDate || '9999').localeCompare(String(b.dueDate || b.startDate || '9999'))),
      done: done.sort((a,b) => String(b.completedAt).localeCompare(String(a.completedAt)))
    };
    this.renderWeek(tasks, today);
    this.renderFocus(pending,today);
    this.renderAgenda();
    this.renderProjects(items);
    void WorkbenchFlow.followUps(run);
  },

  renderWeek(tasks, today) {
    const day = new Date(today + 'T12:00:00');
    const monday = day.getDate() - (day.getDay() + 6) % 7;
    const counts = new Map();
    for (const task of tasks) {
      if (task.status !== 'done' && task.dueDate) counts.set(task.dueDate, (counts.get(task.dueDate) || 0) + 1);
    }
    App.el('todayWeek').innerHTML = Array.from('一二三四五六日', (label, i) => {
      const date = new Date(day); date.setDate(monday+i);
      const key = ResearchRecords.localDay(date);
      const count = counts.get(key) || 0;
      const hint = App.fmtDate(key) + (count ? ` · ${count} 项待办到期` : ' · 没有待办到期');
      return `<button type="button" data-day="${key}" title="${hint}" aria-label="${hint}" ${key===today?'aria-current="date"':''}>
        <span>${key === today ? '今天' : '周' + label}</span><b>${date.getDate()}</b>
        <i class="${count?'has-tasks':''}" aria-hidden="true"></i></button>`;
    }).join('');
  },

  renderFocus(pending, today) {
    const focus = pending.filter(t => t.focusDate === today);
    const eligible = pending.filter(t => t.focusDate !== today);
    App.el('todayFocusCount').textContent = focus.length + ' / 3';
    App.el('todayResearchFocus').innerHTML = focus.length
      ? focus.map((t,i) => `<div class="wb-focus-row">
          <button type="button" data-task-id="${App.esc(t.id)}" title="${App.esc(t.title)}"><b>0${i+1}</b><span>${App.esc(t.title)}</span></button>
          <button type="button" data-unfocus-task="${App.esc(t.id)}" aria-label="取消重点 ${App.esc(t.title)}" title="取消重点">×</button>
        </div>`).join('')
      : `<p class="wb-empty">${pending.length?'选出今天最想推进的 1–3 项任务。':'暂无待办，可以先新建一项任务。'}</p>`;
    App.el('todayFocusActions').hidden = !eligible.length || focus.length >= 3;
    const input = App.el('todayFocusFilter');
    input.hidden = eligible.length <= 80 || App.el('todayFocusActions').hidden;
    if (input.hidden) input.value = '';
    this.eligible = eligible;
    this.refreshChoices();
  },

  refreshChoices() {
    const term = App.el('todayFocusFilter').value.trim().toLocaleLowerCase();
    const eligible = term ? this.eligible.filter(t => [t.title, this.names.get(t.projectId)]
      .some(v => String(v || '').toLocaleLowerCase().includes(term))) : this.eligible;
    const select = App.el('todayFocusTask');
    const old = select.value;
    const hint = eligible.length > 80 ? `显示前 80 项，共 ${eligible.length} 项` : eligible.length ? '从待办中选择' : '没有匹配的待办';
    select.innerHTML = `<option value="">${hint}</option>` + eligible.slice(0,80).map(t =>
      `<option value="${App.esc(t.id)}">${App.esc(t.title)}</option>`).join('');
    if (old && eligible.slice(0,80).some(t => t.id === old)) select.value = old;
    else if (term && eligible.length===1) select.value = eligible[0].id;
    App.el('todayFocusAdd').disabled = !select.value;
  },

  diffDays(a, b) {
    const da = new Date(`${a}T00:00:00`);
    const db = new Date(`${b}T00:00:00`);
    return Math.round((db - da) / 86400000);
  },

  shortDate(str) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || ''));
    if (!m) return str || '';
    return `${Number(m[2])}月${Number(m[3])}日`;
  },

  /* 筛选在待办甘特图中与「今日」有交集的任务（区间覆盖今天 / 今天到期 / 已逾期 / 已开始未设截止） */
  ganttTasksForToday(tasks, today) {
    const priority = { high: 0, medium: 1, low: 2 };
    return tasks
      .filter((task) => {
        if (task.status === 'done') return false;
        const start = task.startDate || '';
        const due = task.dueDate || '';
        if (!start && !due) return false;
        if (due && due <= today) return true;
        if (start && due) return start <= today && due >= today;
        if (start && !due) return start <= today;
        return false;
      })
      .sort((a, b) => {
        const overA = a.dueDate && a.dueDate < today ? 0 : 1;
        const overB = b.dueDate && b.dueDate < today ? 0 : 1;
        if (overA !== overB) return overA - overB;
        const dueTodayA = a.dueDate === today ? 0 : 1;
        const dueTodayB = b.dueDate === today ? 0 : 1;
        if (dueTodayA !== dueTodayB) return dueTodayA - dueTodayB;
        const pDiff = (priority[a.priority] ?? 1) - (priority[b.priority] ?? 1);
        if (pDiff !== 0) return pDiff;
        return (a.dueDate || a.startDate || '9999').localeCompare(b.dueDate || b.startDate || '9999');
      });
  },

  agendaGanttRowHtml(task, projectNames, today, scheduledTaskIds) {
    const project = projectNames.get(task.projectId);
    const hasRange = Boolean(task.startDate && task.dueDate && task.startDate <= task.dueDate);
    const rem = task.dueDate ? this.diffDays(today, task.dueDate) : null;
    const isOverdue = rem !== null && rem < 0;

    let pct = 100;
    let rangeLabel = '';
    let badgeText = '';
    let badgeCls = 'is-normal';

    if (hasRange) {
      const total = Math.max(1, this.diffDays(task.startDate, task.dueDate) + 1);
      const elapsed = Math.min(total, Math.max(1, this.diffDays(task.startDate, today) + 1));
      pct = isOverdue ? 100 : Math.round((elapsed / total) * 100);
      rangeLabel = `${this.shortDate(task.startDate)}–${this.shortDate(task.dueDate)}`;
      if (isOverdue) {
        badgeText = `逾期 ${-rem} 天`;
        badgeCls = 'is-overdue';
      } else if (rem === 0) {
        badgeText = '今天截止';
        badgeCls = 'is-today';
      } else {
        badgeText = `第 ${elapsed}/${total} 天 · 剩 ${rem} 天`;
        badgeCls = rem <= 3 ? 'is-soon' : 'is-normal';
      }
    } else if (task.dueDate) {
      rangeLabel = `${this.shortDate(task.dueDate)} 截止`;
      if (isOverdue) {
        badgeText = `逾期 ${-rem} 天`;
        badgeCls = 'is-overdue';
      } else {
        badgeText = '今天截止';
        badgeCls = 'is-today';
      }
    } else {
      const elapsed = Math.max(1, this.diffDays(task.startDate, today) + 1);
      pct = 35;
      rangeLabel = `${this.shortDate(task.startDate)} 开始`;
      badgeText = `进行第 ${elapsed} 天`;
    }

    const done = task.status === 'done';
    if (done) {
      badgeText = '已完成'; badgeCls = 'is-done';
      rangeLabel = '今天 ' + new Date(task.completedAt).toLocaleTimeString('zh-CN',{hour:'2-digit', minute:'2-digit'}) + ' 完成';
    } else if (!task.dueDate && !task.startDate) {
      badgeText = '待安排'; badgeCls = 'is-normal'; rangeLabel = '未设日期';
    } else if (task.startDate > today && (!task.dueDate || task.dueDate > today)) {
      badgeText = this.shortDate(task.startDate) + ' 开始'; badgeCls = 'is-normal';
      if (!hasRange) rangeLabel = '未设截止日期';
    } else if (task.dueDate > today && !hasRange) {
      badgeText = `剩 ${rem} 天`; badgeCls = rem<=3?'is-soon':'is-normal';
    }
    const scheduledTag = scheduledTaskIds.has(task.id) ? '<span class="research-gantt-tag">已排时段</span>' : '';
    const subLeft = App.esc([project,rangeLabel].filter(Boolean).join(' · '));
    const focus = task.focusDate === today;
    const label = done ? '恢复为待办' : '标记完成';
    const star = focus ? '取消重点' : '设为今日重点';

    return `<li class="wb-task ${done?'is-done':''}">
      <button type="button" class="wb-check" data-toggle-task="${App.esc(task.id)}" aria-label="${label} ${App.esc(task.title)}" title="${label}">
        <svg class="wb-line" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 10 3.5 3.5L15 7"/></svg>
      </button>
      <button type="button" class="wb-open-task" data-task-id="${App.esc(task.id)}">
        <span class="wb-task-name" title="${App.esc(task.title)}">${App.esc(task.title)}</span>
        <span class="wb-task-info">${subLeft} ${scheduledTag}</span>
        ${hasRange && !done && task.startDate <= today && !isOverdue ?
          `<span class="wb-elapsed" title="已过 ${pct}% 的排期"><i style="width:${pct}%"></i></span>` : ''}
      </button>
      <span class="wb-tag ${badgeCls}">${App.esc(badgeText)}</span>
      ${!done?`<button type="button" class="wb-star" data-focus-id="${App.esc(task.id)}" aria-pressed="${focus}" aria-label="${star} ${App.esc(task.title)}" title="${star}">
        <svg class="wb-line" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4-4.6-4.5 6.4-.9z"/></svg>
      </button>`:''}
    </li>`;
  },

  renderAgenda() {
    const views = { agenda:'今日推进', next:'其他待办', done:'今日完成' };
    App.el('todayViews').innerHTML = Object.entries(views).map(([key,name]) =>
      `<button type="button" data-view="${key}" aria-pressed="${this.view===key}">${name} <span>${this.groups[key].length}</span></button>`
    ).join('');
    const list = this.groups[this.view];
    const items = this.view==='agenda' ? [...(this.plan?.items || [])].sort((a,b)=>
      (a.startTime || '99:99').localeCompare(b.startTime || '99:99')) : [];
    const linked = new Set(items.map(i=>i.taskId).filter(Boolean));
    const states = new Map(this.tasks.map(t=>[t.id,t]));
    const empty = { agenda:'今天没有待推进的排期任务。', next:'其余待办都已处理。', done:'今天还没有完成的任务。' };
    const rows = list.slice(0,this.limit).map(t=>this.agendaGanttRowHtml(t,this.names,this.day,linked)).join('');
    const block = items.length ? `<div class="wb-blocks"><b>每日时间段</b>${items.slice(0,6).map(i=>{
      const task=states.get(i.taskId);
      return `<div><time>${App.esc([i.startTime||'未定',i.endTime].filter(Boolean).join('–'))}</time>
        <span>${App.esc(task?.title||i.title)}</span>${(task?task.status==='done':i.done)?'<small>已完成</small>':''}</div>`;
    }).join('')}<button type="button" data-destination="dailyPlan">查看完整日程 →</button></div>` : '';
    App.el('todayResearchAgenda').innerHTML =
      (rows ? `<ul class="wb-task-list">${rows}</ul>` :
        `<p class="wb-empty">${empty[this.view]} ${this.view==='agenda'?'<button type="button" data-template="blank">新建任务</button>':''}</p>`) +
      (this.limit < list.length ? `<button class="wb-more" type="button" data-more="1">再显示 ${Math.min(list.length-this.limit,20)} 项</button>`:'') + block;
  },

  renderProjects(projects) {
    const active = ResearchRecords.recent(projects.filter(i => !i.archived && i.raw.status !== 'done'));
    App.el('todayProjectsList').innerHTML = active.length ? active.slice(0,3).map(item => {
      const note = ResearchRecords.visibleNotes(item)[0];
      const hint = [this.shortDate(ResearchRecords.localDay(note?.at)),note?.text].filter(Boolean).join(' · ');
      return `<div class="wb-project">
        <button type="button" data-entry-key="${App.esc(item.key)}" title="${App.esc(item.name)}">
          <b>${App.esc(item.name)}</b><small>${App.esc(hint||'还没有进度记录')}</small></button>
        <button type="button" data-entry-key="${App.esc(item.key)}" data-pane="notes">记进度</button>
      </div>`;
    }).join('') : '<p class="wb-empty">在科研条目中整理论文、实验和进度记录。</p>';
    const last = localStorage.getItem(ResearchRecords.lastKey) || 'project:' + localStorage.getItem('research-workbench.last-project');
    const resume = active.find(item => item.key === last) || active[0];
    const button = App.el('todayResume');
    button.classList.remove('hidden');
    if (resume) {
      button.textContent = '继续 · ' + resume.name;
      button.title = button.textContent;
      button.dataset.entryKey = resume.key;
      delete button.dataset.destination;
    } else {
      button.textContent = '打开科研条目';
      button.title = button.textContent;
      button.dataset.destination='pm';
      delete button.dataset.entryKey;
    }
  }
};

window.TodayResearch = TodayResearch;

document.getElementById('todayResearchTemplates').innerHTML = Object.entries(TodayResearch.templates)
  .map(([key, template], index) => `<button class="research-template" type="button" data-template="${key}">
    <small>0${index + 1}</small>
    <strong>${App.esc(template.title)}</strong>
    <span>${App.esc(template.outcome)}</span>
  </button>`).join('');

App.el('todayFocusFilter').addEventListener('input', e => {
  if (!e.isComposing) TodayResearch.refreshChoices();
});
App.el('todayFocusFilter').addEventListener('compositionend', () => TodayResearch.refreshChoices());
App.el('todayFocusFilter').addEventListener('keydown', e => {
  if (e.key==='Enter' && !e.isComposing && App.el('todayFocusTask').value) {
    e.preventDefault();
    App.el('todayFocusAdd').click();
  }
});
App.el('todayFocusTask').addEventListener('change', e => { App.el('todayFocusAdd').disabled = !e.target.value; });
document.getElementById('page-today').addEventListener('click', async (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const { destination, taskId, template, entryKey, pane, unfocusTask, openGantt, toggleTask } = button.dataset;
  if (button.dataset.view || button.dataset.more) {
    if (button.dataset.view) {
      TodayResearch.view = button.dataset.view;
      TodayResearch.limit = 8;
    } else TodayResearch.limit += 20;
    TodayResearch.renderAgenda();
    if (button.dataset.view) App.el('todayViews').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    return;
  }
  if (button.dataset.day) {
    if (await App.navigate('tasks') && App.state.activePage==='tasks') Tasks.goToDate(button.dataset.day);
    return;
  }
  if (openGantt) {
    const ready = await App.navigate('tasks');
    if (ready && App.state.activePage === 'tasks' && window.Tasks && Tasks.setView) {
      Tasks.setView('gantt');
    }
    return;
  }
  const focusId = button.dataset.focusId;
  if (toggleTask || button.id === 'todayFocusAdd' || unfocusTask || focusId) {
    const id = toggleTask || unfocusTask || focusId || App.el('todayFocusTask').value;
    if (!id || TodayResearch.mutating) return;
    button.disabled = true;
    TodayResearch.mutating = true;
    try {
      const today = App.todayStr();
      const tasks = await window.api.store.list('tasks');
      const task = tasks.find(t=>t.id===id);
      const previous = TodayResearch.tasks.find(t=>t.id===id);
      if (!task || !previous || previous.status !== task.status || previous.focusDate !== task.focusDate) {
        App.toast('该任务已变动，已刷新列表。');
        await TodayResearch.render();
        return;
      }
      if (toggleTask) {
        const done = task.status !== 'done';
        const fallback = task.statusBeforeDone==='doing' ? 'doing' : 'todo';
        const clearFocus = !done && task.focusDate===today &&
          tasks.filter(t=>t.status!=='done' && t.focusDate===today).length>=3;
        const updated = await window.api.store.update('tasks', id, {
          status: done ? 'done' : fallback, completedAt: done ? new Date().toISOString() : null,
          statusBeforeDone: done ? task.status : null, ...(clearFocus ? {focusDate:null} : {})
        }, {status:task.status, focusDate:task.focusDate});
        if (updated && done) {
          try { await window.api.store.create('activity', { date:today, taskId:id, action:'完成', content:`完成任务：${task.title}` }); }
          catch { App.toast('任务已完成，活动记录写入失败。','error'); }
        }
        window.Board?.invalidate();
      } else {
        const remove = !!unfocusTask || (focusId && task.focusDate === today);
        if (!remove && tasks.filter(t=>t.status!=='done' && t.focusDate===today).length >= 3) {
          App.toast('今日重点最多三项，可先取消一项。');
          return;
        }
        await window.api.store.update('tasks',id,{focusDate:remove ? null : today},{status:task.status,focusDate:task.focusDate});
        if (!remove) App.el('todayFocusFilter').value='';
      }
      await TodayResearch.render();
    } catch (error) {
      App.toast(error.message, 'error');
    } finally {
      TodayResearch.mutating = false;
      button.disabled = button.id==='todayFocusAdd' && !App.el('todayFocusTask').value;
    }
    return;
  }
  if (destination) App.navigate(destination);
  else if (entryKey) App.openProject(entryKey, pane).catch(error=>App.toast(error.message,'error'));
  else if (taskId) Tasks.openFromPage(taskId);
  else if (template) Tasks.openFromPage(null, TodayResearch.templates[template]);
});

// 跨午夜后自动更新今日数据；后台恢复时补一次，不用常驻轮询。
function syncTodayDate() {
  if (document.hidden || App.state.activePage!=='today' || !TodayResearch.day || TodayResearch.day===App.todayStr()) return;
  TodayResearch.view = 'agenda';
  TodayResearch.render().catch(e=>App.toast(e.message,'error'));
}
function nextDay() {
  const date = new Date(); date.setHours(24,0,1,0);
  setTimeout(() => { syncTodayDate(); nextDay(); }, Math.max(1000,date.getTime()-Date.now()));
}
nextDay();
document.addEventListener('visibilitychange', syncTodayDate);
