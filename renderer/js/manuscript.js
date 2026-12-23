'use strict';

// Manuscripts stay in this window. Saving a report or linking an excerpt is explicit.
(() => {
  const root = () => App.el('page-compare');
  const q = sel => root().querySelector(sel);
  const esc = v => App.esc(v);
  const titles = ['原稿','修订稿'];
  const labels = {all:'全部变更', modified:'修改', added:'新增', removed:'删除', unchanged:'未变'};
  const paths = {
    page:'M5 3h9l5 5v13H5z M14 3v6h5 M9 13h6 M9 17h4',
    swap:'M3 8h17l-4-4 M21 16H4l4 4',
    copy:'M9 9h11v12H9z M5 15H3V3h11v2',
    save:'M12 3v11m-4-4 4 4 4-4 M4 15v5h16v-5',
    compare:'M3 4h7v16H3z M14 4h7v16h-7z M6 9h1 M17 9h1 M17 13h1',
    link:'M9 15l6-6 M10 7l2-2a5 5 0 0 1 7 7l-2 2 M7 10l-2 2a5 5 0 0 0 7 7l2-2',
    lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
    back:'M20 12H4l6-6 M4 12l6 6'
  };
  const icon = name => `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
  const btn = (act,title,cls='',attr='') => `<button type="button" class="ms-btn ${cls}" data-ms="${act}" ${attr}>${title}</button>`;
  const blank = () => ({mode:'file',file:null,text:''});
  const state = {sources:[blank(),blank()], result:null, filter:'all', query:'', page:0, editing:true, busy:false};
  let target=null;
  const pageSize = 25;
  function showTarget() {
    const bar=q('#msTarget');
    if (!bar) return;
    bar.hidden=!target;
    if (!target) {bar.replaceChildren();return;}
    const label=[target.title,'第 '+target.round+' 轮',target.reviewer].filter(Boolean).join(' · ');
    bar.innerHTML=`<div><b>${esc(label)}</b><span title="${esc(target.comment)}">${esc(target.comment||'已选择审稿意见')}</span></div>
      <div class="ms-tools">${btn('to-review',icon('back')+'返回意见','ms-link')}${btn('unlink','取消定位','ms-link','title="取消预选，已保存的关联不会改变"')}</div>`;
  }
  function setTarget(value) {
    target=value?.roundId&&value?.entryId?{...value}:null;
    showTarget();
    if (target) scrollTop();
  }
  const total = () => state.result.changes.length - state.result.counts.unchanged;
  const ready = () => state.sources.every(s=>s.mode==='file' ? s.file : s.text.trim());
  const hasContent = () => state.sources.some(s=>s.file||s.text);
  const scope = '对比接受修订后的正文和表格文字。段号按非空段落计算，忽略版式、图片、页眉和页脚。';
  const main = () => root().closest('main');
  function scrollTop() {
    if (App.state.activePage==='compare') main().scrollTop=0;
    else if (App.pageScroll) App.pageScroll.compare=0;
  }
  function errors(err) {
    const msg=String(err?.message||'操作未完成，请重试。').replace(/^Error invoking remote method '[^']+': (?:Error: )?/,'');
    const box=q('.ms-error');
    if (box) {box.hidden=false;box.textContent=msg;}
    else App.toast(msg,'error');
  }
  const fileInfo=i=>{
    const s=state.sources[i],label=titles[i],file=s.file;
    return `<section class="ms-source ms-${i}" aria-label="${label}">
      <div class="ms-row"><h2><span>${i?'B':'A'}</span>${label}</h2>
        <div class="ms-switch">${['file','text'].map((key,j)=>btn(key,j?'粘贴文字':'本地文件','','data-side="'+i+'" aria-pressed="'+(s.mode===key)+'"')).join('')}</div>
      </div>
      ${s.mode==='file'?
        btn('pick',`${icon('page')}<b>${file?esc(file.name):'选择'+label+'文件'}</b><span>${file?'点击重新选择':'DOCX · TXT · MD'}</span>`,'ms-picker',`data-side="${i}" title="${esc(file?.path||'选择'+label)}"`):
        `<textarea aria-label="${label}文字" data-side="${i}" spellcheck="false" placeholder="在此粘贴${label}，用换行分隔段落"></textarea>`}
    </section>`;
  };
  function syncControls() {
    const run=q('[data-ms="run"]');
    if (!run) return;
    run.disabled=state.busy||!ready();
    q('[data-ms="swap"]').disabled=state.busy||!hasContent();
    q('[data-ms="reset"]').disabled=state.busy||!hasContent();
    q('[data-ms="example"]').hidden=hasContent();
    if (q('[data-ms="resume"]')) q('[data-ms="resume"]').hidden=!state.result;
  }
  function draw() {
    const result=state.result, edit=state.editing;
    root().innerHTML=`<div class="ms-top ms-row">
      <header><h1>论文版本对比</h1><p>${edit?'选择两版文稿，也可以只粘贴需要核对的段落。':'逐段核对改动，或把选中的段落关联到审稿意见。'}</p></header>
      <div class="ms-tools">${edit?
        btn('example','试用示例','ms-link')+btn('reset','清空')+btn('swap',icon('swap')+'交换两版')+(result?btn('resume','返回结果','ms-primary'):''):
        btn('edit',icon('back')+'更换文稿')+btn('copy',icon('copy')+'复制摘要')+btn('export',icon('save')+'导出对比报告','ms-primary','title="导出所有变更为 Word 文档"')}</div></div>
      <div id="msTarget" hidden></div><p class="ms-error" role="alert" hidden></p>
      ${edit?`<div class="ms-grid">${state.sources.map((_,i)=>fileInfo(i)).join('')}</div>
        <div class="ms-row ms-run"><span>${icon('lock')}仅在本机处理，文稿不会自动保存</span>
        ${btn('run',icon('compare')+'开始对比','ms-primary','title="Ctrl + Enter"')}</div>
        <div class="ms-help"><strong>对比范围</strong><p>${scope}</p><p>每份文稿最多 40 万字符、8,000 段。旧版 .doc 请先另存为 .docx。</p></div>`:
        `<div class="ms-row ms-options"><div class="ms-filters" role="group" aria-label="筛选差异">${Object.entries(labels).map(([type,name])=>btn('filter',name+' <b>'+(type==='all'?total():result.counts[type])+'</b>','ms-'+type,`data-filter="${type}" aria-pressed="${state.filter===type}"`)).join('')}</div>
        <input type="search" id="msFind" aria-label="搜索两版正文" placeholder="搜索两版正文" value="${esc(state.query)}"></div>
        <div class="ms-board"><div class="ms-columns">${[result.before,result.after].map((info,i)=>`<div class="ms-${i}"><b>${titles[i]}</b><span title="${esc(info.name)}">${esc(info.name)}</span><small>${info.paragraphs} 段</small></div>`).join('')}</div>
        <div id="msRows"></div></div><div id="msPage" class="ms-row"></div><p class="ms-note">${scope}</p>`}`;
    showTarget();
    if (edit) {
      root().querySelectorAll('textarea').forEach(el=>{el.value=state.sources[el.dataset.side].text;});
      syncControls();
    } else showRows();
  }
  function cell(row,i) {
    const key=i?'after':'before',val=row[key],num=i?row.right:row.left;
    if (!num) return '<div class="ms-missing" aria-label="本版无此段">—</div>';
    const value=row[key+'Parts']?.map(part=>part.changed?'<mark>'+esc(part.text)+'</mark>':esc(part.text)).join('')
      ||(row.type==='unchanged'?esc(val):'<mark>'+esc(val)+'</mark>');
    return `<div class="ms-cell ms-${i}"><small>${titles[i]} · 第 ${num} 段</small><div>${value}</div></div>`;
  }
  function showRows() {
    const {result,filter,query}=state,needle=query.trim().toLocaleLowerCase();
    const matches=[];
    result.changes.forEach((row,i)=>{
      if (filter==='all'?row.type==='unchanged':row.type!==filter) return;
      if (needle && ![row.before,row.after].some(s=>s.toLocaleLowerCase().includes(needle))) return;
      matches.push(i);
    });
    const pages=Math.ceil(matches.length/pageSize),count=matches.length;
    state.page=Math.max(0,Math.min(pages-1,state.page));
    const start=state.page*pageSize;
    q('#msRows').innerHTML=matches.slice(start,start+pageSize).map(i=>{
      const row=result.changes[i];
      return `<article class="ms-diff ms-${row.type}"><div class="ms-row ms-bar"><b>${labels[row.type]}</b>
        ${row.type==='unchanged'?'':btn('attach',icon('link')+'关联审稿意见','ms-link',`data-index="${i}"`)}</div>
        <div class="ms-pair">${cell(row,0)}${cell(row,1)}</div></article>`;
    }).join('')||`<div class="ms-empty">${!total()&&!needle?'两版提取的正文一致。选择“未变”可以核对原文。':'没有符合条件的段落，请切换筛选或更换关键词。'}</div>`;
    q('#msPage').innerHTML=`<span role="status">${count?'显示 '+(start+1)+'–'+Math.min(start+pageSize,count)+'，共 '+count+' 处':'共 0 处'}</span>${pages>1?`<div class="ms-tools">${btn('prev','上一页','',state.page?'':'disabled')}${state.page+1} / ${pages}${btn('next','下一页','',state.page===pages-1?'disabled':'')}</div>`:''}`;
  }
  async function run() {
    if (!ready()||state.busy) return;
    if (!window.api.writing?.compare) throw new Error('请使用 Windows 桌面端进行文稿对比。');
    const inputs=state.sources.map((s,i)=>s.mode==='file'?s.file:{text:s.text,name:'粘贴的'+titles[i]});
    state.busy=true;
    root().setAttribute('aria-busy','true');
    root().querySelectorAll('button,textarea').forEach(el=>el.disabled=true);
    q('[data-ms="run"]').textContent='正在对比…';
    try {
      const result=await window.api.writing.compare(...inputs);
      Object.assign(state,{result,editing:false,query:'',page:0,filter:'all'});
    } finally {
      state.busy=false;
      root().removeAttribute('aria-busy');
      draw();scrollTop();
    }
  }
  async function exportReport(res) {
    const blocks=[{kind:'title',text:'论文版本对比报告'},{kind:'p',text:'原稿　'+res.before.name+'\n修订稿　'+res.after.name},
      {kind:'muted',text:scope},{kind:'heading',text:'变更摘要'},{kind:'p',text:res.summary}];
    for (const row of res.changes) {
      if (row.type==='unchanged') continue;
      const place=[row.left?'原稿第 '+row.left+' 段':'',row.right?'修订稿第 '+row.right+' 段':''].filter(Boolean).join(' → ');
      blocks.push({kind:'heading',text:labels[row.type]+'　'+place});
      if (row.before) blocks.push({kind:'before',text:'原稿　'+row.before});
      if (row.after) blocks.push({kind:'after',text:'修订　'+row.after});
    }
    const out=await window.api.writing.exportDocument({title:'论文版本对比报告',suggestedName:'论文对比-'+res.after.name.replace(/\.(docx|md|txt)$/i,'')+'.docx',blocks});
    if (out.ok) App.toast('已导出全部变更','ok');
    else if (!out.canceled) throw new Error(out.error||'无法导出报告。');
  }
  async function action(button) {
    if (state.busy||button.disabled) return;
    const {ms,side,filter,index}=button.dataset;
    const source=state.sources[side];
    q('.ms-error').hidden=true;
    switch (ms) {
      case 'pick': {
        if (!window.api.writing?.pick) throw new Error('请从 Windows 桌面端选择文稿。');
        const choice=await window.api.writing.pick();
        if (!choice) return;
        source.file=choice; state.result=null;break;
      }
      case 'file': case 'text':
        if (ms===source.mode) return;
        source.mode=ms;state.result=null;break;
      case 'reset':
        if (!confirm('清空本次选择和粘贴的文字？原文件将保留。')) return;
        state.sources=[blank(),blank()];state.result=null;break;
      case 'example':
        if (hasContent()) return;
        state.sources=[
          '光照条件对薄膜透光率的影响\n本研究采用三组独立样品，测量其平均透光率。\n样品在室温下静置 10 分钟。\n仪器型号见附录。\n实验结果与初始假设一致。',
          '光照条件对薄膜透光率的影响\n本研究采用六组独立样品，测量其平均透光率及标准差。\n样品在室温下静置 30 分钟。\n实验结果与初始假设一致。\n后续研究将进一步评估湿度的影响。'
        ].map(text=>({mode:'text',text,file:null}));break;
      case 'swap': state.sources.reverse();state.result=null;break;
      case 'run': return run();
      case 'edit': state.editing=true;scrollTop();break;
      case 'resume': state.editing=false;scrollTop();break;
      case 'filter':
        state.filter=filter; state.page=0;
        root().querySelectorAll('[data-filter]').forEach(el=>el.setAttribute('aria-pressed',String(el===button)));
        return showRows();
      case 'prev':case 'next':
        state.page+=ms==='prev'?-1:1;showRows();scrollTop();return;
      case 'copy':
        await navigator.clipboard.writeText(state.result.summary);
        return App.toast('已复制变更摘要','ok');
      case 'export':
        button.disabled=true;
        try {await exportReport(state.result);} finally {button.disabled=false;}
        return;
      case 'unlink': setTarget(null);return;
      case 'to-review': {
        if (!target) return;
        await App.loadScript('js/revisions.js');
        if (App.state.activePage==='compare' && target) await window.Revisions.openRound(target.roundId,target.entryId);
        return;
      }
      case 'attach': {
        const {before,after,left,right}=state.result.changes[index];
        await App.loadScript('js/revisions.js');
        if (App.state.activePage==='compare') await window.Revisions.attachComparison({before,after,left,right,target:target&&{roundId:target.roundId,entryId:target.entryId}});
        return;
      }
      default:return;
    }
    draw();
    if (ms==='text') q('textarea[data-side="'+side+'"]').focus();
  }
  function render() {
    if (q('.ms-top')) return;
    root().addEventListener('click',e=>{
      const el=e.target.closest('[data-ms]');
      if (el) action(el).catch(errors);
    });
    root().addEventListener('input',e=>{
      if (e.target.id==='msFind') {
        state.query=e.target.value;state.page=0;showRows();
      } else if (e.target.matches('textarea[data-side]')) {
        state.sources[e.target.dataset.side].text=e.target.value;
        state.result=null;syncControls();
      }
    });
    root().addEventListener('keydown',e=>{
      if (state.editing&&e.ctrlKey&&e.key==='Enter'&&!e.isComposing) {e.preventDefault();run().catch(errors);}
    });
    draw();
  }
  window.Manuscript={render,setTarget};
})();
