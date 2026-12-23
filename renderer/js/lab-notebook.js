'use strict';

(() => {
  const root = document.getElementById('page-lab');
  const $ = selector => root.querySelector(selector);
  const esc = App.esc;
  const store = window.api.store;
  const domain = 'experiments';
  const phases = new Map([['planned','计划中'], ['running','进行中'], ['done','已完成']]);
  const maxCompare = 6;
  const limit = 50;
  const state = {
    all: [], projects: [], active: null, checked: new Set(), pageSize: limit,
    project: '', phase: '', query: '', loading: 0, edit: null, writing: false
  };
  const icons = {
    add: 'M12 5v14m-7-7h14',
    book: 'M6 3h13a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 3v18m3-13h6m-6 4h4',
    compare: 'M3 5h7v14H3zM14 5h7v14h-7z',
    search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
    photo: 'M3 4h18v16H3zM3 15l5-5 5 5 3-3 5 5M16 8a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
    close: 'M6 6l12 12M6 18 18 6',
    trash: 'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15m-9 4v7m4-7v7',
    edit: 'M15 5l4 4M3 21l5-1L21 7l-4-4L4 16Z',
    duplicate: 'M8 9h13v12H8zM16 6V3H3v12h2',
    export: 'M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5',
    previous: 'M15 5l-7 7 7 7',
    next: 'M9 5l7 7-7 7'
  };
  function icon(name) {
    return `<svg class="lab-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[name]}"/></svg>`;
  }
  function btn(action, label, symbol, cls = '', attr = '') {
    return `<button type="button" class="lab-btn ${cls}" data-lab="${action}" ${attr}>${symbol ? icon(symbol) : ''}${label}</button>`;
  }
  const close = (action='close') => btn(action,'','close','lab-square','aria-label="关闭" title="关闭"');
  const choice = (value, label, selected) =>
    `<option value="${esc(value)}" ${value === selected ? 'selected' : ''}>${esc(label)}</option>`;
  const normalize = text => String(text ?? '').normalize('NFKC').toLocaleLowerCase().trim();
  // Keep scientific symbols distinct: (P) vs (p), x² vs x2.
  const parameterKey = name => String(name ?? '').normalize('NFC').trim();
  const errorText = e => String(e?.message || e || '操作失败，请重试').replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '');
  const selected = () => state.all.find(row => row.id === state.active);
  const projectName = r => state.names.get(r.projectKey) || r.projectName || (r.projectKey?'原科研条目':'未关联条目');
  const projectLabel = p => p.name+(p.archived?'（已归档）':'');
  const items = value => Array.isArray(value) ? value : [];
  const hasValue = p => p.value != null && p.value !== '';
  const valueOf = p => hasValue(p) ? String(p.value)+(p.unit?' '+p.unit:'') : p.unit ? `待填（${p.unit}）` : '—';
  const stamp = r => ({ updatedAt:r.updatedAt ?? null, deletedAt:r.deletedAt ?? null, title:r.title });
  const phaseBadge = s => `<span class="lab-phase" data-phase="${phases.has(s)?s:'running'}">${phases.get(s) || '进行中'}</span>`;
  const newRow = kind => ({kind,name:'',value:'',unit:''});

  function init() {
    if ($('#labHeader')) return;
    root.innerHTML = `
      <div id="labHeader">
        <div class="lab-heading"><h1>实验记录本</h1><p id="labStats" class="lab-muted lab-truncate"></p></div>
        <div class="lab-actions">
          ${btn('compare','对比实验','compare','','id="labCompareBtn" aria-haspopup="dialog"')}
          ${btn('new','新建实验','add','lab-primary','id="labNew"')}
        </div>
      </div>
      <div class="lab-layout">
        <aside id="labIndex" class="lab-panel" aria-label="实验列表">
          <div class="lab-filters">
            <label class="lab-search">${icon('search')}<input id="labSearch" type="search" placeholder="搜索实验、参数或结果" aria-label="搜索实验、参数或结果" title="按 / 搜索，按上下方向键切换记录" maxlength="200"></label>
            <select id="labProjectFilter" aria-label="筛选科研条目"></select>
            <select id="labPhaseFilter" aria-label="筛选实验状态">${choice('','全部状态','')}
              ${[...phases].map(([v,l])=>choice(v,l)).join('')}${choice('trash','已删除')}</select>
          </div>
          <div class="lab-index-head"><span id="labMatches" aria-live="polite"></span>
            ${btn('reset','清除筛选','','lab-link','id="labReset" hidden')}
            ${btn('clearCompare','清空选择','','lab-link','id="labClearCompare" hidden')}
          </div>
          <div id="labRows" aria-label="实验记录，按上下方向键切换"></div>
        </aside>
        <article id="labDetail" class="lab-panel"></article>
      </div>
      <dialog class="lab-dlg" id="labEditor" aria-labelledby="labEditTitle"></dialog>
      <dialog class="lab-dlg" id="labComparison" aria-labelledby="labCompareTitle"></dialog>
      <dialog class="lab-dlg" id="labZoom" aria-label="实验图片"></dialog>
      <dialog class="lab-dlg" id="labConfirm" aria-labelledby="labConfirmTitle"></dialog>`;
    const main=root.closest('main');
    const layout=$('.lab-layout');
    // The common navigation and notebook header may wrap at different widths.
    const resize=new ResizeObserver(()=>{
      if (!root.clientWidth) return;
      const bottom=main.getBoundingClientRect().top+main.clientHeight-parseFloat(getComputedStyle(main).paddingBottom);
      const top=layout.getBoundingClientRect().top+main.scrollTop;
      layout.style.setProperty('--lab-space',Math.floor(bottom-top)+'px');
    });
    resize.observe(main);
    resize.observe($('#labHeader'));
    root.addEventListener('click', dispatch);
    root.addEventListener('change', change);
    root.addEventListener('keydown', keydown);
    document.addEventListener('keydown', e => {
      if (e.key!=='/' || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.defaultPrevented ||
        App.state.activePage!=='lab' || document.querySelector('dialog[open]') ||
        e.target.closest?.('input,textarea,select,[contenteditable]')) return;
      e.preventDefault();
      $('#labSearch').select();
    });
    root.addEventListener('cancel', e => {
      e.preventDefault();
      closeDialog(e.target);
    }, true);
    $('#labSearch').oninput = e => {
      if (!e.isComposing) searchSoon();
    };
    $('#labSearch').oncompositionend = searchSoon;
    $('#labEditor').addEventListener('input', () => {
      if (!$('#labError').hidden && $('#labSaveCopy').hidden) showMessage();
    });
    $('#labEditor').addEventListener('submit', e => {
      e.preventDefault();
      save().catch(reportError);
    });
  }
  let debounce;
  function searchSoon() {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      state.query = $('#labSearch').value;
      applyFilter();
    }, 125);
  }
  function filterOptions() {
    const projects = new Map(state.projects.map(p=>[p.key,projectLabel(p)]));
    for (const r of state.all) if (r.projectKey && !projects.has(r.projectKey)) projects.set(r.projectKey,projectName(r)+'（已移除）');
    if (state.project && state.project !== '-' && !projects.has(state.project)) projects.set(state.project,'条目已移除');
    $('#labProjectFilter').innerHTML = choice('', '全部条目', state.project) + choice('-', '未关联条目', state.project) +
      [...projects].map(([id,name]) => choice(id,name,state.project)).join('');
    $('#labPhaseFilter').value = state.phase;
    $('#labSearch').value = state.query;
  }
  function matching() {
    const text = normalize(state.query);
    return state.all.filter(r => {
      if ((state.phase === 'trash') !== !!r.deletedAt) return false;
      if (state.phase && state.phase !== 'trash' && state.phase !== r.status) return false;
      if (state.project && (r.projectKey || '-') !== state.project) return false;
      if (!text) return true;
      return [r.title,projectName(r),r.date,r.objective,r.steps,r.results,r.conclusion,
        ...items(r.parameters).map(p => [p.name,p.value,p.unit].join(' ')),...items(r.images).map(im => im.name)]
        .some(v => normalize(v).includes(text));
    });
  }
  function applyFilter() {
    state.pageSize = limit;
    state.active = null;
    $('#labRows').scrollTop = 0;
    $('#labDetail').scrollTop = 0;
    draw();
  }
  function reveal(record,preserveFilters=false) {
    clearTimeout(debounce);
    if (!preserveFilters || state.phase!==record.status) state.phase = record.deletedAt ? 'trash' : '';
    if (!preserveFilters || state.project!==(record.projectKey || '-')) state.project = '';
    if (!preserveFilters || (state.query && !matching().includes(record))) state.query = '';
    state.active = record.id;
    filterOptions();
    draw();
    $('#labRows [aria-current=true]')?.scrollIntoView({block:'nearest'});
    $('#labDetail').scrollTop=0;
  }
  function draw() {
    state.matches = matching();
    const live = state.all.filter(r=>!r.deletedAt);
    const running = live.filter(r=>r.status==='running').length;
    const filter=$('#labProjectFilter');
    const label=state.project ? filter.selectedOptions[0]?.textContent : '';
    filter.title=label || '筛选科研条目';
    const stats=$('#labStats');
    stats.textContent = label ? `${label} · ${state.matches.length} 条记录` :
      live.length ? `共 ${live.length} 条　·　${running} 项进行中　·　${live.filter(r=>r.status==='done').length} 项已完成` :
      '记录实验条件、过程与结果';
    stats.title=stats.textContent;
    const i = state.matches.findIndex(r => r.id === state.active);
    if (i === -1) state.active = state.matches[0]?.id || null;
    else if (i>=state.pageSize) state.pageSize = i + 1;
    drawList();
    drawDetail();
  }
  function updateCheck() {
    const count = state.checked.size;
    $('#labCompareBtn').innerHTML = icon('compare') + (count ? `对比实验（${count}）` : '对比实验');
    $('#labCompareBtn').classList.toggle('lab-tint',count >= 2);
    $('#labClearCompare').hidden = !count;
    const filtered=!!(state.phase || state.project || state.query);
    $('#labReset').hidden=!filtered;
    $('#labMatches').textContent = count ? `已选 ${count} 项` :
      state.phase==='trash' ? `已删除 ${state.matches.length} 条` :
      `${state.matches.length} 条记录`+(filtered?'':' · 勾选可对比');
  }
  function drawList() {
    updateCheck();
    const box = $('#labRows');
    const top = box.scrollTop;
    const filtersOn = state.query || state.phase || state.project;
    if (!state.matches.length) {
      box.innerHTML = `<div class="lab-no-list">${state.phase==='trash'?'没有已删除的实验':filtersOn?'未找到匹配的实验':'暂无实验记录'}</div>`;
      return;
    }
    let month = '';
    box.innerHTML = state.matches.slice(0,state.pageSize).map(r => {
      const date = r.date || '';
      const group = date.slice(0,7);
      const divider = group !== month ? `<div class="lab-month">${esc(group.replace('-',' 年 '))} 月</div>` : '';
      month = group;
      const imageCount = items(r.images).length;
      const active = r.id===state.active;
      return `${divider}<div class="lab-row ${active?'lab-current':''}">
        ${r.deletedAt ? '' : `<input type="checkbox" class="lab-check" data-check="${esc(r.id)}" aria-label="对比 ${esc(r.title)}" ${state.checked.has(r.id)?'checked':''}>`}
        <button type="button" class="lab-list-button" data-lab="select" data-id="${esc(r.id)}" aria-current="${active}">
          <span class="lab-list-title" title="${esc(r.title)}">${esc(r.title)}</span>
          ${state.project?'':`<span class="lab-truncate">${esc(projectName(r))}</span>`}
          <span class="lab-row-footer"><time>${esc(date.slice(5))}</time>${r.deletedAt?'已删除':phaseBadge(r.status)}
          ${imageCount?`<span>${icon('photo')} ${imageCount}</span>`:''}</span>
        </button>
      </div>`;
    }).join('') + (state.matches.length>state.pageSize ? btn('more','继续显示','','lab-link lab-more') : '');
    box.scrollTop = top;
  }
  function emptyDetail() {
    const filtered = state.query || state.phase || state.project;
    const project=state.projects.find(p=>p.key===state.project);
    const inProject=project && !state.query && !state.phase;
    const missing=state.project && state.project!=='-' && !project;
    return `<div class="lab-placeholder">
      <svg width="128" height="100" aria-hidden="true" viewBox="0 0 128 100" fill="none">
        <ellipse cx="64" cy="88" rx="54" ry="6" fill="#e9f0fa"/>
        <g transform="rotate(-8 55 48)">
          <rect x="22" y="12" width="64" height="76" rx="9" fill="#dbe9fd" stroke="#6993cd" stroke-width="1.5"/>
          <rect x="29" y="8" width="57" height="76" rx="7" fill="white" stroke="#6993cd" stroke-width="1.8"/>
          <path d="M19 23h14M19 38h14M19 53h14M19 68h14" stroke="#3168bb" stroke-width="3" stroke-linecap="round"/>
          <path d="M42 25h22M42 35h32M42 45h26M42 55h16" stroke="#acc8eb" stroke-width="3" stroke-linecap="round"/>
        </g>
        <path d="M80 33h18m-15 0v17L66 77q-4 8 5 8h37q9 0 5-8L95 50V33" fill="white" stroke="#168577" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
        <path d="M80 61q6-3 10 0t10 0l10 17q2 3-2 3H71q-3 0-1-3Z" fill="#61c9b4"/>
        <circle cx="85" cy="72" r="2.5" fill="white"/><circle cx="94" cy="66" r="2" fill="white"/>
      </svg>
      <h2>${inProject?'此条目还没有实验记录':filtered?'没有匹配的实验':'从第一条实验记录开始'}</h2>
      ${inProject ? projectLink(project) : `<p>${missing?'原科研条目已移除。':filtered?'更换筛选条件，或回到所有记录。':'保存参数与步骤，下一次实验可以直接复用。'}</p>`}
      ${inProject?btn('new','为此条目新建实验','add','lab-primary'):filtered?btn('reset','查看全部实验','','lab-tint'):btn('new','新建实验','add','lab-primary')}
    </div>`;
  }
  function gallery(r) {
    return items(r.images).map((image,i) => `<button type="button" class="lab-image" data-lab="zoom"
      data-id="${esc(r.id || '')}" data-index="${i}" title="${esc(image.name)}">
      <span class="lab-picture">${icon('photo')}<img alt="${esc(image.name)}" data-picture="${esc(image.id)}" hidden></span>
      <span class="lab-truncate">${esc(image.name)}</span></button>`).join('');
  }
  function detailSection(title,value) {
    return value ? `<section class="lab-section"><h3>${title}</h3><div class="lab-prose">${esc(value)}</div></section>` : '';
  }
  function projectLink(project) {
    const name=esc(projectLabel(project));
    return btn('project',`<span class="lab-truncate">${name}</span>${icon('next')}`,'book','lab-project-link',
      `data-id="${esc(project.key)}" title="打开科研条目 · ${name}" aria-label="打开科研条目 ${name}"`);
  }
  function relation(r) {
    const p=state.projects.find(item=>item.key===r.projectKey);
    if (p) return projectLink(p);
    const name=r.projectKey ? esc(projectName(r))+'（已移除）' : '未关联条目';
    return `<span class="lab-project">${icon('book')}<span class="lab-truncate">${name}</span>
      ${r.deletedAt?'':btn('attach',r.projectKey?'重新关联':'关联条目','','lab-link')}</span>`;
  }
  function drawDetail() {
    const r = selected(), pane = $('#labDetail');
    if (pane.dataset.record!==(r?.id || '')) pane.scrollTop=0;
    pane.dataset.record=r?.id || '';
    if (!r) { pane.innerHTML = emptyDetail(); observeImages(); return; }
    const source = state.all.find(row => row.id === r.sourceId && !row.deletedAt);
    const parameters = items(r.parameters);
    const figures = items(r.images);
    const text = [['实验目的',r.objective],['实验步骤',r.steps],['结果与观察',r.results],['结论与下一步',r.conclusion]];
    pane.innerHTML = `<div class="lab-overview">
      <div class="lab-meta">${phaseBadge(r.status)}<time>${esc(r.date)}</time>${figures.length?`<span>${icon('photo')} ${figures.length} 张</span>`:''}${relation(r)}</div>
      <h2>${esc(r.title)}</h2>
    </div>
    <div class="lab-actions lab-detail-actions">
        ${r.deletedAt ? btn('restore','恢复记录','','lab-primary') :
          btn('edit','编辑','edit','lab-primary') + btn('duplicate','复用设置','duplicate','','title="沿用实验条件和步骤，清空测量值、结果与图片"')}
        ${btn('export','导出 Word','export')}
        ${!r.deletedAt?btn('trash','','trash','lab-square lab-danger','title="移入已删除" aria-label="移入已删除"'):''}
    </div>
    ${source&&!r.deletedAt?`<div class="lab-source"><span class="lab-truncate">复用自　${esc(source.title)}</span>${btn('sourceCompare','与原实验对比','','lab-link')}</div>`:''}
    ${detailSection(...text[0])}
    ${parameters.length ? `<section class="lab-section"><h3>实验参数<span class="lab-muted">${parameters.length} 项</span></h3>
      <div class="lab-metrics">${parameters.map(p=>`<div class="lab-metric" data-type="${p.kind==='output'?'output':'input'}">
        <span>${esc(p.name)}${p.kind==='output'?'<small>测量</small>':''}</span>
        <strong>${esc(hasValue(p)?p.value:'—')}</strong>${p.unit?` <span>${esc(p.unit)}</span>`:''}
      </div>`).join('')}</div></section>` : ''}
    ${detailSection(...text[1])}${detailSection(...text[2])}
    ${figures.length ? `<section class="lab-section"><h3>结果图片</h3><div class="lab-gallery">${gallery(r)}</div></section>` : ''}
    ${detailSection(...text[3])}
    ${!parameters.length&&!figures.length&&!text.some(([,v])=>v)?'<p class="lab-muted lab-pad">尚未填写参数或观察结果。</p>':''}`;
    observeImages();
  }


  function parameterEditor(p) {
    return `<div class="lab-param">
      <select aria-label="参数类型" class="lab-kind">
        ${choice('input','条件',p.kind)}${choice('output','测量',p.kind)}
      </select>
      <input aria-label="参数名称" class="lab-name" placeholder="参数名" maxlength="120" value="${esc(p.name)}">
      <input aria-label="参数值" class="lab-value" placeholder="数值或文字" maxlength="500" value="${esc(p.value)}">
      <input aria-label="单位" class="lab-unit" placeholder="单位" maxlength="50" value="${esc(p.unit)}">
      ${btn('removeParameter','','close','lab-square','title="删除参数" aria-label="删除参数"')}
    </div>`;
  }
  function editImages() {
    const galleryBox = $('#labEditImages');
    galleryBox.innerHTML = state.edit.images.map((image,i) => `
      <div class="lab-edit-photo">
        <button type="button" class="lab-image" data-lab="zoom" data-index="${i}">
          <span class="lab-picture">${icon('photo')}<img alt="${esc(image.name)}" data-picture="${esc(image.id)}" hidden></span>
          <span class="lab-truncate">${esc(image.name)}</span>
        </button>
        ${btn('removeImage','','close','lab-square',`data-index="${i}" title="从记录中移除" aria-label="移除 ${esc(image.name)}"`)}
      </div>`).join('');
    observeImages();
  }
  function editor(mode, projectKey) {
    const orig=mode==='new'?null:selected();
    if (mode!=='new' && (!orig||orig.deletedAt)) return;
    const draft = orig ? {...orig} : {
      title:'', date:App.todayStr(), status:'running', projectKey:projectKey ?? (state.names.has(state.project)?state.project:''),
      parameters:[newRow('input'),newRow('output')], images:[]
    };
    if (mode==='duplicate') {
      Object.assign(draft, {
        title:`${orig.title.slice(0,180)}（复测）`, date:App.todayStr(), status:'running', sourceId:orig.id,
        parameters:items(orig.parameters).map(p => p.kind==='output'?{...p,value:''}:{...p}),
        results:'', conclusion:'', images:[]
      });
      if (!state.names.has(draft.projectKey)) {
        draft.projectKey='';
        draft.projectName='';
      }
    }
    state.edit = { original:mode==='edit'?orig:null, draft, images:[...items(draft.images)], imported:[] };
    const projects = state.projects.filter(p=>!p.archived || p.key===draft.projectKey);
    const missing = draft.projectKey && !projects.some(p=>p.key===draft.projectKey);
    const field = (key,title,placeholder,rows=2) => `<label>${title}
      <textarea id="lab${key[0].toUpperCase()+key.slice(1)}" rows="${rows}" placeholder="${placeholder}">${esc(draft[key])}</textarea></label>`;
    const dialog=$('#labEditor');
    dialog.innerHTML = `<form id="labForm" autocomplete="off" novalidate>
      <div class="lab-dlg-head">
        <h2 id="labEditTitle">${mode==='edit'?'编辑实验':mode==='duplicate'?'复用实验设置':'新建实验'}</h2>${close()}
      </div>
      <div class="lab-form-body">
        ${mode==='duplicate'?'<div class="lab-notice">已沿用原实验的条件和步骤。测量值、结果与图片留空，供本次填写。</div>':''}
        <div class="lab-meta-fields">
          <label>实验名称<input id="labTitle" maxlength="200" required placeholder="为这次实验命名" value="${esc(draft.title)}" autofocus></label>
          <label>实验日期<input type="date" id="labDate" required value="${esc(draft.date)}"></label>
          <label>所属科研条目<select id="labProject">
            ${choice('','未关联条目',draft.projectKey)}
            ${projects.map(p=>choice(p.key,projectLabel(p),draft.projectKey)).join('')}
            ${missing?choice(draft.projectKey,projectName(draft)+'（原条目已移除）',draft.projectKey):''}
          </select></label>
          <label>状态<select id="labPhase">${[...phases].map(([v,l])=>choice(v,l,draft.status)).join('')}</select></label>
        </div>
        <div class="lab-edit-panes"><div class="lab-edit-setup">
        ${field('objective','实验目的','本次要验证的问题',1)}
        <div class="lab-form-group">
          <div class="lab-section-bar"><h3>实验参数</h3>${btn('addParameter','添加参数','add','lab-link')}</div>
          <div id="labParameters">${items(draft.parameters).map(parameterEditor).join('')}</div>
          <p class="lab-muted">条件记录实验设置，测量记录实测指标。按类型和名称对比，参数名区分大小写。</p>
        </div>
        <div class="lab-form-group">
          <div class="lab-section-bar"><h3>结果图片</h3>${btn('pickImages','添加图片','photo','lab-link','id="labPickImages"')}</div>
          <div class="lab-gallery" id="labEditImages"></div>
          <p class="lab-muted">每次最多 12 张，单张 16 MB 以内，合计不超过 64 MB。PNG、JPEG 会复制到本地，GIF、WebP 以静态 PNG 保存。</p>
        </div>
        </div><div class="lab-edit-notes">
          ${field('steps','实验步骤','记录操作步骤、设备设置与注意事项',3)}
          ${field('results','结果与观察','记录关键结果和异常现象',3)}
          ${field('conclusion','结论与下一步','总结本次发现与下一步计划',3)}
        </div></div>
      </div>
      <div class="lab-dlg-foot">
        <span class="lab-muted lab-shortcut">Ctrl + Enter 保存</span>
        <span id="labError" class="lab-error" role="alert" hidden></span>
        <div class="lab-actions">
          ${btn('close','取消')}
          ${btn('saveCopy','另存为新记录','','lab-tint','id="labSaveCopy" hidden')}
          <button class="lab-btn lab-primary" id="labSave" type="submit">保存记录</button>
        </div>
      </div>
    </form>`;
    editImages();
    state.edit.initial=JSON.stringify(readDraft());
    dialog.showModal();
    $('#labTitle').focus();
    if (mode==='duplicate') $('#labTitle').select();
  }
  function readDraft() {
    const field = s => $(s).value.trim();
    const key=field('#labProject');
    const {draft,images}=state.edit;
    const params = [...root.querySelectorAll('.lab-param')].map(el => ({
      kind:el.querySelector('.lab-kind').value, name:el.querySelector('.lab-name').value.trim(),
      value:el.querySelector('.lab-value').value.trim(), unit:el.querySelector('.lab-unit').value.trim()
    }));
    return {
      title:field('#labTitle'), date:field('#labDate'), projectKey:key,
      projectName:state.names.get(key) || (draft.projectKey===key ? draft.projectName : '') || '',
      sourceId:draft.sourceId || null, status:field('#labPhase'), objective:field('#labObjective'),
      parameters:params, steps:field('#labSteps'), results:field('#labResults'), images:[...images],
      conclusion:field('#labConclusion')
    };
  }
  function showMessage(msg = '') {
    const el = $('#labError');
    el.hidden = !msg;
    el.textContent = msg;
    $('#labEditor .lab-shortcut').hidden = !!msg;
  }
  function invalid(msg,element) {
    showMessage(msg);
    element.focus();
    element.scrollIntoView({block:'nearest'});
  }
  function lockEditor(locked) {
    state.writing=locked;
    const form = $('#labForm');
    if (form) form.inert=locked;
  }
  function mergeRecord(r) {
    state.loading++;
    state.all = [...state.all.filter(row=>row.id!==r.id),r].sort(newestFirst);
    if (r.deletedAt) state.checked.delete(r.id);
  }
  async function save(copy = false) {
    if (!state.edit || state.writing) return;
    const old=state.edit.original;
    const data=readDraft();
    if (!data.title) return invalid('请填写实验名称。',$('#labTitle'));
    if (!data.date || !$('#labDate').checkValidity()) return invalid('请选择有效的实验日期。',$('#labDate'));
    const seen=new Set();
    for (const [i,p] of data.parameters.entries()) {
      const input=root.querySelectorAll('.lab-name')[i];
      if (!p.name) {
        if (p.unit || p.value) return invalid('参数已有值或单位，请补充名称。',input);
        continue;
      }
      const key=p.kind+':'+parameterKey(p.name);
      if (seen.has(key)) return invalid('同类参数名称重复，请区分名称或合并参数。',input);
      seen.add(key);
    }
    data.parameters=data.parameters.filter(p=>p.name);
    lockEditor(true);
    try {
      const saved=old&&!copy ? await store.update(domain,old.id,data,stamp(old)) : await store.create(domain,data);
      if (!saved) throw new Error('原记录已被删除，可将本次填写的内容另存。');
      mergeRecord(saved);
      dismissEditor();
      reveal(saved,true);
      App.toast('实验记录已保存','ok');
      if (copy) render().catch(reportError);
    } catch (error) {
      showMessage(errorText(error));
      if (old) $('#labSaveCopy').hidden=false;
    } finally { lockEditor(false); }
  }
  function dismissEditor() {
    const ids=state.edit?.imported;
    if (ids?.length) window.api.writing?.finishImages?.(ids).catch(()=>{});
    state.edit=null;
    const dlg=$('#labEditor');
    dlg.close();
    dlg.replaceChildren();
    observeImages();
  }
  function closeDialog(dialog) {
    if (!dialog || state.writing) return;
    if (dialog.id==='labEditor') {
      if (state.edit?.initial!==JSON.stringify(readDraft())) ask('discard');
      else dismissEditor();
      return;
    }
    if (dialog.id==='labZoom') state.zoom=null;
    if (dialog.id==='labConfirm') state.confirm=null;
    if (dialog.id==='labComparison') state.comparison=null;
    dialog.close();
    dialog.replaceChildren();
    if (dialog.id==='labComparison') observeImages();
  }
  function ask(action) {
    const record=selected();
    if (action==='trash' && !record) return;
    const dlg=$('#labConfirm'), discard=action==='discard';
    state.confirm={action,record};
    dlg.innerHTML = `<div class="lab-dlg-head"><h2 id="labConfirmTitle">${discard?'放弃未保存的内容？':'将记录移入已删除？'}</h2></div>
      <p class="lab-pad">${discard?'未保存的编辑将丢失。':`“${esc(record.title)}”可在状态筛选的“已删除”中恢复，关联图片将保留。`}</p>
      <div class="lab-dlg-foot"><div class="lab-actions">
        ${btn('close',discard?'继续编辑':'取消')}${btn('confirm',discard?'放弃编辑':'移入已删除','','lab-warn')}
      </div></div>`;
    dlg.showModal();
  }
  async function setTrash(r,deleted) {
    if (!r || state.writing) return;
    state.writing = true;
    try {
      const saved=await store.update(domain,r.id,{deletedAt:deleted ? new Date().toISOString() : null},stamp(r));
      if (!saved) throw new Error('记录已变动，请刷新后查看。');
      mergeRecord(saved);
      if (deleted) {
        const i=state.matches.findIndex(item=>item.id===r.id);
        if (i>=0 && state.active===r.id) state.active=(state.matches[i+1] || state.matches[i-1])?.id;
        draw();
      } else reveal(saved,true);
      App.toast(deleted?'已移入“已删除”，可通过状态筛选恢复。':'实验记录已恢复','ok');
    } catch (e) {
      App.toast(errorText(e),'error');
      await render();
    } finally { state.writing=false; }
  }

  async function pick() {
    if (state.writing) return;
    if (!window.api.writing?.pickImages) return showMessage('请在桌面版添加图片。');
    const draft = state.edit;
    lockEditor(true);
    try {
      const additions=await window.api.writing.pickImages();
      if (!additions || !draft || draft!==state.edit) return;
      for (const item of additions) {
        draft.imported.push(item.id);
        if (item.id && !draft.images.some(im=>im.id===item.id)) draft.images.push({id:item.id,name:item.name});
      }
      editImages();
      showMessage();
    } catch (error) { showMessage(errorText(error)); }
    finally {
      lockEditor(false);
      $('#labPickImages')?.focus({preventScroll:true});
    }
  }

  // Request images as they scroll into view. Only small previews remain in the galleries.
  const waiting=new Set();
  let pendingImages=0;
  const observer=new IntersectionObserver(entries=>{
    for (const entry of entries) {
      const el=entry.target.querySelector('img[data-picture]');
      if (!el) continue;
      if (entry.isIntersecting) waiting.add(el); else waiting.delete(el);
    }
    pumpImages();
  },{rootMargin:'120px'});
  function observeImages() {
    observer.disconnect();
    waiting.clear();
    for (const el of root.querySelectorAll('img[data-picture][hidden]:not([data-loading])')) observer.observe(el.parentElement);
  }
  async function readImage(id) {
    const uri=await window.api.writing?.image(id);
    if (typeof uri!=='string' || !/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,/i.test(uri)) throw new Error('图片文件无法读取');
    return uri;
  }
  async function preview(el) {
    const uri=await readImage(el.dataset.picture);
    if (!el.isConnected) return;
    const full=new Image();
    full.src=uri;
    await full.decode();
    if (!el.isConnected) return;
    const scale=Math.min(480/full.naturalWidth,360/full.naturalHeight);
    if (scale>=1) return uri;
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(full.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(full.naturalHeight*scale));
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(full,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/png');
  }
  function pumpImages() {
    while (pendingImages<2 && waiting.size) {
      const el=waiting.values().next().value;
      waiting.delete(el);
      const holder=el.parentElement;
      if (!el.isConnected) continue;
      observer.unobserve(holder);
      el.dataset.loading='true';
      pendingImages++;
      const fail=()=>{ if (holder.isConnected) holder.textContent='图片不可用'; };
      preview(el).then(uri=>{
        if (!uri || !el.isConnected) return;
        el.onerror=fail;
        el.src=uri;
        el.hidden=false;
      }).catch(fail).finally(()=>{pendingImages--;pumpImages();});
    }
  }
  function zoom(images,index) {
    if (!images?.[index]) return;
    const dlg=$('#labZoom'), item=images[index], request={images,index};
    state.zoom=request;
    dlg.innerHTML=`<div class="lab-dlg-head">
      <span class="lab-truncate" title="${esc(item.name)}">${esc(item.name)}</span>
      <div class="lab-actions">
        ${btn('size','原始大小','','','id="labViewSize"')}${close()}
      </div></div>
      <div id="labLarge"><span>正在读取图片…</span></div>
      <div class="lab-dlg-foot"><div class="lab-actions">
        ${btn('prev','','previous','lab-square',`aria-label="上一张" ${index===0?'disabled':''}`)}
        <span>${index+1} / ${images.length}</span>
        ${btn('next','','next','lab-square',`aria-label="下一张" ${index===images.length-1?'disabled':''}`)}
      </div></div>`;
    if (!dlg.open) dlg.showModal();
    const fail=()=>{
      if (state.zoom===request) $('#labLarge').textContent='图片不可用，请检查本地图片文件。';
    };
    readImage(item.id).then(uri=>{
      if (state.zoom!==request) return;
      const img=new Image();
      img.alt=item.name;
      img.onerror=fail;
      img.src=uri;
      $('#labLarge').replaceChildren(img);
    }).catch(fail);
  }


  function compareRows(records) {
    const rows=[];
    function add(label,values,identity=false) {
      if (values.some(Boolean)) rows.push({label,values,diff:!identity && new Set(values).size>1,identity});
    }
    add('科研条目',records.map(projectName),true);
    add('状态',records.map(r=>phases.get(r.status)),true);
    add('实验目的',records.map(r=>r.objective||''));
    for (const kind of ['input','output']) {
      const mapping=new Map();
      records.forEach((r,i) => {
        for (const p of items(r.parameters)) {
          if (p.kind!==kind) continue;
          const key=parameterKey(p.name);
          if (!mapping.has(key)) mapping.set(key,{name:p.name, values:records.map(()=>null)});
          mapping.get(key).values[i]=p;
        }
      });
      for (const row of mapping.values()) {
        const values=row.values.map(p=>p?valueOf(p):'未设置');
        add((kind==='input'?'条件 · ':'测量 · ')+row.name,values);
      }
    }
    add('实验步骤',records.map(r=>r.steps||''));
    add('结果与观察',records.map(r=>r.results||''));
    add('结论与下一步',records.map(r=>r.conclusion||''));
    if (records.some(r=>items(r.images).length)) {
      const sets=records.map(r=>items(r.images).map(im=>im.id).join(','));
      rows.push({label:'结果图片',images:true,diff:new Set(sets).size>1});
    }
    return rows;
  }
  function compare(ids) {
    const records=ids.map(id=>state.all.find(r=>r.id===id && !r.deletedAt)).filter(Boolean);
    if (records.length<2) {
      App.toast('请先勾选至少两条记录，再对比实验条件和结果。');
      $('#labRows .lab-check')?.focus();
      return;
    }
    const rows=compareRows(records), dialog=$('#labComparison');
    dialog.classList.remove('lab-diff-only');
    dialog.style.setProperty('--lab-table',(158+220*records.length)+'px');
    state.comparison={records,rows};
    dialog.innerHTML=`<div class="lab-dlg-head"><h2 id="labCompareTitle">实验对比</h2>${close()}</div>
      <div class="lab-compare-bar">
        <span><strong>${records.length} 组实验</strong>　${rows.filter(r=>r.diff).length} 项差异</span>
        <label><input type="checkbox" id="labDifferences">只看差异</label>
      </div>
      <div class="lab-table-box"><table aria-label="各组实验条件和结果">
        <thead><tr><th scope="col">对比项</th>${records.map((r,i)=>`<th scope="col"><small>${i+1}　${esc(r.date)}</small><span title="${esc(r.title)}">${esc(r.title)}</span></th>`).join('')}</tr></thead>
        <tbody>${rows.map(row=>`<tr class="${row.diff?'lab-diff':'lab-same'}"><th scope="row">${esc(row.label)}</th>${
          row.images ? records.map(r=>`<td><div class="lab-gallery">${gallery(r)||'—'}</div></td>`).join('') :
          row.values.map(v=>`<td>${esc(v||'—')}</td>`).join('')
        }</tr>`).join('')}</tbody></table>
        <p class="lab-pad lab-nodiff" hidden>各组的实验条件与结果一致。</p></div>
      <div class="lab-dlg-foot">
        <span class="lab-muted">按参数名和类型对齐，保留原始单位。日期、条目与状态不计入差异。</span>
        ${btn('exportCompare','导出完整对比','export','lab-primary')}
      </div><p class="lab-export-error lab-error" role="alert" hidden></p>`;
    dialog.showModal();
    observeImages();
  }
  function exportRecord(r) {
    const blocks=[{kind:'title',text:r.title},{kind:'p',text:[r.date,projectName(r),phases.get(r.status)].join('　·　')}];
    function section(text,body) {
      if (body) blocks.push({kind:'heading',text},{kind:'p',text:body});
    }
    section('实验目的',r.objective);
    for (const [kind,label] of [['input','实验条件'],['output','测量指标']]) {
      const params=items(r.parameters).filter(p=>p.kind===kind);
      section(label,params.map(p=>p.name+'　'+valueOf(p)).join('\n'));
    }
    section('实验步骤',r.steps);
    section('结果与观察',r.results);
    if (items(r.images).length) {
      blocks.push({kind:'heading',text:'结果图片'});
      for (const [i,img] of r.images.entries()) {
        blocks.push({kind:'image',id:img.id},{kind:'p',text:`图 ${i+1}　${img.name}`});
      }
    }
    section('结论与下一步',r.conclusion);
    return blocks;
  }
  function exportCompare({records,rows}) {
    const blocks=[{kind:'title',text:'实验对比'}];
    records.forEach((r,i)=>blocks.push({kind:'p',text:`第 ${i+1} 组　${r.date}　${r.title}`}));
    for (const row of rows) {
      blocks.push({kind:'heading',text:row.label+(row.diff?'　（有差异）':'')});
      records.forEach((r,i)=>{
        const images=items(r.images);
        const body=row.images? (images.length ? `${images.length} 张图片` : '无图片') : row.values[i]||'—';
        blocks.push({kind:'p',text:`第 ${i+1} 组　${body}`});
        if (row.images) for (const item of images) blocks.push({kind:'image',id:item.id});
      });
    }
    return blocks;
  }
  async function writeDocument(button,comparison) {
    if (button.disabled) return;
    const record=selected();
    const title=comparison?'实验对比':record.title;
    const name=title.replace(/[<>:"/\\|?*\u0000-\u001f]+/g,'_').slice(0,80);
    const blocks=comparison ? exportCompare(state.comparison) : exportRecord(record);
    button.disabled=true;
    try {
      if (!window.api.writing?.exportDocument) throw new Error('请在桌面版导出 Word 文档。');
      const result=await window.api.writing.exportDocument({title,suggestedName:`${name}-${comparison?App.todayStr():record.date}.docx`,blocks});
      if (result?.canceled) return;
      if (!result?.ok) throw new Error(result?.error || '文档未保存。');
      if (comparison && button.isConnected) button.textContent='已导出完整对比';
      else App.toast('Word 文档已导出','ok');
    } catch (e) {
      if (comparison && button.isConnected) {
        const message=$('.lab-export-error');
        message.hidden=false;
        message.textContent=errorText(e);
      } else App.toast(errorText(e),'error');
    } finally { button.disabled=false; }
  }

  function change(e) {
    const el=e.target;
    if (el.id==='labPhaseFilter' || el.id==='labProjectFilter') {
      state.phase=$('#labPhaseFilter').value;
      state.project=$('#labProjectFilter').value;
      applyFilter();
    }
    if (el.id==='labDifferences') {
      $('#labComparison').classList.toggle('lab-diff-only',el.checked);
      $('#labComparison .lab-nodiff').hidden=!el.checked || state.comparison.rows.some(row=>row.diff);
    }
    const id=el.dataset.check;
    if (!id) return;
    if (el.checked && state.checked.size>=maxCompare) {
      el.checked=false;
      App.toast(`一次最多对比 ${maxCompare} 组实验。`);
      return;
    }
    if (el.checked) state.checked.add(id); else state.checked.delete(id);
    updateCheck();
  }
  function keydown(e) {
    if (e.isComposing || e.keyCode===229) return;
    if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey &&
      (e.target.id==='labSearch' || e.target.matches('.lab-list-button')) &&
      (e.key==='ArrowDown' || e.key==='ArrowUp' || (e.key==='Enter' && e.target.id==='labSearch'))) {
      e.preventDefault();
      if (e.target.id==='labSearch') {
        clearTimeout(debounce);
        if (state.query!==e.target.value) {
          state.query=e.target.value;
          applyFilter();
        }
      }
      const idx=e.target.id==='labSearch' ? 0 : state.matches.findIndex(row=>row.id===e.target.dataset.id)+(e.key==='ArrowUp'?-1:1);
      if (idx<0) { $('#labSearch').focus(); return; }
      if (!state.matches[idx]) return;
      if (idx>=state.pageSize) { state.pageSize+=limit; drawList(); }
      const row=root.querySelectorAll('.lab-list-button')[idx];
      row.focus({preventScroll:true});
      row.scrollIntoView({block:'nearest'});
      row.click();
      return;
    }
    if (e.target.closest('#labEditor') && (e.ctrlKey || e.metaKey) && ['Enter','s','S'].includes(e.key)) {
      e.preventDefault();
      save().catch(reportError);
    } else if (state.zoom && ['ArrowLeft','ArrowRight'].includes(e.key)) {
      e.preventDefault();
      zoom(state.zoom.images,state.zoom.index+(e.key==='ArrowLeft'?-1:1));
    }
  }
  function reportError(e) {
    if ($('#labEditor')?.open) showMessage(errorText(e));
    else App.toast(errorText(e),'error');
  }
  async function dispatch(event) {
    const button=event.target.closest('button[data-lab]');
    if (!button || button.disabled || state.writing) return;
    const action=button.dataset.lab;
    const id=button.dataset.id;
    const record=selected();
    try {
      switch (action) {
        case 'project':
          if (state.names.has(id)) await App.openProject(id);
          break;
        case 'attach':
          editor('edit');
          $('#labProject')?.focus();
          break;
        case 'more': state.pageSize+=limit; drawList(); break;
        case 'select':
          state.active=id;
          for (const row of root.querySelectorAll('.lab-list-button')) {
            row.setAttribute('aria-current',String(id===row.dataset.id));
            row.parentElement.classList.toggle('lab-current',id===row.dataset.id);
          }
          drawDetail();
          break;
        case 'reset':
          clearTimeout(debounce);
          state.query=state.phase=state.project='';
          filterOptions();applyFilter();break;
        case 'compare': compare([...state.checked]);break;
        case 'sourceCompare': compare([record.sourceId,record.id]);break;
        case 'clearCompare': state.checked.clear();drawList();break;
        case 'new':case 'edit':case 'duplicate': editor(action);break;
        case 'addParameter': {
          const box=$('#labParameters');
          box.insertAdjacentHTML('beforeend',parameterEditor(newRow('input')));
          box.lastElementChild.querySelector('.lab-name').focus();
          break;
        }
        case 'removeParameter':button.closest('.lab-param').remove();break;
        case 'saveCopy':await save(true);break;
        case 'pickImages':await pick();break;
        case 'removeImage':
          state.edit.images.splice(Number(button.dataset.index),1);
          editImages();break;
        case 'zoom':
          zoom(id ? state.all.find(r=>r.id===id)?.images : state.edit?.images,Number(button.dataset.index));break;
        case 'prev':case 'next':
          zoom(state.zoom.images,state.zoom.index+(action==='prev'?-1:1));break;
        case 'size':
          button.textContent=$('#labLarge').classList.toggle('lab-actual')?'适应窗口':'原始大小';break;
        case 'export':case 'exportCompare':await writeDocument(button,action==='exportCompare');break;
        case 'trash':ask('trash');break;
        case 'confirm': {
          const pending=state.confirm;
          closeDialog($('#labConfirm'));
          if (pending.action==='discard') dismissEditor();
          else await setTrash(pending.record,true);
          break;
        }
        case 'restore':await setTrash(record,false);break;
        case 'close':closeDialog(button.closest('dialog'));break;
      }
    } catch (e) { reportError(e); }
  }
  function newestFirst(a,b) {
    return String(b.date||'').localeCompare(String(a.date||'')) ||
      String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||''));
  }
  async function render() {
    init();
    if (root.querySelector('dialog[open]')) return;
    const seq=++state.loading;
    const [records,projects]=await Promise.all([store.list(domain),ResearchRecords.list(store)]);
    if (seq!==state.loading) return;
    state.all=records.sort(newestFirst);
    state.projects=ResearchRecords.recent(projects);
    state.names=new Map(state.projects.map(p=>[p.key,p.name]));
    const present=new Set(records.filter(r=>!r.deletedAt).map(r=>r.id));
    for (const id of state.checked) if (!present.has(id)) state.checked.delete(id);
    filterOptions();draw();
  }
  async function activate() {
    if (App.state.activePage!=='lab' || !state.names) return App.navigate('lab');
    return !root.querySelector('dialog[open]');
  }
  async function open(id) {
    if (!await activate()) return false;
    let r=state.all.find(row=>row.id===id);
    if (!r) { await render(); r=state.all.find(row=>row.id===id); }
    if (!r || App.state.activePage!=='lab') {
      if (!r) App.toast('没有找到这条实验记录。');
      return false;
    }
    reveal(r);
    return true;
  }
  async function openProject(key) {
    if (!await activate() || !key || state.writing) return false;
    clearTimeout(debounce);
    state.project=key;
    state.query=state.phase='';
    state.checked.clear();
    filterOptions();
    applyFilter();
    root.closest('main').scrollTop=0;
    return state.names.has(key) || state.matches.length>0;
  }
  async function newForProject(key) {
    if (!await activate() || state.writing) return false;
    if (key && !state.names.has(key)) {
      App.toast('未找到原科研条目，请选择其他条目。');
      return false;
    }
    editor('new',key);
    return true;
  }
  function currentContext() {
    const r=selected();
    if (!r || r.deletedAt) return null;
    return {id:r.id,projectKey:state.names.has(r.projectKey)?r.projectKey:'',title:r.title};
  }
  window.LabNotebook={render,open,newForProject,openProject,currentContext};
})();
