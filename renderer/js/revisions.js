'use strict';

// One saved revision record per round. Submissions are a read-only source of
// reviewer opinions. A draft is keyed by both round and opinion and lives
// across page changes until saved or explicitly discarded.
(() => {
  const root = () => document.getElementById('page-revisions');
  const q = sel => root().querySelector(sel);
  const store = () => window.api.store;
  const uid = () => crypto.randomUUID();
  const esc = val => App.esc(String(val ?? ''));
  const text = val => String(val ?? '').trim();
  const lower = val => text(val).toLocaleLowerCase();
  const option = (id, label, selected) =>
    `<option value="${esc(id)}"${id === selected ? ' selected' : ''}>${esc(label)}</option>`;
  const opts = (rows, current) => rows.map(([id, label]) => option(id, label, current)).join('');
  const sev = [['major','主要意见'], ['minor','次要意见'], ['editor','编辑意见']];
  const modes = [['revised','修改稿件'], ['explained','仅作说明']];
  const sorted = rows => rows.slice().sort((a,b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
  function papers() {
    const latest = new Map();
    for (const row of sorted(state.rows)) {
      const selected = lastRound.get(row.paperId);
      const previous = latest.get(row.paperId);
      if (!previous || row.id===selected || (previous.id!==selected && row.round>previous.round)) latest.set(row.paperId,row);
    }
    return [...latest.values()];
  }
  const rounds = id => state.rows.filter(r => r.paperId === id).sort((a,b) => b.round - a.round);
  const current = () => state.rows.find(r => r.id === state.id);
  const linked = id => state.rows.filter(r => r.submissionId === id).sort((a,b) => b.round - a.round);
  const state = { rows:[], sources:[], id:null, entry:null, filter:'all', search:'', reviewer:'', excerpt:null };
  const drafts = new Map();
  const lastRound = new Map(), lastOpinion = new Map();
  // A recently recycled round may still be restored. Don't suggest its
  // number again while this window remembers it.
  const recycledNumbers = new Map();
  const draftFor = r => drafts.get(r.id) || new Map();
  const entries = r => r.entries.map(e => draftFor(r).get(e.id)?.local || e);
  const getEntry = r => entries(r).find(e => e.id === state.entry);
  const selected = (id, at) => id === at ? 'true' : 'false';
  const action = (key,label,cls='',attrs='') =>
    `<button type="button" class="rv-btn ${cls}" data-rv="${key}" ${attrs}>${label}</button>`;
  const isOpen = () => App.state.activePage === 'revisions';
  function paperLabels(all) {
    const counts = new Map();
    for (const x of all) counts.set(text(x.title),(counts.get(text(x.title)) || 0)+1);
    return r => [
      counts.get(text(r.title))>1 ? '记录 '+String(r.paperId).slice(-6) : '',
      r.title || '未命名稿件',r.manuscriptId
    ].filter(Boolean).join(' · ');
  }
  const notify = (msg,type='info') => {
    const error = q('#rvError');
    if (q('#rvDialog')?.open && error) {
      error.hidden = false;
      error.textContent = msg;
      error.classList.toggle('rv-fail', type === 'error');
    } else App.toast(msg, type, type === 'ok' ? 1600 : 3800);
  };
  function omissions(e) {
    const list = [];
    if (!text(e.reviewer)) list.push('审稿人');
    if (!text(e.comment)) list.push('意见原文');
    if (e.mode !== 'explained') {
      if (!text(e.location)) list.push('修改位置');
      if (!text(e.change)) list.push('修改内容');
    }
    if (!text(e.response)) list.push('作者回复');
    return list;
  }
  const resolved = e => e.done && !omissions(e).length;
  const discrepancy = (r,e) => {
    const draft = draftFor(r).get(e.id);
    return draft && JSON.stringify(draft.base) !== JSON.stringify(r.entries.find(x => x.id === e.id));
  };
  let loading = 0, busy = false, dialogSubmit = null;

  function currentContext() {
    const r = current();
    if (!r) return null;
    const source = state.sources.find(s=>s.id===r.submissionId);
    return {
      title:r.title, round:r.round, id:r.id, entryId:getEntry(r)?.id || null,
      submissionId:r.submissionId || '', projectKey:source?.projectKey || ''
    };
  }

  function lastViewed(rows) {
    return rows.find(r => lastRound.get(r.paperId) === r.id) || rows[0];
  }

  function choose(r, entryId) {
    state.id = r?.id;
    const wanted = entryId || lastOpinion.get(r?.id);
    state.entry = r?.entries.find(e => e.id === wanted)?.id || r?.entries[0]?.id || null;
    state.filter = 'all';
    state.search = state.reviewer = '';
  }

  async function loadSources() {
    const data = await store().list('submissions');
    return sorted(data).map(s => ({
      id:s.id,title:s.title,journal:s.journal,manuscriptId:s.manuscriptId,deadline:s.deadline,
      projectKey:App.submissionProject?.(s) || s.projectKey || '',comments:Array.isArray(s.comments) ? s.comments : []
    }));
  }

  async function render() {
    const ticket = ++loading;
    const [rows,sources] = await Promise.all([
      store().list('revisions'),
      loadSources().catch(() => null)
    ]);
    if (ticket !== loading || !isOpen()) return;
    state.sources = sources || [];
    if (!sources) App.toast('投稿记录暂时无法读取，仍可使用已有返修。','error');
    // Keep a deleted entry's previous snapshot visible until a guarded save
    // gives the user a chance to rescue the draft as a new opinion.
    state.orphans = new Set();
    for (const previous of state.rows) {
      const map = draftFor(previous);
      if (!map.size) continue;
      const i = rows.findIndex(row => row.id === previous.id);
      const absent = previous.entries.filter(e=>i<0 || !rows[i].entries.some(other=>other.id===e.id));
      if (absent.some(e=>map.has(e.id))) {
        absent.forEach(e=>state.orphans.add(e.id));
        if (i<0) rows.push(previous);
        else rows[i] = previous;
      }
    }
    state.rows = sorted(rows);
    if (!current()) choose(state.rows[0]);
    else if (!getEntry(current())) state.entry = current().entries[0]?.id || null;
    paint();
  }

  function paint() {
    const host = root(), r = current();
    if (r) lastRound.set(r.paperId,r.id);
    const otherDrafts = state.rows.filter(x => x !== r && draftFor(x).size);
    host.innerHTML = `
      <div class="rv-head">
        <div><h1>返修工作台</h1>${r?'':'<p>按轮次整理审稿意见、论文修改和逐条回复</p>'}</div>
        <div class="rv-actions">
          ${action('bin','回收站','','title="恢复已删除的返修和审稿意见"')}
          ${action('compare','论文对比')}
          ${r || state.sources.length ? action('new',state.sources.length?'＋ 新建或导入':'＋ 新建返修',r ? '' : 'rv-primary') : ''}
          ${r ? action('letter','预览回复信','rv-primary',r.entries.length ? '' : 'disabled') : ''}
        </div>
      </div>
      ${otherDrafts.length ? `<div class="rv-strip rv-row"><span>其他轮次仍有未保存的草稿</span>
        ${otherDrafts.map(x=>action('draft',esc(x.title.slice(0,34))+' · 第 '+Number(x.round)+' 轮 ('+draftFor(x).size+')','rv-link',`data-key="${esc(x.id)}"`)).join('')}
      </div>` : ''}
      ${state.excerpt ? `<div class="rv-strip rv-row"><span>已从论文对比带入一个片段</span>
        ${action('attach','选择关联意见','rv-link',r?.entries.length || state.rows.some(x=>x.entries.length) ? '' : 'disabled')}
        ${action('dismiss','取消关联','rv-link')}</div>` : ''}
      ${r ? savedWorkspace(r) : firstUse()}
      <dialog id="rvDialog" aria-labelledby="rvDialogTitle"></dialog>`;
    if (r) {
      renderList(r);
      renderEditor(r);
      revealInList();
    }
    host.onclick = event => {
      const button = event.target.closest('button[data-rv]');
      if (button && !busy && !button.disabled) run(() => click(button.dataset.rv, button.dataset.key));
    };
    host.oninput = event => {
      const el = event.target;
      if (!r || el.closest('dialog')) return;
      if (el.id === 'rvSearch') {
        state.search = el.value;
        if (!event.isComposing) renderList(r);
      } else if (el.closest('#rvEditor') && el.dataset.field) {
        recordField(r, el);
      }
    };
    host.onchange = event => {
      const el = event.target;
      if (!r || el.closest('dialog')) return;
      if (busy) {
        if (el.id === 'rvPaper') el.value = r.paperId;
        if (el.id === 'rvRound') el.value = r.id;
        return;
      }
      if (el.id === 'rvPaper') { choose(lastViewed(rounds(el.value))); paint(); }
      if (el.id === 'rvRound') { choose(state.rows.find(x => x.id === el.value)); paint(); }
      if (el.id === 'rvReviewerFilter') { state.reviewer = el.value; renderList(r); }
    };
    host.onkeydown = event => {
      if (!r || event.target.closest('dialog') || event.isComposing || event.keyCode === 229) return;
      if (event.ctrlKey && event.key === 'Enter') {
        event.preventDefault();
        if (!busy && draftFor(r).size) run(() => saveDrafts(r));
      }
    };
    if (q('#rvSearch')) q('#rvSearch').oncompositionend = () => renderList(r);
  }

  function firstUse() {
    return `<div class="rv-welcome">
      <section class="rv-card rv-start">
        <svg viewBox="0 0 52 52" aria-hidden="true"><rect x="6" y="6" width="40" height="40" rx="10" fill="#dfebfc"/>
        <g fill="white" stroke="#1859b6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M16 13h15l6 6v20H16z"/><path d="M31 13v7h6M21 25h11M21 30h4"/><path d="m27 34 3 3 8-9" fill="none" stroke="#087769" stroke-width="3"/></g></svg>
        <h2>开始第一轮返修</h2>
        <p>直接粘贴编辑或审稿人的意见，按条填写处理方式和回复。导出前可以逐项检查缺漏。</p>
        <div>${action('standalone','新建独立稿件','rv-primary')}</div>
      </section>
      <section class="rv-card rv-start">
        <h2>从投稿记录导入</h2>
        <p>导入会保留审稿人、原文、修改位置和已有回复。原投稿记录保持不变。</p>
        ${state.sources.length ? state.sources.slice(0,4).map(s => `<button class="rv-source" data-rv="from" data-key="${esc(s.id)}" type="button">
          <span>${esc(s.title || '未命名稿件')}<small>${esc(s.journal || '期刊未填')} · ${s.comments.length} 条意见</small></span><b>导入 ›</b></button>`).join('') :
          `<div class="rv-note">还没有可导入的投稿记录。</div>`}
        ${state.sources.length>4 ? action('new','查看全部投稿','rv-link') : action('submissions','打开投稿追踪 →','rv-link')}
      </section>
    </div>`;
  }

  function savedWorkspace(r) {
    const all = papers();
    const paperLabel = paperLabels(all);
    const list = entries(r);
    const reviewers = [...new Set(list.map(e => e.reviewer).filter(Boolean))];
    const label = x => `第 ${x.round} 轮` + (x.id!==r.id && draftFor(x).size?' · 草稿':'');
    const source = state.sources.find(s => s.id === r.submissionId);
    return `<section class="rv-card rv-overview">
      <div class="rv-meta">
        <div class="rv-pick">
          <select id="rvPaper" aria-label="切换稿件" title="${esc(paperLabel(r))}">${all.map(x => option(x.paperId,paperLabel(x),r.paperId)).join('')}</select>
          <select id="rvRound" aria-label="切换轮次">${rounds(r.paperId).map(x=>option(x.id,label(x),r.id)).join('')}</select>
          ${action('edit','编辑本轮','rv-link')}${action('next','＋ 新一轮','rv-link')}
        </div>
        <div class="rv-row rv-info">
          <span class="rv-metadata">${esc([r.manuscriptId,r.journal].filter(Boolean).join(' · ') || (!r.submissionId?'独立稿件':''))}</span>
          ${r.deadline ? `<span class="${r.deadline<App.todayStr()?'rv-warn':''}">${esc(r.deadline)} 截止</span>` : ''}
          ${source ? action('submissions','原投稿','rv-link')+action('project',source.projectKey?'科研条目':'未关联科研条目','rv-link')+action('import','补入新意见','rv-link') :
            r.submissionId ? '<span class="rv-muted">原投稿暂不可用，仍可编辑本轮</span>' : ''}
        </div>
      </div>
      <div class="rv-round-tools">
        <div id="rvProgress"></div>
        <div class="rv-actions">
          ${action('deleteRound','删除本轮','rv-small rv-remove','title="仅将当前轮次和本轮意见移入回收站"')}
          ${action('deletePaper','删除整篇','rv-small rv-remove','title="将此稿件的全部返修轮次移入回收站，保留投稿记录"')}
        </div>
      </div>
    </section>
    <div class="rv-layout">
      <aside class="rv-card rv-index">
        <div class="rv-row rv-between"><h2>审稿意见</h2>${action('add','＋ 添加意见','rv-primary')}</div>
        <input class="rv-control" type="search" id="rvSearch" value="${esc(state.search)}" aria-label="搜索意见" placeholder="搜索原文、修改或回复">
        <select class="rv-control" aria-label="筛选审稿人" id="rvReviewerFilter">${option('','全部审稿人',state.reviewer)+reviewers.map(name=>option(name,name,state.reviewer)).join('')}</select>
        <div id="rvFilters" class="rv-filters"></div>
        ${action('clearFilters','清除筛选，显示当前意见','rv-link','hidden')}
        <div id="rvList"></div>
      </aside>
      <section id="rvEditor" class="rv-card"></section>
    </div>`;
  }

  function renderList(r) {
    const all = entries(r);
    const n = all.filter(resolved).length, missing = all.filter(e=>omissions(e).length).length;
    q('#rvProgress').innerHTML = `<div class="rv-row rv-between"><span><b>${n} / ${all.length}</b> 已完成</span>
        ${action('gaps',missing ? `${missing} 项有缺漏 ›` : '检查缺漏','rv-link',all.length ? '' : 'disabled')}
      </div><progress value="${n}" max="${all.length||1}" aria-label="返修完成进度"></progress>`;
    q('#rvFilters').innerHTML = [['all','全部',all.length],['todo','待处理',all.length-n],['gaps','缺漏',missing]]
      .map(([id,title,count])=>action('filter',title+' '+count,'',`data-key="${id}" aria-pressed="${selected(id,state.filter)}"`)).join('');
    const query = lower(state.search);
    const box = q('#rvList'), top = box.scrollTop;
    const visible = new Set();
    box.innerHTML = all.map((e,i)=>{
      const gaps = omissions(e);
      if (state.reviewer && state.reviewer !== e.reviewer) return '';
      if ((state.filter==='todo'&&resolved(e)) || (state.filter==='gaps'&&!gaps.length)) return '';
      if (query && ![e.reviewer,e.location,e.comment,e.change,e.response].some(v=>lower(v).includes(query))) return '';
      visible.add(e.id);
      const status = resolved(e) ? '完成' : gaps.length ? '缺 '+gaps.length+' 项' : '待确认';
      return `<button class="rv-item" type="button" data-rv="select" data-key="${esc(e.id)}" aria-pressed="${selected(e.id,state.entry)}">
        <span class="rv-row"><b>${i+1}. ${esc(e.reviewer || '未填审稿人')}</b><em class="${resolved(e)?'rv-done':gaps.length?'rv-warn':''}">${status}</em></span>
        <span class="rv-snippet">${esc(e.comment || '未填意见原文')}</span>
        ${draftFor(r).has(e.id)?'<small>未保存</small>':''}</button>`;
    }).join('') || `<p class="rv-muted">${all.length?'当前筛选下没有意见。':'添加单条意见，或按编号批量导入。'}</p>`;
    state.visible = visible;
    q('[data-rv=clearFilters]').hidden = !state.entry || visible.has(state.entry);
    box.scrollTop = top;
    syncArrows(r);
  }

  function revealInList() {
    const item=q('#rvList [aria-pressed=true]'), list=q('#rvList');
    if (!item) return;
    const wanted=item.getBoundingClientRect(), box=list.getBoundingClientRect();
    if (wanted.top < box.top) list.scrollTop+=wanted.top-box.top;
    else if (wanted.bottom>box.bottom) list.scrollTop+=wanted.bottom-box.bottom;
  }

  function syncArrows(r) {
    const at = r.entries.findIndex(e=>e.id===state.entry);
    for (const [key,step] of [['prev',-1],['following',1]]) {
      const button=q('[data-rv='+key+']');
      if (!button) continue;
      let i=at+step;
      while (r.entries[i] && !state.visible.has(r.entries[i].id)) i+=step;
      button.disabled=!r.entries[i];
      button.dataset.key=r.entries[i]?.id || '';
    }
  }

  function renderEditor(r) {
    const e = getEntry(r), el = q('#rvEditor');
    q('[data-rv=compare]').title = e ? '对比论文版本，将修改片段带回本条审稿意见' : '打开论文版本对比';
    if (!e) {
      el.innerHTML = `<div class="rv-blank"><h2>这一轮还没有意见</h2><p>可按审稿人粘贴整组编号意见，导入前可查看拆分结果。</p>
        ${action('add','添加第一条意见','rv-primary')}</div>`;
      return;
    }
    lastOpinion.set(r.id,e.id);
    const field = (name,label,placeholder,rows) => `<label class="rv-field"><span>${label}</span>
      ${rows ? `<textarea class="rv-control" rows="${rows}" data-field="${name}" placeholder="${placeholder}">${esc(e[name])}</textarea>` :
      `<input class="rv-control" data-field="${name}" placeholder="${placeholder}" value="${esc(e[name])}">`}</label>`;
    const index = r.entries.findIndex(x => x.id === e.id);
    el.innerHTML = `<div class="rv-row rv-between rv-toolbar">
        <div class="rv-actions">
          <h2>意见 ${index+1} <small> / ${r.entries.length}</small></h2>
          ${action('prev','上一条','rv-small')}
          ${action('following','下一条','rv-small')}
        </div>
        <div class="rv-actions">
          <label class="rv-tick"><input type="checkbox" data-field="done" ${e.done?'checked':''}> 已核对</label>
          ${action('save','保存本轮','rv-primary','title="保存本轮全部修改（Ctrl + Enter）"')}
        </div>
      </div>
      <div class="rv-form">
        <div class="rv-status">
          <div id="rvCheck" role="status"></div>
          <div class="rv-actions">
            ${action('discard','撤销本条修改','rv-link')}
            ${action('delete','删除本条','rv-small rv-remove','title="将当前审稿意见和回复移入回收站"')}
          </div>
        </div>
        <div class="rv-grid">
          ${field('reviewer','审稿人','Reviewer #1')}
          <label class="rv-field"><span>类别</span><select class="rv-control" data-field="severity">${opts(sev,e.severity)}</select></label>
          <label class="rv-field"><span>处理方式</span><select class="rv-control" data-field="mode">${opts(modes,e.mode)}</select></label>
        </div>
        ${field('comment','意见原文','保留编辑或审稿人的原始意见',3)}
        ${field('location','修改位置','例如 第 5 页，第 128–136 行，图 3b')}
        ${field('change','修改内容','记录新增实验、修订后的表述或其他变动',3)}
        ${field('response','作者回复','说明如何回应这条意见，或解释保留原文的理由',4)}
        <small id="rvDraftHint" hidden>草稿可跨页保留，退出前请保存（Ctrl + Enter）</small>
      </div>`;
    syncArrows(r);
    updateCheck(r);
  }

  function updateCheck(r) {
    const e = getEntry(r);
    if (!e) return;
    const absent = omissions(e), conflict = discrepancy(r,e);
    const currentDraft = draftFor(r).get(e.id);
    q('#rvCheck').innerHTML = conflict ? `<div class="rv-strip">这条意见有其他更新，草稿已保留。
      ${action('latest','查看最新内容','rv-link')}${action('override','确认保留草稿','rv-link')}</div>` :
      absent.length ? `<span class="rv-warn">待补充</span>${absent.map(name=>action('focus',name,'rv-link',`data-key="${name}"`)).join('')}` :
        e.done ? '<span class="rv-done">已核对，内容齐全</span>' : '内容齐全，待核对';
    const count = draftFor(r).size;
    q('#rvDraftHint').hidden = !count;
    q('[data-rv="save"]').disabled = !count;
    q('[data-rv="save"]').textContent = count ? `保存本轮 (${count})` : '已保存';
    q('[data-rv="discard"]').hidden = !currentDraft;
    for (const name of ['location','change']) {
      q('[data-field="'+name+'"]').closest('label').querySelector('span').textContent =
        (name==='change'?'修改内容':'修改位置') + (e.mode==='explained'?'（可选）':'');
    }
  }

  function setDraft(r, item) {
    const map = draftFor(r), key = item.id;
    const base = map.get(key)?.base || r.entries.find(e=>e.id===key);
    if (JSON.stringify(base)===JSON.stringify(item)) map.delete(key);
    else map.set(key,{base,local:item});
    if (map.size) drafts.set(r.id,map);
    else drafts.delete(r.id);
  }

  function recordField(r, el) {
    if (current() !== r || !state.entry) return;
    const e = getEntry(r), key = el.dataset.field;
    setDraft(r,{...e,[key]:el.type==='checkbox'?el.checked:el.value});
    updateCheck(r);
    clearTimeout(state.redraw);
    state.redraw = setTimeout(() => {
      if (current()===r && q('#rvList')) renderList(r);
    }, 160);
  }

  async function run(handler) {
    if (busy) return;
    busy = true;
    try { await handler(); }
    catch (error) { notify(error.message || '本次操作未完成，请重试。','error'); }
    finally { busy = false; }
  }

  function closeDialog() {
    const d = q('#rvDialog');
    if (d?.open) d.close();
    dialogSubmit = null;
  }

  function dialog(title, html, ok, submit, wide = false) {
    closeDialog();
    const d = q('#rvDialog');
    d.className = wide?'rv-wide':'';
    d.innerHTML = `<form>
      <header><h2 id="rvDialogTitle">${esc(title)}</h2>${action('close','×','rv-x','aria-label="关闭"')}</header>
      <div id="rvDialogBody">${html}</div>
      <div id="rvError" role="alert" hidden></div>
      <footer>${action('close',ok?'取消':'关闭')}${ok?`<button type="submit" id="rvConfirm" class="rv-btn rv-primary">${esc(ok)}</button>`:''}</footer>
    </form>`;
    dialogSubmit = submit;
    d.onsubmit = event => {
      event.preventDefault();
      if (dialogSubmit && !busy) run(dialogSubmit);
    };
    d.oncancel = e => { if (busy) e.preventDefault(); };
    d.showModal();
  }

  // A guarded write is always relative to the snapshot which supplied the form.
  // New drafts never overwrite a changed row in storage automatically.
  async function persist(r, patch) {
    const record = await store().update('revisions', r.id, { ...patch, revision:uid() },
      { updatedAt:r.updatedAt, revision:r.revision });
    if (!record) throw new Error('该轮返修已在其他窗口删除。请先复制仍需保留的内容。');
    state.rows = state.rows.map(x=>x.id===r.id?record:x);
    return record;
  }

  async function saveDrafts(r) {
    const map = draftFor(r);
    if (!map.size) return true;
    const conflict = entries(r).find(e=>discrepancy(r,e));
    if (conflict) {
      choose(r,conflict.id);
      paint();
      notify('有其他位置的更新，请核对后保存。','error');
      return false;
    }
    const patches = new Map(map);
    if ([...patches.keys()].some(id=>!r.entries.some(e=>e.id===id))) throw new Error('一条意见已被删除，原草稿仍在本窗口中。请重新打开本轮核对。');
    const frozen = entries(r);
    const scroll = q('#rvList')?.scrollTop || 0;
    let updated;
    try { updated = await persist(r,{entries:frozen}); }
    catch (err) {
      const indexed = await store().list('revisions');
      const latest = indexed.find(x=>x.id===r.id);
      if (!latest) {
        if (!confirm('该轮返修已在其他位置删除。将未保存的草稿另存为独立稿件？')) return false;
        const copy = await store().create('revisions',{
          title:'恢复的草稿 · '+r.title,paperId:uid(),submissionId:'',revision:uid(),
          journal:r.journal,manuscriptId:r.manuscriptId,round:r.round,deadline:r.deadline,opening:r.opening,
          entries:[...map.values()].map(({local})=>({...local,id:uid(),sourceId:''}))
        });
        drafts.delete(r.id);
        state.rows = [copy,...state.rows.filter(x=>x.id!==r.id)];
        choose(copy); paint(); notify('草稿已另存为独立稿件。','ok');
        return true;
      }
      if (latest.revision!==r.revision || latest.updatedAt!==r.updatedAt) {
        // If a particular entry disappeared, its draft can be recovered as a new entry.
        const deleted = [...patches.values()].filter(d=>!latest.entries.some(e=>e.id===d.local.id));
        if (deleted.length) {
          const proceed = confirm('有意见已在其他位置删除。将相应草稿作为新意见另存，并保留其他草稿？');
          if (proceed) {
            const copies = deleted.map(d=>({...d.local,id:uid(),sourceId:''}));
            await persist(latest,{entries:[...latest.entries,...copies]});
            deleted.forEach(d=>map.delete(d.local.id));
            choose(current(),copies[0].id);
            paint();
            notify('已将草稿保存为新意见。其他未保存的内容请继续核对。');
          }
          return false;
        }
        state.rows = state.rows.map(x=>x.id===r.id ? latest : x);
        const clash = entries(latest).find(e=>discrepancy(latest,e));
        choose(latest,clash?.id || state.entry);
        paint();
        notify('已读取最新返修，草稿仍保留。请核对后重新保存。','error');
        return false;
      }
      throw err;
    }
    for (const [key,value] of patches) {
      if (map.get(key)===value) map.delete(key);
      else if (map.has(key)) map.get(key).base = updated.entries.find(e=>e.id===key);
    }
    if (!map.size) drafts.delete(r.id);
    if (state.id===r.id) {
      paint();
      q('#rvList').scrollTop=scroll;
    }
    notify('已保存本轮修改','ok');
    return !map.size;
  }

  function sourceEntries(s) {
    return s.comments.filter(c=>c && typeof c==='object').map((c,i) => ({
      id:uid(),sourceId:c.id ? String(c.id) : 'legacy-'+i+'-'+text(c.comment || c.text),
      reviewer:text(c.reviewer)||'Reviewer #1',severity:sev.some(x=>x[0]===c.severity)?c.severity:'major',
      comment:text(c.comment || c.text),response:text(c.response),location:text(c.location),
      change:text(c.change),mode:'revised',done:!!c.done
    }));
  }

  function newRound(mode, sourceId) {
    const base = current(), fresh = mode==='new', edit=mode==='edit';
    const input = (label,id,value='',attrs='') => `<label class="rv-field"><span>${label}</span><input id="${id}" class="rv-control" value="${esc(value)}" ${attrs}></label>`;
    const original = fresh?{}:base;
    const n = fresh ? 1 : edit ? base.round : 1+Math.max(recycledNumbers.get(base.paperId)||0,...rounds(base.paperId).map(r=>r.round));
    dialog(edit?'编辑本轮信息':fresh?'新建返修':'开始新一轮返修',
      `<div class="rv-form">
       ${fresh && state.sources.length ? `<label class="rv-field"><span>稿件来源</span>
        <select id="rvOrigin" class="rv-control">${option('','独立稿件',sourceId)}
        ${state.sources.map(s=>option(s.id,(linked(s.id).length?'[已有返修] ':'')+s.title+' · '+s.comments.length+' 条意见',sourceId)).join('')}</select></label>`:''}
       <p class="rv-note" id="rvOriginHint" hidden></p>
       ${input('论文标题','rvTitle',original.title,'required maxlength="700" placeholder="填写论文标题"')}
       <div class="rv-pair">${input('期刊','rvJournal',original.journal)}${input('稿件编号','rvManuscript',original.manuscriptId)}</div>
       <div class="rv-pair">${input('返修轮次','rvNumber',n,'type="number" required min="1" max="999" step="1"')}
       ${input('截止日期','rvDeadline',mode==='next'?'':original.deadline,'type="date"')}</div>
       <label class="rv-field"><span>回复信开头（可选）</span><textarea class="rv-control" rows="3" id="rvOpening" placeholder="致编辑和审稿人的简短说明">${esc(edit?base.opening:'')}</textarea></label>
       ${mode==='next'?'<p class="rv-note">保留本轮已有记录。新一轮从空白意见清单开始。</p>':''}
      </div>`, edit?'保存信息':'创建返修', async()=>{
        const s = state.sources.find(x=>x.id===q('#rvOrigin')?.value);
        const found = s && linked(s.id)[0];
        if (found) { choose(found); closeDialog(); paint(); return; }
        const info = {
          title:text(q('#rvTitle').value),journal:text(q('#rvJournal').value),
          manuscriptId:text(q('#rvManuscript').value),round:Number(q('#rvNumber').value),
          deadline:q('#rvDeadline').value,opening:text(q('#rvOpening').value)
        };
        if (!info.title) throw new Error('请填写论文标题。');
        if (!fresh && rounds(base.paperId).some(x=>x.round===info.round && (!edit||x.id!==base.id))) throw new Error('此轮次已经存在，请换一个轮次。');
        const model = edit ? await persist(base,info) : await store().create('revisions',{
          ...info,revision:uid(), paperId:fresh?uid():base.paperId,
          submissionId:fresh?s?.id || '':base.submissionId,entries:s ? sourceEntries(s) : []
        });
        if (!edit) state.rows.unshift(model);
        choose(model,edit?state.entry:null);
        closeDialog(); paint();
      });
    const originForms = new Map();
    let previousSource = sourceId || '';
    const sourceFields = [['rvTitle','title'],['rvJournal','journal'],['rvManuscript','manuscriptId'],
      ['rvDeadline','deadline'],['rvNumber','round'],['rvOpening','opening']];
    const fill = () => {
      const s = state.sources.find(x=>x.id===q('#rvOrigin')?.value);
      const has = s && linked(s.id).length;
      const hint = q('#rvOriginHint');
      hint.hidden = !s;
      hint.textContent = !s?'':has?'这篇稿件已有返修记录，可以直接打开。':
        `将复制 ${s.comments.length} 条审稿意见。修改仅保存在返修工作台。`;
      const values = originForms.get(previousSource) || s || {};
      for (const [id,key] of sourceFields) {
        q('#'+id).value = values[key] ?? (key==='round'?1:'');
      }
      q('#rvConfirm').textContent = has?'打开已有返修':'创建返修';
      for (const input of q('#rvDialogBody').querySelectorAll('input,textarea')) input.disabled=!!has;
    };
    if (q('#rvOrigin')) {
      q('#rvOrigin').onchange=event=>{
        originForms.set(previousSource,Object.fromEntries(sourceFields.map(([id,key])=>[key,q('#'+id).value])));
        previousSource = event.target.value;
        fill();
      };
      if (sourceId) fill();
    }
    if (!sourceId) q('#rvTitle').focus();
  }

  async function appendEntries(r, additions) {
    if (!additions.length) throw new Error('请先填写意见原文。');
    const updated = await persist(r,{entries:[...r.entries,...additions]});
    closeDialog();choose(updated,additions[0].id);
    paint();
    revealInList();
    notify('已添加 '+additions.length+' 条意见','ok');
  }

  function addOpinion(r) {
    const parse = () => {
      const raw = text(q('#rvRaw').value);
      if (!raw) return [];
      if (!q('#rvSplit').checked) return [raw];
      const numbered = raw.split(/\n(?=[ \t]*(?:\d+[.、)）]|(?:comment|question|Q|major|minor)\s*#?\s*\d+\b|意见\s*\d+|[\(（]\d+[\)）]))/i);
      return (numbered.length>1 ? numbered : raw.split(/\n\s*\n+/)).map(text).filter(Boolean);
    };
    dialog('添加审稿意见',`<div class="rv-form">
      <div class="rv-pair"><label class="rv-field"><span>审稿人</span>
        <input id="rvBy" required class="rv-control" list="rvNames" value="${esc(state.reviewer||getEntry(r)?.reviewer||'Reviewer #1')}">
        <datalist id="rvNames">${[...new Set(entries(r).map(e=>e.reviewer).concat(['Reviewer #1','Reviewer #2','Editor']))].map(n=>option(n,n)).join('')}</datalist>
      </label>
      <label class="rv-field"><span>类别</span><select id="rvSeverity" class="rv-control">${opts(sev,'major')}</select></label></div>
      <label class="rv-field"><span>意见原文</span><textarea id="rvRaw" required class="rv-control" rows="7" placeholder="粘贴这位审稿人的意见，可保留原有段落"></textarea></label>
      <label class="rv-tick"><input type="checkbox" id="rvSplit"> 批量拆分，优先识别行首编号，也可以用空行分开</label>
      <ol class="rv-parts" id="rvParts" hidden></ol></div>`,'添加意见',()=>{
        const reviewer = text(q('#rvBy').value), severity=q('#rvSeverity').value;
        if (!reviewer) throw new Error('请填写审稿人。');
        return appendEntries(r,parse().map(comment=>({
          id:uid(),reviewer,severity,comment,location:'',change:'',response:'',done:false,mode:'revised'
        })));
      });
    const preview = () => {
      const rows = parse();
      q('#rvConfirm').textContent = '添加 '+rows.length+' 条意见';
      q('#rvConfirm').disabled = !rows.length;
      q('#rvParts').hidden = rows.length<2;
      q('#rvParts').innerHTML = rows.length>1 ? rows.map(v=>`<li>${esc(v.slice(0,150))}</li>`).join('') : '';
    };
    q('#rvRaw').oninput = q('#rvSplit').onchange = preview;
    q('#rvRaw').focus(); preview();
  }

  async function supplement(r) {
    const sources = await loadSources();
    if (!isOpen() || current() !== r) return;
    state.sources = sources;
    const source = state.sources.find(s=>s.id===r.submissionId);
    if (!source) throw new Error('未找到原投稿。已保存的返修不受影响。');
    const used = new Set(linked(source.id).flatMap(x=>x.entries.map(e=>e.sourceId).filter(Boolean)));
    const additions = sourceEntries(source).filter(e=>!used.has(e.sourceId));
    if (!additions.length) return notify('没有新的审稿意见，已有的回复和修改均已保留。');
    dialog('补入投稿意见',`<p class="rv-note">仅导入其他轮次和本轮均未导入的意见。原稿和已有回复保持不变。</p>
      <ol class="rv-parts">${additions.map((e,i)=>`<li><label><input type="checkbox" checked data-pick="${i}"> ${esc(e.reviewer)} · ${esc(e.comment)}</label></li>`).join('')}</ol>`,
      '导入所选意见',()=>appendEntries(r,[...q('#rvDialog').querySelectorAll('[data-pick]:checked')].map(box=>additions[+box.dataset.pick])));
  }

  function letterBlocks(r, en) {
    const title = en ? 'Response to Reviewers' : '审稿意见逐条回复';
    const blocks = [{kind:'title',text:title}];
    const line = (value, kind='p') => { if (text(value)) blocks.push({kind,text:text(value)}); };
    line(r.title,'heading');
    line([r.journal,r.manuscriptId,(en?'Round ':'第 ')+r.round+(en?'':' 轮')].filter(Boolean).join(' · '));
    line(r.opening);
    const groups = new Map();
    for (const e of entries(r)) {
      const who = text(e.reviewer) || (en?'[Reviewer missing]':'[审稿人待补充]');
      if (!groups.has(who)) groups.set(who,[]);
      groups.get(who).push(e);
    }
    const present = v => text(v) || (en?'[Pending]':'[待补充]');
    for (const [who, list] of groups) {
      line(who,'heading');
      list.forEach((e,i)=>{
        line(en ? 'Comment '+(i+1) : '意见 '+(i+1),'heading');
        line(present(e.comment));
        line((en?'Response':'作者回复')+'\n'+present(e.response));
        if (e.mode!=='explained'||text(e.change)) line((en?'Changes':'修改内容')+'\n'+present(e.change));
        if (e.mode!=='explained'||text(e.location)) line((en?'Location in revised manuscript':'修改位置')+'\n'+present(e.location));
      });
    }
    return blocks;
  }

  function letter(r) {
    const all = entries(r), pending = all.filter(e=>!resolved(e));
    let blocks;
    const issues = pending.map(e=> {
      const gaps=omissions(e);
      return action('toEntry',`意见 ${all.indexOf(e)+1} · ${gaps.length?'缺'+gaps.join('、'):'待核对'} ›`,'rv-link',`data-key="${esc(e.id)}"`);
    }).join('');
    dialog('回复信预览',`<div class="rv-row rv-between">
      <label>栏目语言　<select id="rvLanguage" class="rv-control">${opts([['en','English'],['zh','中文']],state.lang||'en')}</select></label>
      <button type="button" class="rv-btn" id="rvCopy">复制全文</button></div>
      ${draftFor(r).size ? '<p class="rv-warn">预览包含未保存的本轮修改，请在退出前保存。</p>':''}
      ${pending.length?`<details class="rv-strip" open><summary>${pending.length} 条意见待处理，可点击返回编辑</summary><div class="rv-issues">${issues}</div></details>` :
        '<p class="rv-done">本轮意见均已核对，必填内容齐全。</p>'}
      <div id="rvLetter"></div>`, pending.length?'导出 Word 草稿':'导出 Word 回复信', async()=>{
        const filename = (r.manuscriptId || r.title || 'Response').replace(/[<>:"/\\|?*\x00-\x1F]/g,'_').slice(0,70);
        if (!window.api.writing?.exportDocument) throw new Error('当前环境不支持 Word 导出，可以复制全文。');
        const result = await window.api.writing.exportDocument({
          title:blocks[0].text,
          suggestedName:`Response-${filename}-R${r.round}${pending.length?'-Draft':''}.docx`, blocks
        });
        if (result?.canceled) return;
        if (!result?.ok) throw new Error(result?.error || '导出未完成。');
        closeDialog();notify('已导出回复信','ok');
      },true);
    const refresh = () => {
      state.lang = q('#rvLanguage').value;
      blocks = letterBlocks(r,state.lang==='en');
      q('#rvLetter').innerHTML = blocks.map(b=>`<div class="rv-letter-${b.kind}">${esc(b.text)}</div>`).join('');
    };
    q('#rvLanguage').onchange=refresh;
    q('#rvCopy').onclick=async()=>{
      try { await navigator.clipboard.writeText(blocks.map(b=>b.text).join('\n\n')); notify('已复制回复信全文。','ok'); }
      catch {
        const range=document.createRange(); range.selectNodeContents(q('#rvLetter'));
        const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
        notify('已选中全文，请按 Ctrl + C 复制。');
      }
    };
    refresh();
  }

  function excerptDialog() {
    const x = state.excerpt;
    if (!x) return;
    const available = r => r ? entries(r).filter(e=>!state.orphans?.has(e.id)) : [];
    const writable = state.rows.filter(r=>available(r).length);
    if (!writable.length) {
      notify((x.target?'原返修意见已找不到。':'')+'对比片段暂存于本页。请先添加意见，再点击「选择关联意见」。');
      return;
    }
    const start = x.target ? writable.find(r=>r.id===x.target.roundId) :
      writable.find(r=>r.id===state.id) || writable[0];
    const missing = x.target && !available(start).some(e=>e.id===x.target.entryId);
    const raw = x.edited ?? [text(x.before) && '原文\n'+text(x.before),text(x.after) && '修改后\n'+text(x.after)].filter(Boolean).join('\n\n');
    dialog('关联论文修改',`<div class="rv-form">
      ${missing?'<div class="rv-warn" role="alert">找不到先前选中的返修意见。请重新选择关联位置，或取消并保留片段。</div>':''}
      <label class="rv-field"><span>稿件与轮次</span><select class="rv-control" id="rvToRound" required>
        ${start?'':option('','请选择稿件与轮次','')}
        ${writable.map(r=>option(r.id,`${r.title} · 第 ${r.round} 轮${r.manuscriptId?' · '+r.manuscriptId:''}`,start?.id)).join('')}</select></label>
      <label class="rv-field"><span>关联到</span><select class="rv-control" id="rvToEntry" required></select></label>
      <label class="rv-field"><span>追加到修改内容</span><textarea rows="8" class="rv-control" id="rvExcerpt">${esc(raw)}</textarea></label>
      <p class="rv-note">原有修改内容会保留。确认后请核对本条，再保存本轮。</p></div>`,'追加到本条草稿',()=>{
        const r = writable.find(x=>x.id===q('#rvToRound').value);
        const e = available(r).find(e=>e.id===q('#rvToEntry').value);
        if (!e || !state.rows.includes(r)) throw new Error('请重新选择有效的稿件与意见。');
        const extra=text(q('#rvExcerpt').value);
        if (!extra) throw new Error('请填写需要关联的内容。');
        const location = e.location || (Number.isInteger(x.right) && x.right>0 ? '新版第 '+x.right+' 段' : '');
        setDraft(r,{...e,change:[e.change,extra].filter(Boolean).join('\n\n'),location,done:false});
        state.excerpt=null; closeDialog(); choose(r,e.id); paint();
        if (x.target) window.Manuscript?.setTarget?.({
          roundId:r.id,entryId:e.id,title:r.title,round:r.round,reviewer:e.reviewer,comment:e.comment
        });
        q('[data-field=change]').focus();
      });
    const update = () => {
      const r = writable.find(x=>x.id===q('#rvToRound').value);
      const options=available(r);
      const desired=x.target ? (r===start ? x.target.entryId : null) :
        (r?.id===state.id ? state.entry : options[0]?.id);
      const selected = options.find(e=>e.id===desired);
      q('#rvToEntry').innerHTML = (selected?'':option('','请选择审稿意见','')) +
        options.map((e,i)=>option(e.id,`${i+1}. ${e.reviewer} · ${text(e.comment).slice(0,130)}`,selected?.id)).join('');
      q('#rvToEntry').disabled = !r;
      q('#rvConfirm').disabled = !selected;
    };
    q('#rvToEntry').onchange=e=>{q('#rvConfirm').disabled=!e.target.value;};
    q('#rvExcerpt').oninput=e=>{ x.edited=e.target.value; };
    q('#rvToRound').onchange=update;update();
  }

  function goEntry(r,key) {
    if (!r.entries.some(e=>e.id===key)) return;
    state.entry=key;
    renderList(r);renderEditor(r);
    revealInList();
    const editor=q('#rvEditor'), viewport=editor.closest('main').getBoundingClientRect();
    const rect=editor.getBoundingClientRect();
    if (rect.top<viewport.top || rect.top+145>viewport.bottom) editor.scrollIntoView({block:'start'});
  }

  async function recycle(r, kind) {
    if (!r) return;
    const item = kind==='item', paper = kind==='paper';
    if (paper && !r.paperId) throw new Error('缺少稿件标识，无法确定整篇范围。请按轮次处理。');
    const records = paper ? rounds(r.paperId) : [r];
    const index = item ? r.entries.findIndex(e=>e.id===state.entry) : -1;
    const entry = r.entries[index];
    if (item && !entry) throw new Error('请先选中要删除的审稿意见。');
    const dirty = records.find(row=>item ? draftFor(row).has(entry.id) : draftFor(row).size);
    if (dirty) {
      const key = item ? entry.id : draftFor(dirty).keys().next().value;
      choose(dirty,key);
      paint();
      q('[data-rv=save]')?.focus();
      notify('第 '+dirty.round+' 轮有未保存的修改。请先保存或撤销草稿，再删除。','error');
      return;
    }
    const count = records.reduce((sum,row)=>sum+row.entries.length,0);
    const title = paperLabels(papers())(r);
    const scope = paper ? `整篇返修（共 ${records.length} 轮、${count} 条意见）` :
      item ? `第 ${r.round} 轮的意见 ${index+1} 及其回复` : `第 ${r.round} 轮返修（共 ${count} 条意见）`;
    const excerpt = item ? `\n${text(entry.reviewer)} · ${text(entry.comment).slice(0,100)}\n` : '';
    if (!confirm(`确认将${scope}移入回收站？\n\n稿件：${title}${excerpt}\n\n仅移除所选返修内容，原投稿记录保留。可在返修工作台的回收站恢复。`)) return;
    const host=root();
    host.inert=true;
    try {
      const result=await window.api.bin.move(item ?
        {domain:'revisions',kind,record:r,field:'entries',index} :
        {domain:'revisions',kind,records});
      if (!result?.ok || (item && !result.record)) throw new Error(result?.error || '移入回收站失败，请刷新后重试。');
      if (item) {
        const saved=result.record;
        state.rows=state.rows.map(row=>row.id===r.id?saved:row);
        lastOpinion.delete(r.id);
        choose(saved,saved.entries[Math.min(index,saved.entries.length-1)]?.id);
      } else {
        const ids=new Set(records.map(row=>row.id));
        for (const row of records) {
          lastOpinion.delete(row.id);
          drafts.delete(row.id);
          recycledNumbers.set(row.paperId,Math.max(recycledNumbers.get(row.paperId)||0,Number(row.round)||0));
        }
        lastRound.delete(r.paperId);
        state.rows=state.rows.filter(row=>!ids.has(row.id));
        choose(rounds(r.paperId)[0] || state.rows[0]);
      }
      if (isOpen()) {
        paint();
        notify(scope+'已移入回收站。','ok');
      }
    } finally { host.inert=false; }
  }

  async function click(key, value) {
    const r=current();
    switch (key) {
      case 'close': return closeDialog();
      case 'bin':return window.RecycleBin.open('revisions');
      case 'draft': {
        const target=state.rows.find(x=>x.id===value);
        if (target) { choose(target,draftFor(target).keys().next().value);paint(); }
        return;
      }
      case 'new':
      case 'standalone': return newRound('new');
      case 'from': return newRound('new',value);
      case 'edit':
      case 'next': return newRound(key);
      case 'compare': {
        const e=r && getEntry(r);
        if (e && state.orphans?.has(e.id)) return notify('原意见已被删除，请先另存本条草稿。','error');
        const route=App.routeId;
        await App.loadScript('js/manuscript.js');
        if (!isOpen() || route!==App.routeId || current()!==r || (e && state.entry!==e.id)) return;
        const latest=r && getEntry(r);
        window.Manuscript.setTarget(latest ? {
          roundId:r.id,entryId:latest.id,title:r.title,round:r.round,
          reviewer:latest.reviewer,comment:latest.comment
        } : null);
        const opened=await App.navigate('compare');
        if (opened && latest && App.state.activePage==='compare') root().closest('main').scrollTop=0;
        return opened;
      }
      case 'project': {
        const project=currentContext()?.projectKey;
        if (!project) return notify('这篇投稿还未关联科研条目。请先在原投稿中设置。');
        if (typeof App.openProject!=='function') return notify('科研条目暂时无法打开，请稍后再试。','error');
        return await App.openProject(project);
      }
      case 'submissions': return r?.submissionId && window.Submissions?.openRecord ?
        Submissions.openRecord(r.submissionId) : App.navigate('submissions');
      case 'dismiss': state.excerpt=null;return paint();
      case 'attach': return excerptDialog();
      case 'toEntry': closeDialog();choose(r,value);paint();return goEntry(r,value);
      case 'select':return goEntry(r,value);
      case 'prev':
      case 'following': return goEntry(r,value);
      case 'focus': {
        const field={'审稿人':'reviewer','意见原文':'comment','修改位置':'location','修改内容':'change','作者回复':'response'}[value];
        const input=q('[data-field="'+field+'"]');
        input?.focus({preventScroll:true});
        input?.scrollIntoView({block:'nearest'});
        return;
      }
      case 'clearFilters':choose(r,state.entry);paint();return;
      case 'gaps': {
        const first=entries(r).find(e=>omissions(e).length);
        if (!first) return notify('本轮未发现缺漏。');
        choose(r,first.id);state.filter='gaps';return paint();
      }
      case 'filter':state.filter=value;renderList(r);q('#rvList').scrollTop=0;return;
      case 'add': return addOpinion(r);
      case 'import': return supplement(r);
      case 'letter': return letter(r);
      case 'save':return saveDrafts(r);
      case 'discard': {
        if (!confirm('撤销本条未保存的修改，恢复已保存的内容？')) return;
        draftFor(r).delete(state.entry);return paint();
      }
      case 'latest': {
        const e=r.entries.find(x=>x.id===state.entry);
        dialog('最新保存的内容',`<div id="rvLetter">${[e.reviewer,e.comment,e.location,e.change,e.response].map(v=>`<div>${esc(v)}</div>`).join('')}</div>`,
          '采用最新内容',()=>{draftFor(r).delete(e.id);closeDialog();paint();});
        return;
      }
      case 'override': {
        const draft=draftFor(r).get(state.entry);
        if (draft && confirm('保留这份草稿？下次保存本轮时将覆盖本条的最新版本。')) {
          draft.base=r.entries.find(x=>x.id===state.entry);updateCheck(r);
        }
        return;
      }
      case 'delete':return recycle(r,'item');
      case 'deleteRound':return recycle(r,'record');
      case 'deletePaper':return recycle(r,'paper');
    }
  }

  async function open(submissionId) {
    if (!await App.navigate('revisions')) return;
    if (!submissionId) return notify('请先选择一篇投稿。');
    // Submission links follow the most recent round. The local paper picker
    // restores the last round and opinion the user was editing.
    const found = linked(submissionId)[0];
    if (found) { choose(found); paint(); }
    else if (state.sources.some(s=>s.id===submissionId)) newRound('new',submissionId);
    else notify('找不到这条投稿记录。','error');
  }

  async function openRound(id,entryId) {
    if (!await App.navigate('revisions')) return;
    const found=state.rows.find(x=>x.id===id);
    if (!found) return notify('这轮返修已不存在。','error');
    if (entryId && !found.entries.some(e=>e.id===entryId)) return notify('这条审稿意见已不存在，请重新选择。','error');
    choose(found,entryId);paint();
    if (entryId) goEntry(found,entryId);
  }

  async function attachComparison({before,after,left,right,target}={}) {
    if (!text(before) && !text(after)) throw new Error('请先选择一段有变化的正文。');
    if (state.excerpt && !confirm('替换尚未关联的上一个对比片段？')) return;
    state.excerpt={before,after,left,right,target:target && {roundId:target.roundId,entryId:target.entryId}};
    if (await App.navigate('revisions')) excerptDialog();
  }

  window.Revisions={render,open,openRound,attachComparison,currentContext};
})();
