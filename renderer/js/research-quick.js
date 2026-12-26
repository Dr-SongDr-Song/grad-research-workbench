'use strict';

const ResearchQuick = {
  async open(paper = null, global = false) {
    const dialog = document.getElementById('researchQuick');
    if (dialog.open) return;
    const input = document.getElementById('researchQuickInput');
    this.paper = paper;
    this.global = global && !paper;
    this.scope='';
    scopeBar.hidden=!this.global;
    scopeBar.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(!b.dataset.scope)));
    this.fileRun = (this.fileRun || 0) + 1;
    this.focusIndex = 0;
    this.chosenByArrow = false;
    this.records = [];
    this.entries = [];
    this.results = [];
    this.files = [];
    this.message = '';
    this.run = (this.run || 0) + 1;
    const run = this.run;
    input.value = '';
    App.el('researchQuickTitle').textContent = paper ? '选择要关联的科研条目' : global ? '全局查找' : '快速查找';
    input.placeholder = paper ? '输入科研条目名称' : '查找功能、任务、实验、返修、文献或文件';
    App.el('researchQuickHint').textContent = paper ? paper.title :
      global ? '↑ ↓ 选择，回车打开。Ctrl + 回车搜索当前条目的文件夹。' :
      '↑ ↓ 选择后回车打开。直接按回车优先搜索当前条目的文件夹。';
    App.el('researchQuickResults').textContent = '正在读取…';
    dialog.showModal();
    input.focus();
    const store = window.api.store;
    const domains = ['projects','pmProjects',...(!paper ? ['tasks','literature','inspirations','submissions','experiments','revisions'] : [])];
    const reads = await Promise.allSettled(domains.map(key=>store.list(key)));
    if (run !== this.run || !dialog.open) return;
    const [projects,pm,tasks=[],papers=[],ideas=[],articles=[],experiments=[],rounds=[]] = reads.map(row=>row.value||[]);
    const unavailable = reads.filter(row=>row.status==='rejected').length;
    this.warning = unavailable ? '有 '+unavailable+' 类记录暂时无法读取，请检查本地数据。' : '';
    const entries = this.entries = ResearchRecords.recent(ResearchRecords.combine(projects,pm));
    const names = new Map(entries.map(item => [item.taskId,item.name]));
    const titles=new Map(entries.map(item=>[item.key,item.name]));
    const linked=new Map(articles.map(row=>[row.id,titles.get(App.submissionProject(row))]));
    const add = (result, ...extra) => {
      if (!result.title) return;
      result.index = [result.title,result.detail,...extra].filter(Boolean).join(' ').toLocaleLowerCase();
      this.records.push(result);
    };
    for (const item of entries) if (!item.archived) add({type:'条目',title:item.name,key:item.key});
    if (!paper) {
      for (const task of tasks) add({type:'待办',title:task.title,detail:[names.get(task.projectId),task.dueDate,task.status==='done'?'已完成':''].filter(Boolean).join(' · '),task:task.id},task.note);
      const files = new Set();
      for (const item of entries) {
        for (const note of ResearchRecords.visibleNotes(item)) add({
          type:'进度', title:note.text.slice(0,100), detail:item.name+' · '+ResearchRecords.localDay(note.at), key:item.key,noteId:note.id
        },note.text);
        for (const file of [...(item.raw.pinnedResearchFiles||[]),...(item.raw.recentResearchFiles||[])]) {
          if (!file.path || files.has(file.path)) continue;
          files.add(file.path);
          add({type:'文件', title:file.name,detail:item.name,file:file.path});
        }
      }
      for (const row of papers) add({type:'文献',title:row.title,detail:[row.authors,row.venue,row.year].filter(Boolean).join(' · '),paperId:row.id},row.doi,row.tags);
      for (const row of articles) add({type:'投稿',title:row.title,detail:[row.journal,linked.get(row.id)].filter(Boolean).join(' · '),submission:row.id},row.manuscriptId);
      for (const row of ideas) add({type:'灵感',title:row.title || String(row.content||'').slice(0,60),detail:ResearchRecords.localDay(row.createdAt),idea:row.id},row.content,row.tags);
      for (const row of experiments) {
        if (row.deletedAt) continue;
        add({type:'实验',title:row.title,detail:[titles.get(row.projectKey)||row.projectName,row.date].filter(Boolean).join(' · '),labId:row.id},
          row.objective,row.steps,row.results,row.conclusion,...(row.parameters || []).map(p=>[p.name,p.value,p.unit].join(' ')));
      }
      for (const row of rounds) {
        if (row.deletedAt) continue;
        const subtitle=[linked.get(row.submissionId),row.journal,'第 '+(row.round||1)+' 轮'].filter(Boolean).join(' · ');
        add({type:'返修',title:row.title,detail:subtitle,roundId:row.id},row.manuscriptId);
        for (const entry of row.entries || []) {
          if (entry.deletedAt || !entry.comment) continue;
          add({type:'意见',title:entry.comment.slice(0,105),detail:row.title+' · '+(entry.reviewer||'审稿人'),
            roundId:row.id,entryId:entry.id},subtitle,entry.comment,entry.location,entry.change,entry.response);
        }
      }
      const aliases = {
        achievements:'我的荣誉墙 目标墙 徽章 成就 荣誉收藏 个人目标 成果档案',
        lab:'实验记录 参数 实验对比',revisions:'审稿意见 回复信 修改说明',compare:'论文版本 差异 比较 Word DOCX',
        today:'首页 主界面', tasks:'甘特图 待办任务 日历',settings:'配置 偏好',literature:'论文 文献库 文献图谱 Zotero',
        pm:'项目 论文 实验',submissions:'审稿 投稿进度',time:'专注 番茄钟',usage:'使用时长',assetTrends:'资产走势 基金 收支记账',palette:'配色与收藏 科研配色库 色板 配色方案 图片取色 Origin',treasures:'配色与收藏 绘图收藏',power:'耗电'
      };
      for (const n of App.navPages()) add({type:'功能',title:n.label,page:n.page},n.page,aliases[n.page],window.CompactNav.alias(n.page));
      add({type:'功能',title:'每日计划',page:'dailyPlan'},'日程 时间段');
      add({type:'功能',title:'收支记录',page:'financeRecords'},'记账 财务与生活');
      add({type:'设置',title:'手机同步控制台',page:'settings',area:'sync'},'配对 手机连接 同步密码 天天基金');
      add({type:'设置',title:'备份和还原本地数据',page:'settings',area:'data'},'数据目录 备份 还原');
      add({type:'设置',title:'启动偏好',page:'settings',area:'general'},'动画 桌面宠物');
      add({type:'设置',title:'侧栏显示与排序',page:'settings',area:'nav'},'导航 图标');
      add({type:'设置',title:'AI 服务配置',page:'settings',area:'ai'},'模型');
    }
    this.render();
  },

  folderEntry() {
    const scoped = ['pm','lab','submissions','revisions'].includes(App.state.activePage);
    const key = scoped ? WorkbenchFlow.contextKey() : localStorage.getItem(ResearchRecords.lastKey);
    return this.entries?.find(entry=>entry.key===key && entry.folder);
  },

  render() {
    const term = quickInput.value.trim().toLocaleLowerCase();
    const tokens = term.split(/\s+/);
    const candidates = !this.scope ? (this.records||[]) : (this.records||[]).filter(r=>
      r.type===this.scope || (this.scope==='返修'&&r.type==='意见') ||
      (this.scope==='功能'&&r.type==='设置') || (this.scope==='条目'&&r.type==='进度'));

    let results;
    if (!term) {
      const recent = candidates.filter(r=>r.type==='条目');
      const actions = candidates.filter(r=>r.type==='功能' && App.defaultNavPages.has(r.page));
      const pending = candidates.filter(r=>r.type==='待办' && !r.detail.includes('已完成')).slice(0,4);
      results = this.scope ? candidates : this.paper ? recent : this.global ? [...actions,...recent] : [...recent,...pending,...actions];
    } else {
      const buckets = [[],[],[],[]];
      for (const item of candidates) {
        if (!tokens.every(word=>item.index.includes(word))) continue;
        const title = String(item.title).toLocaleLowerCase();
        const rank = title===term ? 0 : title.startsWith(term) ? 1 : title.includes(term) ? 2 : 3;
        if (buckets[rank].length<60) buckets[rank].push(item);
      }
      results = buckets.flat();
      const paths = new Set(results.map(r=>r.file).filter(Boolean));
      const found = this.files.filter(f=>!paths.has(f.path)).map(f=>({type:'文件',title:f.name,detail:f.relative,file:f.path}));
      if (!this.scope || this.scope==='文件') results.unshift(...found);
    }
    this.results = results.slice(0,60);
    this.focusIndex = 0;
    this.chosenByArrow = false;
    const box = App.el('researchQuickResults');
    const msg = this.message || this.warning || (this.results.length?'':'没有匹配记录。');
    box.innerHTML = (msg?'<p class="pm-hint">'+App.esc(msg)+'</p>':'') + this.results.map((r,i)=>
      `<button type="button" role="option" data-result="${i}" id="rq-item-${i}" aria-selected="${i===0}" tabindex="-1">
        <em>${App.esc(r.type)}</em><span><strong>${App.esc(r.title)}</strong>${r.detail?'<small>'+App.esc(r.detail)+'</small>':''}</span>
      </button>`).join('');
    if (this.results.length) quickInput.setAttribute('aria-activedescendant','rq-item-0');
    else quickInput.removeAttribute('aria-activedescendant');
    box.scrollTop=0;
  },

  move(delta) {
    if (!this.results?.length) return;
    App.el('rq-item-'+this.focusIndex)?.setAttribute('aria-selected','false');
    this.focusIndex=(this.focusIndex+delta+this.results.length)%this.results.length;
    this.chosenByArrow = true;
    const next=App.el('rq-item-'+this.focusIndex);
    next.setAttribute('aria-selected','true');
    quickInput.setAttribute('aria-activedescendant',next.id);
    next.scrollIntoView({block:'nearest'});
  },

  async searchFiles() {
    const input = document.getElementById('researchQuickInput');
    const term = input.value.trim();
    const item = this.folderEntry();
    if (!term || this.paper || !item || !window.api.pm?.findFiles) {
      this.message = !term ? '请输入要查找的文件名。' : '请先在科研条目中选择关联的文件夹。';
      this.render();
      return;
    }
    const dialog = App.el('researchQuick');
    const run = ++this.fileRun;
    this.message = '正在搜索「' + item.name + '」的文件…';
    this.render();
    let result;
    try { result = await window.api.pm.findFiles(item.key, term); }
    catch (error) { result = {ok:false,error:error.message||'查找文件失败'}; }
    if (run !== this.fileRun || !dialog.open || input.value.trim() !== term) return;
    this.files = result.files || [];
    this.message = result.ok ? '在「' + item.name + '」找到 ' + this.files.length + ' 个文件' +
      (result.limited ? '，结果达到上限' : '') : result.error;
    this.render();
  },

  async choose(index) {
    const result = this.results?.[index];
    if (!result) return;
    if (this.paper) {
      const hint = '文献《' + this.paper.title.slice(0, 200) + '》' + (this.paper.doi ? ' · DOI ' + this.paper.doi : '') + '\n可用于：';
      const previous = ResearchPM.draft(result.key);
      const draft = previous ? previous + '\n\n' + hint : hint;
      if (draft.length > 600) throw new Error('这条科研条目的草稿较长，请先保存，再添加文献用途');
      localStorage.setItem(ResearchPM.draftKey(result.key), draft);
    }
    const paper = this.paper;
    document.getElementById('researchQuick').close();
    if (result.key) {
      if (!await App.openProject(result.key, paper || result.noteId ? 'notes' : 'files')) return;
      if (paper) {
        const input = ResearchPM.noteInput();
        input?.focus();
        input?.setSelectionRange(input.value.length, input.value.length);
      } else if (result.noteId) {
        ResearchPM.revealNote(result.noteId);
      }
    } else if (result.task) await Tasks.openFromPage(result.task);
    else if (result.labId) {
      if (await App.navigate('lab')) await LabNotebook.open(result.labId);
    } else if (result.roundId) {
      await App.loadScript('js/revisions.js');
      await Revisions.openRound(result.roundId,result.entryId);
    }
    else if (result.page) {
      if (result.area) Settings.area = result.area;
      if (await App.navigate(result.page) && result.area) document.querySelector('.main').scrollTop=0;
    } else if (result.paperId) {
      Literature.activeId = result.paperId;
      Literature.graphMode = Literature.editing = false;
      Literature.activeCollection = null;
      App.el('litSearch').value='';
      App.el('litGraphView').classList.add('hidden');
      document.querySelector('#page-literature .lit-split3').classList.remove('hidden');
      if (await App.navigate('literature')) {
        const row = [...App.el('litList').querySelectorAll('.lit-item')].find(el=>el.dataset.id===result.paperId);
        row?.scrollIntoView({block:'nearest'});
      }
    } else if (result.idea) {
      App.el('ideaSearch').value='';
      if (await App.navigate('inspirations')) {
        const row=[...App.el('inspirationGrid').querySelectorAll('[data-id]')].find(el=>el.dataset.id===result.idea);
        row?.scrollIntoView({block:'center'});
        row?.animate([{outline:'2px solid #2974d0'},{outline:'2px solid transparent'}],{duration:1900});
      }
    } else if (result.submission) {
      await Submissions.openRecord(result.submission);
    } else if (result.file) {
      const opened = await window.api.pm.openFile(result.file);
      if (!opened.ok) throw new Error(opened.error);
    }
  }
};

window.ResearchQuick = ResearchQuick;

const quickDialog = document.getElementById('researchQuick');
const quickInput = document.getElementById('researchQuickInput');
const quickError = error => App.toast(error.message, 'error');
const scopeBar=document.createElement('div');
scopeBar.id='flowScopes';
scopeBar.setAttribute('role','group');
scopeBar.setAttribute('aria-label','按记录类型筛选');
scopeBar.hidden=true;
scopeBar.innerHTML=['','功能','条目','待办','实验','投稿','返修','文献','文件','灵感'].map(scope=>
  `<button type="button" data-scope="${scope}">${scope||'全部'}</button>`).join('');
quickInput.after(scopeBar);
scopeBar.onclick=e=>{
  const b=e.target.closest('button');
  if (!b) return;
  ResearchQuick.scope=b.dataset.scope;
  for (const item of scopeBar.children) item.setAttribute('aria-pressed',String(b===item));
  ResearchQuick.message='';
  ResearchQuick.render();
  quickInput.focus();
};
quickInput.setAttribute('role','combobox');
quickInput.setAttribute('aria-controls','researchQuickResults');
quickInput.setAttribute('aria-autocomplete','list');
quickInput.setAttribute('aria-expanded','true');
App.el('researchQuickResults').setAttribute('role','listbox');
document.getElementById('openResearchQuick').addEventListener('click', () => ResearchQuick.open().catch(quickError));
document.getElementById('closeResearchQuick').addEventListener('click', () => quickDialog.close());
quickDialog.addEventListener('close', () => {
  if (quickDialog.open) return;
  ResearchQuick.run++;
  ResearchQuick.entries = [];
  ResearchQuick.records = [];
  ResearchQuick.files = [];
  ResearchQuick.paper = null;
  ResearchQuick.warning = '';
  ResearchQuick.results = [];
});
quickInput.addEventListener('compositionend', () => ResearchQuick.render());
quickInput.addEventListener('input', event => {
  ResearchQuick.fileRun++;
  ResearchQuick.files = [];
  ResearchQuick.message = '';
  if (!event.isComposing) ResearchQuick.render();
});
quickInput.addEventListener('keydown', event => {
  if (event.isComposing || event.keyCode === 229) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    quickDialog.close();
    return;
  }
  if (event.key === 'Enter') {
    event.preventDefault();
    if (!ResearchQuick.paper && (event.ctrlKey || (!ResearchQuick.global && !ResearchQuick.chosenByArrow &&
        !ResearchQuick.message && ResearchQuick.folderEntry() && quickInput.value.trim()))) {
      if (ResearchQuick.global && ResearchQuick.scope && ResearchQuick.scope!=='文件') scopeBar.querySelector('[data-scope="文件"]').click();
      ResearchQuick.searchFiles().catch(quickError);
    } else ResearchQuick.choose(ResearchQuick.focusIndex).catch(quickError);
  } else if (event.key==='ArrowDown' || event.key==='ArrowUp') {
    event.preventDefault();
    ResearchQuick.move(event.key==='ArrowDown'?1:-1);
  }
});
document.getElementById('researchQuickResults').addEventListener('click', event => {
  const result = event.target.closest('[data-result]');
  if (result) ResearchQuick.choose(Number(result.dataset.result)).catch(quickError);
});
document.addEventListener('keydown', event => {
  const key = event.key.toLowerCase();
  if (event.ctrlKey && !event.altKey && !event.shiftKey && ['p','k'].includes(key) && !event.isComposing) {
    event.preventDefault();
    if (document.querySelector('dialog[open],.modal-mask:not(.hidden)')) return;
    ResearchQuick.open(null,key==='k').catch(quickError);
  }
});
