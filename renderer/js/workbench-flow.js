'use strict';
(() => {
  const el=id=>document.getElementById(id), esc=v=>App.esc(v);
  const groups=[
    ['日常安排',['today','tasks','dailyPlan','time','board','reports']],
    ['科研与写作',['pm','lab','literature','submissions','revisions','compare','graduation','projects','assistant','inspirations','reader','achievements']],
    ['素材与工具',['gallery','palette','treasures','originLayout','realspace','watermark','github','site']],
    ['个人与系统',['assetTrends','financeRecords','cityCost','fitness','power','resources','usage','settings']]
  ];
  const pages=groups.flatMap(([,keys])=>keys);
  const category=page=>groups.find(([,keys])=>keys.includes(window.CompactNav.primary(page)))?.[0]||'工作台';
  const labels=new Map([...el('nav').querySelectorAll('.nav-item')].map(n=>[n.dataset.page,n.querySelector('span:not(.nav-ico)')?.textContent.trim()]));
  const name=page=>labels.get(page)||'工作台';
  const report=err=>App.toast(err?.message||'操作未完成，请重试。','error');
  const recent=[], trail=[];
  let position=-1, owner=null;
  const menu=el('flowMenu');
  const modal=()=>document.querySelector('dialog[open],.modal-mask:not(.hidden)');
  const newest=(a,b)=>String(b.updatedAt||b.createdAt||b.date||'').localeCompare(String(a.updatedAt||a.createdAt||a.date||''));
  const earliest=(a,b)=>String(a.deadline||a.dueDate||'9999').localeCompare(String(b.deadline||b.dueDate||'9999'))||newest(a,b);
  const roundStats=round=>{
    const list=(round.entries||[]).filter(e=>e&&!e.deletedAt);
    const blank=v=>!String(v??'').trim();
    const gap=e=>[e.comment,e.response,e.reviewer,...(e.mode==='explained'?[]:[e.location,e.change])].some(blank);
    const incomplete=list.filter(e=>!e.done||gap(e));
    return {done:list.length-incomplete.length,total:list.length,missing:list.filter(gap).length,next:incomplete[0]||null};
  };
  App.revisionProgress=roundStats;
  App.submissionProject=record=>{
    if (!record) return '';
    const raw=record.linkedPmId;
    if (!raw) return record.projectKey||'';
    return /^project:/.test(raw)?raw:'pm:'+raw;
  };
  App.openProject=async(key,pane)=>{
    const route=App.routeId;
    const items=await ResearchRecords.list(window.api.store);
    if (route!==App.routeId) return false;
    if (!items.some(i=>i.key===key)) {
      App.toast('关联的科研条目已不可用，请重新选择。','error');
      return false;
    }
    ResearchPM.filterText='';
    el('pmProjectSearch').value='';
    if (!await ResearchPM.open(key,pane)) return false;
    document.querySelector('main.main').scrollTop=0;
    el('pmProjectList').querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'});
    if (pane==='notes') ResearchPM.noteInput()?.focus();
    return true;
  };

  function groupNav(nav,custom,grouped=true) {
    if (!nav) return;
    const items=[...nav.querySelectorAll('.nav-item')];
    if (!custom) items.sort((a,b)=>pages.indexOf(window.CompactNav.primary(a.dataset.page))-pages.indexOf(window.CompactNav.primary(b.dataset.page)));
    else if (grouped) {
      // Stable sort preserves the saved order inside each section.
      const rank=new Map(groups.flatMap(([,keys],i)=>keys.map(key=>[key,i])));
      items.sort((a,b)=>(rank.get(window.CompactNav.primary(a.dataset.page))??groups.length)-(rank.get(window.CompactNav.primary(b.dataset.page))??groups.length));
    }
    nav.classList.toggle('flow-grouped',grouped);
    const next=[];
    let last='';
    for (const item of items) {
      if (grouped && !item.hidden && !item.classList.contains('nav-hidden')) {
        const group=category(item.dataset.page);
        if (group!==last) {
          const title=document.createElement('div');
          title.className='flow-group';
          title.setAttribute('role','heading');
          title.setAttribute('aria-level','2');
          title.textContent=group;
          next.push(title);last=group;
        }
      }
      next.push(item);
    }
    nav.replaceChildren(...next);
  }
  function closeMenu(focus=false) {
    if (!owner) return;
    owner.setAttribute('aria-expanded','false');
    if (focus) owner.focus();
    menu.hidden=true;
    menu.replaceChildren();
    owner=null;
  }
  function commit(page,idx) {
    closeMenu();
    if (Number.isInteger(idx)&&trail[idx]===page) position=idx;
    else if (trail[position]!==page) {
      trail.splice(position+1);
      trail.push(page);
      if (trail.length>60) trail.shift();
      position=trail.length-1;
    }
    const previous=recent.indexOf(page);
    if (previous>=0) recent.splice(previous,1);
    recent.unshift(page);
    recent.length=Math.min(9,recent.length);
    for (const [button,step,title] of [[el('flowBack'),-1,'返回'],[el('flowForward'),1,'前进']]) {
      const dest=trail[position+step];
      button.disabled=!dest;
      button.title=title+(dest?' · '+name(dest):'')+'   Alt + '+(step<0?'←':'→');
    }
    el('flowHome').disabled=page==='today';
    el('flowName').textContent=name(page);
    el('flowGroup').textContent=category(page);
    el('flowRecent').disabled=recent.length<2;
  }
  function travel(delta) {
    const flowIndex=position+delta,page=trail[flowIndex];
    if (page&&!modal()) App.navigate(page,{flowIndex}).catch(report);
  }
  el('flowBack').onclick=()=>travel(-1);
  el('flowForward').onclick=()=>travel(1);
  el('flowHome').onclick=()=>App.navigate('today').catch(report);
  el('flowSearch').onclick=()=>ResearchQuick.open(null,true).catch(report);
  document.addEventListener('keydown',event=>{
    if (event.defaultPrevented||event.isComposing||modal()) return;
    if (owner&&event.key==='Escape') {
      event.preventDefault();event.stopPropagation();closeMenu(true);return;
    }
    if (event.altKey&&!event.ctrlKey&&!event.shiftKey&&['ArrowLeft','ArrowRight'].includes(event.key)&&
        !event.target.closest('input,textarea,select,[contenteditable=true]')) {
      event.preventDefault();
      if (!event.repeat) travel(event.key==='ArrowLeft'?-1:1);
    }
  });
  document.addEventListener('pointerdown',e=>{if (owner&&!menu.contains(e.target)&&!owner.contains(e.target)) closeMenu();},true);
  document.addEventListener('focusin',e=>{if (owner&&!menu.contains(e.target)&&!owner.contains(e.target)) closeMenu();});
  menu.addEventListener('keydown',e=>{
    const list=[...menu.querySelectorAll('button:not(:disabled)')];
    if (list.length&&['ArrowUp','ArrowDown','Home','End'].includes(e.key)) {
      e.preventDefault();
      const i=list.indexOf(document.activeElement);
      list[e.key==='Home'?0:e.key==='End'?list.length-1:(i+(e.key==='ArrowUp'?-1:1)+list.length)%list.length].focus();
    }
  });
  const openMenu=(button,title,options)=>{
    if (owner===button) return closeMenu(true);
    closeMenu();
    owner=button;
    button.setAttribute('aria-expanded','true');
    menu.innerHTML=`<div class="flow-menu-label">${esc(title)}</div>`+options.map(([label,note],i)=>
      `<button type="button" data-flow-choice="${i}"><strong>${esc(label)}</strong><span>${esc(note)}</span></button>`).join('');
    menu.onclick=e=>{
      const row=e.target.closest('[data-flow-choice]');
      if (!row) return;
      const act=options[+row.dataset.flowChoice][2];
      closeMenu(true);
      Promise.resolve().then(act).catch(report);
    };
    menu.style.right=Math.max(12,el('flowTop').getBoundingClientRect().right-button.getBoundingClientRect().right)+'px';
    menu.hidden=false;
    menu.querySelector('button')?.focus();
  };
  el('flowRecent').onclick=event=>openMenu(event.currentTarget,'本次打开过的页面',
    recent.slice(1).map(page=>[name(page),category(page),()=>App.navigate(page)]));
  function contextKey() {
    switch (App.state.activePage) {
      case 'pm':return ResearchPM.current()?.key;
      case 'lab':return window.LabNotebook?.currentContext?.()?.projectKey;
      case 'submissions':return window.Submissions?.currentContext?.()?.projectKey;
      case 'revisions':return window.Revisions?.currentContext?.()?.projectKey;
      default:return '';
    }
  }
  async function create(type,item) {
    const key=item?.key;
    if (type==='tasks') return Tasks.openFromPage(null,key?{projectId:item.taskId}:undefined);
    if (type==='pm') {
      if (await App.navigate('pm')) ResearchPM.openDialog();
    } else if (type==='lab') {
      if (await App.navigate('lab')) await LabNotebook.newForProject(key||'');
    } else if (type==='submissions') {
      if (await App.navigate('submissions')) await Submissions.newForProject(key||'');
    } else if (type==='revisions') {
      if (await App.navigate('revisions')) el('page-revisions').querySelector('[data-rv=new],[data-rv=standalone]')?.click();
    }
  }
  let createRun=0;
  el('flowCreate').onclick=async event=>{
    const button=event.currentTarget,run=++createRun,route=App.routeId;
    if (owner===button) return closeMenu(true);
    const key=contextKey();
    try {
      const item=key?(await ResearchRecords.list(window.api.store)).find(row=>row.key===key):null;
      if (run!==createRun||route!==App.routeId||modal()) return;
      openMenu(button,item?'当前条目 · '+item.name:'快速新建',[
        ['待办','tasks'],['实验记录','lab'],['投稿','submissions'],['返修','revisions'],['科研条目','pm']
      ].map(([label,type],i)=>[label,i<3&&item?'关联当前条目':i===3?'选择稿件':'',()=>create(type,item)]));
    } catch(error){report(error);}
  };

  async function openRecord(kind,row) {
    if (kind==='tasks') return Tasks.openFromPage(row.id);
    if (kind==='achievements') {
      if (await App.navigate('achievements')) {
        if (Achievements.current.some(r=>r.id===row.id)) HonorWall.feed(row.id);
        else App.toast('关联成果已变更，请刷新后重试。','info');
      }
      return;
    }
    if (kind==='experiments') {
      if (await App.navigate('lab')) await LabNotebook.open(row.id);
    } else if (kind==='submissions') {
      await Submissions.openRecord(row.id);
    } else if (kind==='revisions') {
      const route=App.routeId;
      await App.loadScript('js/revisions.js');
      if (route===App.routeId) await Revisions.openRound(row.id,roundStats(row).next?.id);
    }
  }
  function summaries(kind,row) {
    if (kind==='tasks') return [row.status==='done'?'已完成':'待完成',row.dueDate?row.dueDate+' 截止':''];
    if (kind==='experiments') return [({planned:'计划中',running:'进行中',done:'已完成'})[row.status]||'实验',row.date];
    if (kind==='submissions') return [row.journal,row.manuscriptId];
    if (kind==='achievements') return [row.venue,row.date];
    const stats=roundStats(row);
    return ['第 '+(row.round||1)+' 轮',stats.total?stats.done+' / '+stats.total+' 已核对':'待录入意见',row.deadline?row.deadline+' 截止':''];
  }
  const rowLabel=(kind,row)=>summaries(kind,row).filter(Boolean).join(' · ');
  const kinds={tasks:'待办',experiments:'实验',submissions:'投稿',revisions:'返修',achievements:'成果'};
  function recordRow(kind,row,i,compact=false) {
    const title=row.title||'未命名'+kinds[kind];
    const info=rowLabel(kind,row);
    return `<button type="button" data-flow-row="${i}" title="${esc(title+'  '+info)}" class="flow-record ${compact?'flow-compact':''}">
      ${compact?'<em data-kind="'+kind+'">'+kinds[kind]+'</em>':''}<span><b>${esc(title)}</b><small>${esc(info)}</small></span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>`;
  }
  const sections=new Map();
  async function projectRecords(box,item) {
    const names=Object.keys(kinds);
    box.innerHTML='<div class="flow-empty" role="status">正在读取关联记录…</div>';
    const reads=await Promise.allSettled(names.map(k=>window.api.store.list(k)));
    if (!box.isConnected||ResearchPM.activeKey!==item.key) return;
    const records=reads.map(result=>(result.value||[]).filter(x=>!x.deletedAt));
    const submissions=records[2].filter(s=>App.submissionProject(s)===item.key).sort(newest);
    const ids=new Set(submissions.map(s=>s.id));
    const byKind={
      tasks:records[0].filter(t=>t.projectId===item.taskId).sort((a,b)=>Number(a.status==='done')-Number(b.status==='done')||earliest(a,b)),
      experiments:records[1].filter(x=>x.projectKey===item.key).sort(newest),
      submissions,
      revisions:records[3].filter(r=>ids.has(r.submissionId)).sort((a,b)=>newest(a,b)||(b.round||0)-(a.round||0)),
      achievements:records[4].filter(r=>{
        const key=HonorLinks.sourceOf(r);
        return key?key===item.key:ids.has(r.submissionId);
      }).sort(newest)
    };
    let selected=sections.get(item.key)||names.find(k=>byKind[k].length)||'tasks';
    let limit=4,pendingOnly=false;
    const visibleRows=()=>selected==='tasks'&&pendingOnly?byKind.tasks.filter(t=>t.status!=='done'):byKind[selected];
    function draw() {
      const rows=visibleRows();
      const unavailable=k=>reads[names.indexOf(k)].status==='rejected'||(k==='revisions'&&reads[2].status==='rejected');
      const hasFinished=byKind.tasks.some(row=>row.status==='done');
      const action={
        tasks:hasFinished?(pendingOnly?'显示全部':'只看未完成'):'',
        experiments:rows.length?'打开记录本 →':'',
        submissions:'＋ 新增论文',
        revisions:submissions.length===1?'打开投稿返修 →':submissions.length?'选择投稿':'＋ 新建投稿',
        achievements:'＋ 记录论文'
      };
      const empty={tasks:'还没有关联待办。',experiments:'可新建实验，或在实验记录本里编辑已有记录的科研条目。',submissions:'可新建投稿，也可以在投稿追踪里关联已有稿件。',revisions:'在关联的投稿中开始返修，随后可以从这里回到对应轮次。',achievements:'可直接记录论文，或在荣誉墙的论文详情中关联此条目。'};
      box.innerHTML=`<div class="flow-record-head">
        <div class="flow-tabs" role="group" aria-label="按类型查看关联记录">${names.map(k=>
          `<button type="button" data-flow-kind="${k}" aria-pressed="${selected===k}">${kinds[k]} <b>${unavailable(k)?'–':byKind[k].length}</b></button>`).join('')}</div>
        ${action[selected]?`<button type="button" id="${selected==='submissions'?'pmNewPaper':'flowRelatedAdd'}" data-flow-add>${action[selected]}</button>`:''}
      </div>
      ${unavailable(selected)?'<div class="flow-empty">关联记录暂时无法读取，请重新打开此条目。</div>':
      rows.length?`<div class="flow-rows">${rows.slice(0,limit).map((row,i)=>recordRow(selected,row,i)).join('')}</div>`:
        `<div class="flow-empty">${selected==='tasks'&&pendingOnly?'本条目下的待办均已完成。':empty[selected]}</div>`}
      <div class="flow-end">${rows.length>limit?'<button type="button" data-flow-more>显示更多</button>':''}</div>`;
    }
    box.onclick=async e=>{
      const b=e.target.closest('button');
      if (!b||!box.isConnected||item.key!==ResearchPM.activeKey) return;
      try {
        const d=b.dataset;
        if (d.flowKind) {
          selected=d.flowKind;sections.set(item.key,selected);limit=4;draw();
          box.querySelector('[aria-pressed=true]').focus({preventScroll:true});
        } else if (d.flowMore!==undefined) {limit+=12;draw();}
        else if (d.flowRow!==undefined) await openRecord(selected,visibleRows()[+d.flowRow]);
        else if (d.flowAdd!==undefined) {
          if (selected==='tasks') {pendingOnly=!pendingOnly;limit=4;draw();}
          else if (selected==='achievements') await HonorLinks.fromProject(item.key);
          else if (selected==='experiments') {
            if (await App.navigate('lab')) await LabNotebook.openProject(item.key);
          } else if (selected==='revisions'&&submissions.length===1) {
            const route=App.routeId;
            await App.loadScript('js/revisions.js');
            if (route===App.routeId) await Revisions.open(submissions[0].id);
          } else if (selected==='revisions'&&submissions.length) {
            selected='submissions';sections.set(item.key,selected);limit=4;draw();
          } else await create(selected==='experiments'?'lab':selected==='revisions'?'submissions':selected,item);
        }
      } catch(error) {report(error);}
    };
    draw();
  }
  async function followUps(run) {
    const box=el('todayFollow');
    const results=await Promise.allSettled(['revisions','experiments'].map(k=>window.api.store.list(k)));
    if (run!==TodayResearch.run||App.state.activePage!=='today') return;
    const [reviews,labs]=results.map(r=>r.value||[]);
    const pending=reviews.filter(r=>!r.deletedAt&&roundStats(r).next).sort(earliest);
    const running=labs.filter(x=>!x.deletedAt&&x.status==='running').sort(newest);
    const entries=[];
    for (let i=0;i<Math.max(pending.length,running.length);i++) {
      if (pending[i]) entries.push(['revisions',pending[i]]);
      if (running[i]) entries.push(['experiments',running[i]]);
    }
    let expanded=false;
    function draw() {
      box.hidden=!entries.length;
      box.innerHTML=!entries.length?'':`<header class="wb-heading"><h2>继续处理</h2>${entries.length>3?`<button type="button" data-flow-all>${expanded?'收起':'全部 '+entries.length+' 项'}</button>`:''}</header>
        ${entries.slice(0,expanded?entries.length:3).map(([kind,row],i)=>recordRow(kind,row,i,true)).join('')}`;
    }
    box.onclick=e=>{
      const d=e.target.closest('button')?.dataset;
      if (d?.flowAll!==undefined) {expanded=!expanded;draw();}
      if (d?.flowRow!==undefined) openRecord(...entries[+d.flowRow]).catch(report);
    };
    draw();
  }
  window.WorkbenchFlow={commit,groupNav,category,projectRecords,followUps,contextKey};
})();
