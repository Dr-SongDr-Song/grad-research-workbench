'use strict';
(() => {
  const page = document.getElementById('page-treasures');
  const $ = id => document.getElementById('tr-'+id);
  const esc = v => App.esc(v);
  const api = window.api, store=api.store;
  const defaults = [
    ['art','绘图参考','#057d79','M3 4h18v16H3z M3 17l6-6 5 5 3-3 4 4 M16 9h.1','摘要附图 机理图 实验结果图 组图排版 配色 流程图 表征图'],
    ['write','写作素材','#355fc2','M14 5l5 5M4 20l5-1L21 7l-5-5L4 14zM13 20h8','论文表达 段落结构 摘要与引言 结果与讨论 审稿回复'],
    ['lab','实验方法','#976129','M9 3h6m-5 0v7L4 19q-.8 2 2 2h12q3 0 2-2l-6-9V3M8 14h8','合成方法 表征技巧 反应条件 数据处理 计算模拟'],
    ['idea','科研思路','#b2543d','M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9zM10 21h4M12 17v-6','选题方向 创新点 机理解释 实验设计'],
    ['tool','实用工具','#6849ae','M7 6l-6 6 6 6m10-12 6 6-6 6M14 3l-4 18','软件 网站 程序代码 Origin 脚本 AI 工具'],
    ['read','优质资源','#347393','M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14','论文 教程 数据库 课程 模板'],
    ['misc','其他收藏','#697583','M3 6h18v15H3z M2 3h20v4H2z M10 11h4',''],
  ].map(([id,name,color,icon,subs])=>({id,name,color,icon,subs:subs?subs.split(' '):[]}));
  const inbox={id:'inbox',name:'待整理',color:'#926431',icon:'M2 13l4-9h12l4 9v7H2zM2 13h6l2 3h4l2-3h6',subs:[]};
  const icons={
    heart:'M12 21 3.4 12.5C-2 6 6 0 12 6c6-6 14 0 8.6 6.5Z',
    folder:'M2 6a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v10H2z',
    search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
    grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    link:'M9 15l6-6M7 10l-3 3a5 5 0 0 0 7 7l3-3M10 7l3-3a5 5 0 0 1 7 7l-3 3',
    plus:'M12 4v16M4 12h16', file:'M5 3h9l5 5v13H5ZM14 3v6h5M8 13h8M8 17h6'
  };
  const svg = (key,size=18)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="${icons[key]||key}"/></svg>`;
  const option=(id,name,active)=>`<option value="${esc(id)}"${id===active?' selected':''}>${esc(name)}</option>`;
  const fail=error=>String(error.message||error).replace(/^Error invoking remote method '[^']+': (?:Error: )?/,'');
  const warn=e=>App.toast(fail(e),'error');
  const clean=s=>String(s||'').toLowerCase().trim();
  const goodUrl=s=>{try{return /^https?:\/\//i.test(s) && !!new URL(s).hostname;}catch{return false;}};
  const fileIsImage=file=>file && /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name);
  const limit=50*1024*1024;
  let rows=[], folders=[], projects=[], cats=[], byId=new Map(), projectsById=new Map();
  let active='all', sub='', project='', liked=false, query='', count=48, run=0, saving=false;
  const category=row=>byId.get(row.category)||inbox;
  const folderOptions=key=>[inbox,...cats].map(c=>option(c.id,c.name,key)).join('');
  const projectOptions=(key,title)=>option('',title,key)+
    (key&&!projectsById.has(key)?option(key,'原科研条目不可用',key):'')+
    projects.map(p=>option(p.key,p.name+(p.archived?' · 已归档':''),key)).join('');
  const selected=key=>active===key;
  const stamp=row=>({updatedAt:row.updatedAt??null,createdAt:row.createdAt??null});
  const topics=c=>[...new Set([...(c?.subs||[]),...rows.filter(r=>r.category===c?.id && r.sub).map(r=>r.sub)])];
  const matches=r=>(!liked||r.liked) && (!project||project===r.projectKey) &&
    (!query || clean([r.title,r.note,r.tags,r.file?.name,r.journal,r.figure,r.url,r.sub,category(r).name,
      projectsById.get(r.projectKey)?.name,r.galleryId?'顶刊图库':''].join(' ')).includes(clean(query)));
  function reset() {
    active='all';sub='';project='';liked=false;query='';count=48;
  }
  function setup() {
    page.innerHTML=`
      <header class="tr-head">
        <div><h1>宝藏库</h1><span id="tr-stats"></span></div>
        <div><button data-tr="manage">管理分类</button><button data-tr="gallery">顶刊图库 ↗</button>
          <button class="tr-primary" data-tr="new">${svg('plus',16)}新建收藏</button></div>
      </header>
      <section class="tr-library">
        <div class="tr-tools">
          <div id="tr-scopes" class="tr-scroll"></div>
          <div class="tr-fields"><label class="tr-search">${svg('search',17)}<input id="tr-search" aria-label="搜索收藏" type="search" placeholder="搜索标题、内容或来源"></label>
            <select id="tr-project" aria-label="按科研条目筛选"></select></div>
        </div>
        <nav id="tr-folders" aria-label="收藏分类"></nav>
        <div id="tr-topics" class="tr-scroll" aria-label="细分分类"></div>
      </section>
      <div class="tr-summary"><strong id="tr-heading" aria-live="polite"></strong>
        <button data-tr="reset" id="tr-reset">清除筛选</button><span>Ctrl + V 粘贴文字、链接或图片，也可以拖入文件</span></div>
      <div id="tr-cards"></div>
      <div id="tr-end"></div>
      <div class="tr-drop" hidden>松开鼠标，添加到宝藏库</div>
      <dialog class="tr-dialog" id="tr-dialog" aria-labelledby="tr-dialog-title"></dialog>`;
    $('search').oninput=e=>{query=e.target.value;count=48;draw();};
    $('project').onchange=e=>{project=e.target.value;count=48;draw();};
    page.addEventListener('click',e=>handle(e).catch(warn));
    page.addEventListener('change',e=>{
      const select=e.target.closest('[data-tr-move]');
      if (!select) return;
      const row=byRow(select);
      if (!row) return;
      select.disabled=true;
      saveRow(row,{category:select.value, sub:''}).then(()=>App.toast('已移至'+category(rows.find(r=>r.id===row.id)||row).name,'ok'))
        .catch(error=>{warn(error);select.value=category(row).id;select.disabled=false;});
    });
    document.addEventListener('paste',e=>{
      if (App.state.activePage!=='treasures' || document.querySelector('dialog[open],.modal-mask:not(.hidden)') ||
          e.target.closest('input,textarea,select,[contenteditable=true]')) return;
      const file=e.clipboardData.files[0], text=e.clipboardData.getData('text/plain');
      if (!file&&!text) return;
      e.preventDefault();editor(null,file,text);
    });
    const drop=page.querySelector('.tr-drop');
    page.addEventListener('dragover',e=>{
      if (!e.dataTransfer.types.includes('Files')) return;
      e.preventDefault(); if (!$('dialog').open) drop.hidden=false;
    });
    page.addEventListener('dragleave',e=>{if(!page.contains(e.relatedTarget))drop.hidden=true;});
    page.addEventListener('drop',e=>{
      drop.hidden=true;
      if (!e.dataTransfer.files.length) return;
      e.preventDefault();
      if ($('dialog').open) return;
      if (e.dataTransfer.files.length>1) return App.toast('请一次拖入一个文件，分别设置分类。','error');
      editor(null,e.dataTransfer.files[0]);
    });
  }
  async function render() {
    if (!$('cards')) setup();
    if (App.treasureProject) {reset();project=App.treasureProject;delete App.treasureProject;}
    if (App.treasureArt) {reset();active='art';delete App.treasureArt;}
    await refresh();
  }
  async function refresh() {
    const ticket=++run;
    const lists=await Promise.all([store.list('treasures'),store.list('treasureFolders'),ResearchRecords.list(store)]);
    if (ticket!==run) return;
    [rows,folders,projects]=lists;
    rows.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
    projectsById=new Map(projects.map(x=>[x.key,x]));
    cats=[...defaults,...folders.map(f=>({id:f.id,name:f.name,color:'#5268a2',icon:'folder',subs:[]}))];
    byId=new Map([inbox,...cats].map(c=>[c.id,c]));
    if (!byId.has(active) && !selected('all')) {active='all';sub='';}
    if (sub && !topics(byId.get(active)).includes(sub)) sub='';
    $('search').value=query;
    $('project').innerHTML=projectOptions(project,'全部科研条目');
    draw();
  }
  const previews = new IntersectionObserver(entries=>{
    for(const entry of entries) if(entry.isIntersecting) {
      previews.unobserve(entry.target);
      getPreview(entry.target);
    }
  },{rootMargin:'220px'});
  async function getPreview(target,full=false) {
    const id=target.dataset.preview;
    let src='';
    try { src=await api.treasures?.preview(id,full); } catch {}
    if (!target.isConnected || target.dataset.preview!==id) return;
    if (!src) {target.textContent='暂无预览，点开查看来源';return;}
    const image=new Image();
    image.alt=target.getAttribute('aria-label') || '收藏预览';
    image.src=src;target.replaceChildren(image);
  }
  function draw() {
    const base=rows.filter(matches);
    const counts=new Map();
    base.forEach(r=>{const id=category(r).id;counts.set(id,(counts.get(id)||0)+1);});
    const cat=byId.get(active);
    const inCategory=base.filter(r=>!cat||category(r).id===active);
    const found=inCategory.filter(r=>!sub||r.sub===sub);
    $('stats').textContent=`${rows.length} 条收藏  ·  ${cats.length} 个分类`;
    const scope=(id,name,n,icon)=>`<button data-tr="scope" data-key="${id}" aria-pressed="${id==='liked'?liked:selected(id)}">${svg(icon,16)}${name} <b>${n}</b></button>`;
    $('scopes').innerHTML=scope('all','全部收藏',base.length,'grid')+scope('inbox','待整理',counts.get('inbox')||0,inbox.icon)+
      scope('liked','特别喜欢',rows.filter(r=>r.liked).length,'heart');
    $('folders').innerHTML=cats.map(c=>`<button class="tr-folder" aria-pressed="${selected(c.id)}" style="--ink:${c.color}" data-tr="scope" data-key="${esc(c.id)}">
      <i>${svg(c.icon,20)}</i><span title="${esc(c.name)}">${esc(c.name)}</span><b>${counts.get(c.id)||0}</b></button>`).join('')+
      `<button data-tr="manage" class="tr-extra">${svg('plus',15)}分类</button>`;
    const choices=cat?topics(cat):[];
    $('topics').hidden=!choices.length;
    $('topics').innerHTML=choices.length?['',...choices].map(label=>`<button data-tr="topic" data-key="${esc(label)}" aria-pressed="${sub===label}">${esc(label||'全部')}<b>${label ? inCategory.filter(r=>r.sub===label).length : inCategory.length}</b></button>`).join(''):'';
    $('heading').textContent=[cat?.name||'全部收藏',sub,liked?'特别喜欢':'',project?projectsById.get(project)?.name||'关联条目':''].filter(Boolean).join(' / ')+`   ·   ${found.length}`;
    $('reset').hidden=!(project||liked||sub||query);
    previews.disconnect();
    $('cards').innerHTML=found.slice(0,count).map(card).join('');
    $('cards').querySelectorAll('[data-preview]').forEach(t=>previews.observe(t));
    const filtered=!!(query||liked||project);
    $('end').innerHTML=found.length ? (found.length>count?`<button data-tr="more">再显示 ${Math.min(48,found.length-count)} 条</button>`:'') :
      `<section class="tr-blank">
         <svg width="150" height="101" viewBox="0 0 160 108" aria-hidden="true">
           <ellipse cx="80" cy="96" rx="65" ry="6" fill="#e9eff6"/>
           <path d="M26 81V30q0-5 6-5h36l11 10h49q6 0 6 6v41Z" fill="#70b5ac"/>
           <g transform="rotate(-10 83 39)"><rect x="45" y="15" width="60" height="66" rx="5" fill="#eef5ff" stroke="#acbdd8"/><path d="M55 26h25M55 32h38" stroke="#799ac8" stroke-width="3"/></g>
           <g transform="rotate(9 99 46)"><rect x="73" y="13" width="48" height="60" rx="4" fill="#fff" stroke="#c7d7e6"/><rect x="79" y="19" width="36" height="30" rx="2" fill="#e0f1f2"/><circle cx="105" cy="27" r="5" fill="#eab656"/><path d="m79 46 13-14 9 8 5-5 9 11" fill="#65aaa5"/></g>
           <path d="M22 50q-1-5 6-5h104q7 0 6 5l-5 37q-1 6-8 6H35q-7 0-8-6Z" fill="#d9f3ec" stroke="#63ae9e" stroke-width="1.6"/>
           <path d="M68 58h24" stroke="#439989" stroke-width="4" stroke-linecap="round"/>
           <path d="M138 9v16m-8-8h16M17 26v10m-5-5h10" stroke="#e6a133" stroke-width="2.5" stroke-linecap="round"/>
         </svg>
         <h2>${filtered?'没有匹配的收藏':cat?'这里还没有收藏':'收下第一份好资料'}</h2>
         <p>${filtered?'可以调整筛选条件，也可以直接添加收藏。':selected('art')?'在顶刊图库点星标，摘要附图、机理图和实验结果图会自动分类。':'粘贴有用的文字、链接或截图，暂时不分类可以放入「待整理」。'}</p>
         <div><button class="tr-primary" data-tr="new">${svg('plus',16)}新建收藏</button><button data-tr="${filtered?'reset':'gallery'}">${filtered?'清除筛选':'去顶刊图库'}</button></div></section>`;
  }
  function card(row) {
    const c=category(row), name=projectsById.get(row.projectKey)?.name;
    const url=goodUrl(row.url)?new URL(row.url):null;
    const hasImage=row.galleryId||row.file?.image;
    const caption=row.galleryId?[row.journal,row.figure].filter(Boolean).join(' · '):row.file?.name||url?.host;
    return `<article class="tr-card" data-row="${esc(row.id)}" style="--ink:${c.color}">
      ${hasImage?`<button class="tr-preview" data-tr="edit" data-preview="${esc(row.id)}" aria-label="预览 ${esc(row.title)}">${svg(c.icon,32)}</button>`:''}
      <div class="tr-line"><button data-tr="to-category" title="查看同类收藏">${svg(c.icon,15)}${esc(c.name)}${row.sub && c.id===row.category?' · '+esc(row.sub):''}</button>
        <button class="tr-heart" data-tr="heart" aria-pressed="${!!row.liked}" title="${row.liked?'取消特别喜欢':'特别喜欢'}">${svg('heart',17)}</button></div>
      <button class="tr-copy" data-tr="edit"><strong>${esc(row.title)}</strong>
        ${row.note && row.note!==row.title?`<span>${esc(row.note)}</span>`:''}
        ${row.tags?`<small>${esc(row.tags)}</small>`:''}</button>
      ${caption?`<button class="tr-source" data-tr="${row.galleryId?'figure':row.file?'reveal':'link'}" title="${esc(caption)}">${svg(row.file?'file':'link',14)}<span>${esc(caption)}</span> ↗</button>`:''}
      ${name?`<button class="tr-project" data-tr="project" title="${esc(name)}">${svg('folder',14)}<span>${esc(name)}</span></button>`:''}
      <footer><select data-tr-move aria-label="移动到分类" title="快速改分类">${folderOptions(c.id)}</select>
        <time>${esc((row.createdAt||'').slice(0,10))}</time><button data-tr="edit">编辑</button></footer></article>`;
  }
  const byRow=el=>rows.find(r=>r.id===el.closest('[data-row]')?.dataset.row);
  async function saveRow(row,patch) {
    if (!await store.update('treasures',row.id,patch,stamp(row))) throw new Error('此收藏已变更，请重新打开。');
    await refresh();
  }
  async function handle(event) {
    const el=event.target.closest('[data-tr]');
    if (!el || el.disabled || saving) return;
    const row=byRow(el), key=el.dataset.key;
    switch(el.dataset.tr) {
      case 'scope':
        if (key==='liked') liked=!liked;
        else {active=key;sub='';if(key==='all') liked=false;}
        count=48;draw();return;
      case 'to-category': active=category(row).id;sub=active===row.category?row.sub||'':'';draw();return;
      case 'topic': sub=key;count=48;draw();return;
      case 'reset': reset();$('search').value='';$('project').value='';draw();return;
      case 'more': count+=48;draw();return;
      case 'heart': return saveRow(row,{liked:!row.liked});
      case 'manage': return manage();
      case 'new': return editor();
      case 'edit': return editor(row);
      case 'link': if(goodUrl(row.url)) return api.shell.openExternal(row.url);return;
      case 'reveal': return api.treasures.reveal(row.id);
      case 'project': $('dialog').close();return App.openProject(row.projectKey);
      case 'figure': App.treasureFigure=row.galleryId;$('dialog').close();return App.navigate('gallery');
      case 'gallery': return App.navigate('gallery');
      case 'cancel': $('dialog').close();return;
      case 'zoom': el.classList.toggle('tr-zoom');return;
    }
  }
  function modal(title,html,row) {
    const d=$('dialog');
    d.dataset.row=row?.id||'';
    d.innerHTML=`<form id="tr-form"><header><h2 id="tr-dialog-title">${esc(title)}</h2>
      <button aria-label="关闭" type="button" data-tr="cancel">×</button></header>${html}
      <p id="tr-alert" role="alert"></p></form>`;
    d.oncancel=e=>{if(saving)e.preventDefault();};
    if(!d.open)d.showModal();
    return d;
  }
  async function action(fn) {
    if (saving) return;
    saving=true;
    const d=$('dialog'),form=$('form');
    $('alert').textContent='';
    form.inert=true;
    try {await fn();}
    catch(e) {if(d.open)$('alert').textContent=fail(e);else warn(e);}
    finally{form.inert=false;saving=false;}
  }
  function manage() {
    const d=modal('管理分类',`<p>七个常用分类固定保留。移除自建分类后，里面的收藏会显示在「待整理」，可从回收站恢复分类。</p>
      <div class="tr-custom"><input id="tr-foldername" aria-label="新分类名称" placeholder="例如 催化机理、答辩素材" required maxlength="24"><button class="tr-primary" type="submit">添加分类</button></div>
      <div id="tr-customlist">${folders.map(f=>`<div class="tr-custom" data-id="${esc(f.id)}"><input aria-label="分类名称" value="${esc(f.name)}" maxlength="24"><button type="button" data-rename>改名</button><button type="button" class="tr-danger" data-delete>移除</button></div>`).join('')}</div>`);
    const check=(value,id)=>{
      const name=value.trim();
      if (!name) throw new Error('请填写分类名称。');
      if (['全部收藏','待整理','特别喜欢'].includes(name)||cats.some(c=>c.id!==id && clean(c.name)===clean(name))) throw new Error('这个分类名称已使用。');
      return name;
    };
    $('form').onsubmit=e=>{
      e.preventDefault();action(async()=>{
        const f=await store.create('treasureFolders',{name:check($('foldername').value)});
        reset();active=f.id;d.close();await refresh();
      });
    };
    $('customlist').onclick=e=>{
      const item=e.target.closest('[data-id]');
      if(!item || !e.target.closest('button')) return;
      const f=folders.find(c=>c.id===item.dataset.id);
      action(async()=>{
        if (e.target.hasAttribute('data-rename')) {
          await store.update('treasureFolders',f.id,{name:check(item.querySelector('input').value,f.id)},stamp(f));
        } else {
          if (!confirm('将分类「'+f.name+'」移入回收站？收藏会保留在「待整理」。')) return;
          await store.remove('treasureFolders',f.id,stamp(f));
          if(active===f.id){active='inbox';sub='';}
        }
        await refresh();manage();
      });
    };
    $('foldername').focus();
  }

  function editor(row=null,file=null,text='') {
    if (file?.size>limit) return warn('单个文件不能超过 50 MB。');
    const isUrl=goodUrl(text.trim()) && !/\s/.test(text.trim());
    const initial=row?category(row).id:selected('all')?'inbox':active;
    const d=modal(row?'查看与编辑':'新建收藏',`
      ${row?.galleryId||row?.file?.image?`<button type="button" class="tr-preview tr-large" data-tr="zoom" data-preview="${esc(row.id)}" title="点击展开或缩小图片">加载预览…</button>`:''}
      ${row?`<div class="tr-links">
        ${row.galleryId?`<button type="button" data-tr="figure">${esc(row.journal)} · ${esc(row.figure)} ↗</button>`:''}
        ${row.file?`<button type="button" data-tr="reveal">定位文件 · ${esc(row.file.name)} ↗</button>`:''}
        ${goodUrl(row.url)?'<button type="button" data-tr="link">打开来源 ↗</button>':''}
        ${projectsById.has(row.projectKey)?'<button type="button" data-tr="project">去科研条目 ↗</button>':''}
      </div>`:''}
      <div class="tr-pair">
        <label>分类<select id="tr-category">${folderOptions(initial)}</select></label>
        <label>细分分类<select id="tr-sub"></select></label>
      </div>
      <input id="tr-ownsub" hidden aria-label="新细分分类" placeholder="输入细分名称" maxlength="24">
      <label>标题<input id="tr-title" placeholder="可留空，自动从内容、网址或文件名提取" value="${esc(row?.title||'')}"></label>
      <label>内容与批注<textarea id="tr-note" rows="4" placeholder="粘贴文字，或记下这份资料值得借鉴的地方">${esc(row?.note||(isUrl?'':text))}</textarea></label>
      <label>来源网址<input type="url" id="tr-url" placeholder="https://" value="${esc(row?.url||(isUrl?text.trim():''))}"></label>
      ${row?'':`<div class="tr-attach"><input type="file" id="tr-file" hidden><button type="button" id="tr-choose">${svg('file',15)}选择文件</button>
        <span id="tr-filename"></span><button type="button" id="tr-detach" hidden>移除</button><img id="tr-sample" hidden alt="待收藏图片"></div>`}
      <div class="tr-pair"><label>关联科研条目<select id="tr-related">${projectOptions(row?row.projectKey||'':project,'无关联')}</select></label>
        <label>标签<input id="tr-tags" value="${esc(row?.tags)}" placeholder="如 方法、图示、写作"></label></div>
      <footer>${row?'<button type="button" class="tr-danger" id="tr-trash">移入回收站</button>':''}<span></span>
       <button type="button" data-tr="cancel">取消</button><button type="submit" class="tr-primary">${row?'保存修改':'保存收藏'}</button></footer>`,row);
    const topicList=value=>{
      const c=byId.get($('category').value);
      $('sub').disabled=c===inbox;
      $('sub').innerHTML=option('','未细分',value)+topics(c).map(t=>option(t,t,value)).join('')+'<option value="" data-create>＋ 自定义细分</option>';
      $('ownsub').hidden=true;$('ownsub').value='';
    };
    topicList(row?(row.category===initial?row.sub:''):sub);
    $('category').onchange=()=>topicList('');
    $('sub').onchange=()=>{
      $('ownsub').hidden=!$('sub').selectedOptions[0].hasAttribute('data-create');
      if(!$('ownsub').hidden)$('ownsub').focus();
    };
    let objectUrl;
    const cleanup=()=>{if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl='';};
    d.onclose=cleanup;
    if (row) {
      const preview=d.querySelector('[data-preview]');
      if (preview) getPreview(preview,true);
      $('trash').onclick=()=>action(async()=>{
        if (!confirm('将这条收藏移入回收站？可在回收站恢复。')) return;
        await store.remove('treasures',row.id,stamp(row));d.close();
        if(row.galleryId) await window.Gallery?.syncStars();
        await refresh();App.toast('已移入回收站','ok');
      });
    } else {
      function attach(next) {
        if (next && (!next.size||next.size>limit)) {$('alert').textContent='请添加小于等于 50 MB 的非空文件。';return;}
        cleanup();file=next;$('alert').textContent='';
        $('filename').textContent=file?file.name:'可粘贴图片，或添加单个文件（≤ 50 MB）';
        $('detach').hidden=!file;$('sample').hidden=!fileIsImage(file);
        if (fileIsImage(file)) {
          objectUrl=URL.createObjectURL(file);$('sample').src=objectUrl;
        }
      }
      attach(file);
      $('choose').onclick=()=>$('file').click();
      $('detach').onclick=()=>{attach(null);$('file').value='';};
      $('file').onchange=e=>attach(e.target.files[0]);
      $('form').onpaste=e=>{
        const f=e.clipboardData?.files[0];
        if(f){e.preventDefault();attach(f);}
        else if (!$('url').value && !$('title').value && e.target===$('title') && goodUrl(e.clipboardData.getData('text/plain').trim())) {
          e.preventDefault();$('url').value=e.clipboardData.getData('text/plain').trim();
        }
      };
      $('form').ondrop=e=>{e.preventDefault();e.stopPropagation();if(e.dataTransfer.files.length===1)attach(e.dataTransfer.files[0]);else $('alert').textContent='请一次拖入一个文件。';};
    }
    $('form').onsubmit=e=>{
      e.preventDefault();action(async()=>{
        const note=$('note').value.trim(),url=$('url').value.trim(),tags=$('tags').value.trim();
        if(url&&!goodUrl(url)) throw new Error('来源请输入 http 或 https 网址。');
        const title=$('title').value.trim()||note.split('\n')[0].slice(0,80)||file?.name||row?.file?.name||(url?new URL(url).hostname:'');
        if(!title)throw new Error('请填写标题、内容、来源网址或添加文件。');
        const cat=$('category').value;
        const detail=cat==='inbox'?'':$('ownsub').hidden?$('sub').value:$('ownsub').value.trim();
        if(!$('ownsub').hidden&&!detail)throw new Error('请填写细分名称。');
        const patch={category:cat,sub:detail,title,note,url,tags,projectKey:$('related').value};
        if(row) {
          if(!await store.update('treasures',row.id,patch,stamp(row)))throw new Error('当前收藏已变更，请重新打开。');
        } else {
          patch.liked=liked;
          if(file) {
            if(!api.treasures)throw new Error('请在桌面版中保存文件。');
            await api.treasures.addFile(new Uint8Array(await file.arrayBuffer()),file.name,patch);
          } else await store.create('treasures',patch);
          query='';if(project!==patch.projectKey)project='';
          if(!selected('all'))active=cat;
          if(sub!==detail)sub='';
        }
        d.close();await refresh();App.toast('已保存到「'+(byId.get(cat)||inbox).name+'」','ok');
      });
    };
    if(!row)$('title').focus();
  }
  window.Treasures={render,refresh};
})();
