'use strict';

// Read the same local records as 投稿追踪. Only explicit IDs in the achievement
// editor create links. A paper in the pipeline never increments an award count.
window.HonorLinks=(()=>{
  const el=id=>document.getElementById(id);
  const esc=App.esc, icon=HonorMap.icon;
  const labels={
    drafting:'写作中',ready:'待投稿',submitted:'已投稿',under_review:'外审中',
    major_revision:'大修',minor_revision:'小修',accepted:'已录用',rejected:'已拒稿'
  };
  const stage=s=>labels[s.stage]||'待确认';
  const group=s=>({
    major_revision:'revision',minor_revision:'revision',submitted:'review',under_review:'review',
    accepted:'accepted',rejected:'rejected'
  }[s.stage]||'draft');
  const filters={all:'全部',revision:'返修',review:'在投',draft:'筹备',accepted:'已录用',rejected:'已拒稿'};
  const priority=Object.keys(filters);
  let papers=[],projects=new Map(),rounds=new Map(),filter='all',missing=[],ticket=0;
  const submission=id=>papers.find(s=>s.id===id);
  const sourceOf=r=>r.projectKey||(r.projectId?'project:'+r.projectId:'');
  const linked=s=>Achievements.current.find(r=>r.submissionId===s.id);
  const paperType=t=>HonorMap.categoryFor(t)==='paper';

  async function reload(){
    const stamp=++ticket;
    // Achievements.render has just fetched the legacy project list.
    const domains=['submissions','revisions','pmProjects'];
    const data=await Promise.allSettled(domains.map(async name=>window.api.store.list(name)));
    if(stamp!==ticket)return;
    missing=domains.filter((_,i)=>!Array.isArray(data[i].value));
    const [items,changes,pm]=data.map(d=>Array.isArray(d.value)?d.value.filter(r=>r?.id&&!r.deletedAt):[]);
    const byDate=s=>String(s.updatedAt||s.createdAt||'');
    papers=items.sort((a,b)=>priority.indexOf(group(a))-priority.indexOf(group(b))||
      (group(a)==='revision'?String(a.deadline||'9999').localeCompare(b.deadline||'9999'):0)||
      byDate(b).localeCompare(byDate(a)));
    projects=new Map();
    for(const [prefix,rows] of [['project:',App.state.projects],['pm:',pm]]){
      for(const r of rows)projects.set(prefix+r.id,(r.name||'未命名条目')+(r.archivedAt?'（归档）':''));
    }
    rounds=new Map();
    for(const r of changes){
      if(!r.submissionId||!Array.isArray(r.entries))continue;
      const old=rounds.get(r.submissionId);
      if(!old||Number(r.round)>Number(old.round))rounds.set(r.submissionId,r);
    }
  }

  // Use the numbering in wb-submissions.js planJ: rejected journals, current
  // journal, then ordered alternatives. Rejected entries keep their original slots.
  function sequence(s){
    const key=HonorMap.journalKey;
    const history=Array.isArray(s.history)?s.history:[];
    const failed=new Set(history.filter(r=>r?.stage==='rejected'&&r.journal).map(r=>r.journal));
    const plan=[...failed].filter(n=>key(n)!==key(s.journal)).map(journal=>({journal,status:'已拒稿',past:true}));
    if(s.journal)plan.push({journal:s.journal,status:stage(s),current:true,past:s.stage==='rejected'});
    const targets=Array.isArray(s.targets)?s.targets:[];
    for(const [i,journal] of targets.entries()){
      if(!journal)continue;
      const status=s.stage==='accepted'?'未投':i?'备选':s.journal?'下一投':'首投';
      plan.push({journal,status});
    }
    return plan.map((row,i)=>({...row,order:i+1}));
  }
  function candidates(){
    return papers.filter(s=>s.stage!=='accepted').flatMap(s=>sequence(s).filter(t=>!t.past).map(t=>({
      id:s.id,title:s.title,journal:t.journal,order:t.order,current:!!t.current,status:t.status
    })));
  }

  const button=(action,id,body,hint='',style='')=>
    `<button type="button" class="hl-link ${style}" data-hl="${action}" data-key="${esc(id)}" title="${esc(hint)}">${body}</button>`;
  const line=text=>`<span class="hl-truncate">${esc(text)}</span>`;
  function projectLink(key,s){
    const name=projects.get(key);
    if(name)return button('project',key,icon('project')+line(name),'科研条目 · '+name,'hl-project');
    const text=key?'原条目不可用':'关联科研条目';
    return s?button('bind',s.id,icon('project')+line(text),'在投稿追踪中选择科研条目','hl-project'):esc(text);
  }
  function externalReview(s){
    const rs=s.elsevierData?.ReviewSummary;
    if(!rs||group(s)!=='review')return '';
    return button('review',s.id,icon('time')+`审稿 ${esc(rs.ReviewsCompleted??0)}/${esc(rs.ReviewInvitationsAccepted??0)}`,
      '已完成 / 已接受邀请 · 共邀请 '+(rs.ReviewInvitationsSent??0)+' 人');
  }
  function reviewLink(s){
    const round=rounds.get(s.id);
    if(round){
      const p=App.revisionProgress(round);
      return button('round',s.id,icon('edit')+`第 ${Number(round.round)||1} 轮 · ${p.total?`回复 ${p.done}/${p.total}`:'待添加意见'}`,
        p.next?'打开下一条待处理意见':'打开本轮返修');
    }
    const comments=Array.isArray(s.comments)?s.comments.filter(c=>c&&!c.deletedAt):[];
    if(group(s)==='revision'&&!missing.includes('revisions')){
      return button('round',s.id,icon('edit')+(comments.length?'导入审稿意见':'新建返修轮次'),'打开返修工作台');
    }
    if(group(s)==='review'&&s.elsevierData?.ReviewSummary)return externalReview(s);
    const text=comments.length?`意见 ${comments.filter(c=>c.done).length}/${comments.length}`:'审稿意见';
    return button('comments',s.id,icon('paper')+text,'查看审稿意见');
  }
  function planLink(s){
    const path=sequence(s);
    const next=path.find(t=>!t.current&&!t.past&&s.stage!=='accepted');
    const hint=path.map(t=>`${t.order}. ${t.journal}（${t.status}）`).join('\n');
    return button('plan',s.id,'投稿顺序'+(path.length?' · '+path.length+' 本':'')+
      (next?icon('arrow')+line(next.status+' · '+next.journal):icon('more')),hint||'添加目标期刊','hl-plan');
  }
  const badge=s=>`<span class="hl-label" data-hl-stage="${group(s)}">${stage(s)}</span>`;
  function summary(s){
    const name=s.title||'未命名稿件';
    const meta=badge(s)+line(s.journal||'期刊待定');
    const cover=HonorWall.paperCover({type:'journal',venue:s.journal});
    return button('paper',s.id,cover+`<span class="hl-caption"><b class="hl-truncate">${esc(name)}</b><span class="hl-meta">${meta}</span></span>`,
      name+' · '+(s.journal||'期刊待定'),'hl-summary');
  }
  function card(s){
    const row=linked(s);
    const deadline=group(s)==='revision'&&s.deadline;
    const action=row?button('view',row.id,'查看成果'+icon('more'),'已关联本篇成果'):
      s.stage==='accepted'?button('record',s.id,icon('plus')+'记录成果','核实发表日期和署名后再保存'):
      deadline?`<span class="hl-deadline">${esc(deadline)} 截止</span>`:rounds.has(s.id)?externalReview(s):'';
    return `<article class="hl-card" data-paper-id="${esc(s.id)}">
      ${summary(s)}
      ${projectLink(App.submissionProject(s),s)}
      ${planLink(s)}
      <div class="hl-bottom">${reviewLink(s)}${action}</div>
    </article>`;
  }
  function panel(){
    const choices=Object.entries(filters).map(([id,name])=>({id,name,n:id==='all'?papers.length:papers.filter(s=>group(s)===id).length}));
    if(!choices.some(c=>c.id===filter&&c.n))filter='all';
    const shown=filter==='all'?papers:papers.filter(s=>group(s)===filter);
    const tabs=choices.filter(c=>c.n).map(c=>`<button type="button" data-hl="filter" data-key="${c.id}" aria-pressed="${filter===c.id}">${c.name} ${c.n}</button>`).join('');
    return `<section class="hl-panel" aria-label="稿件进展">
      <div class="hl-head"><strong>${icon('paper')}稿件进展</strong>
        <div class="hl-filters" role="group" aria-label="按稿件状态筛选">${tabs}</div>
        ${button('list','', '投稿追踪'+icon('arrow'),'查看全部投稿')}
      </div>
      ${missing.length?'<p>部分关联记录暂时无法读取，请稍后刷新。</p>':''}
      ${shown.length?`<div class="hl-cards">${shown.map(card).join('')}</div>`:
        missing.includes('submissions')?'':`<p>暂无投稿。${button('new','',icon('plus')+'新增稿件','在投稿追踪里新增论文')}</p>`}
    </section>`;
  }
  function detail(r){
    if(!paperType(r.type))return '';
    const s=r.submissionId&&submission(r.submissionId);
    const key=sourceOf(r),from=s&&App.submissionProject(s);
    return `<section class="hl-detail" aria-label="关联记录">
      <div class="hl-bottom">
        ${key?projectLink(key):'<b>关联记录</b>'}
        ${button('edit',r.id,icon('edit')+(r.submissionId||key?'修改关联':'关联投稿和科研条目'),'编辑论文关联')}
      </div>
      ${!s?(r.submissionId?'<span>原投稿暂不可用，关联已保留</span>':''):`
        ${button('paper',s.id,badge(s)+line(s.manuscriptId||s.title||'查看投稿')+icon('more'),s.title)}
        ${key&&from===key?'':projectLink(from,s)}
        <div class="hl-bottom">${reviewLink(s)}${rounds.has(s.id)?externalReview(s):''}</div>
        ${planLink(s)}`}
    </section>`;
  }

  // Project keys use the same two namespaces as ResearchRecords. Empty selection
  // follows the current submission so a future rebind does not leave a stale copy.
  function editor(r,projectId){
    let box=el('hlEditor');
    if(!box){
      box=document.createElement('div');
      box.id='hlEditor';
      box.className='inspiration-fields';
      box.innerHTML=`<div><label class="field-label" for="hlSource">关联投稿</label><select id="hlSource" class="input"></select></div>
        <div><label class="field-label" for="hlProject">科研条目</label><select id="hlProject" class="input"></select></div>`;
      el('achGoalLink').before(box);
      el('achType').addEventListener('change',()=>{box.hidden=!paperType(el('achType').value)});
    }
    box.hidden=!paperType(el('achType').value);
    const source=el('hlSource'),project=el('hlProject');
    const id=r?.submissionId||'',key=sourceOf(r||{projectId});
    source.replaceChildren(new Option('不关联投稿',''));
    for(const s of papers){
      const owner=linked(s);
      const used=!!owner&&owner.id!==r?.id&&s.id!==id;
      const label=[used?'已关联':stage(s),s.title||'未命名稿件',s.journal,s.manuscriptId].filter(Boolean).join(' · ');
      const option=new Option(label,s.id);
      option.disabled=used;
      source.add(option);
    }
    if(id&&!submission(id))source.add(new Option('保留原投稿关联',id));
    source.value=id;
    project.replaceChildren(new Option('',''));
    for(const [value,name] of projects)project.add(new Option(name,value));
    if(key&&!projects.has(key))project.add(new Option('保留原条目关联',key));
    project.value=key;
    source.onchange=()=>{
      const s=submission(source.value);
      project.options[0].text=s?'随投稿 · '+(projects.get(App.submissionProject(s))||'未关联条目'):'不关联条目';
      source.title=source.selectedOptions[0]?.text||'';
    };
    source.onchange();
  }
  function fields(){
    if(!el('hlEditor')||el('hlEditor').hidden)return {};
    const row=Achievements.editingRecord;
    const key=el('hlProject').value,id=el('hlSource').value;
    const values={};
    if(id||row?.submissionId)values.submissionId=id||null;
    if(key!==sourceOf(row||{projectId:Achievements.projectId})){
      values.projectId=key.startsWith('project:')?key.slice(8):null;
      if(key.startsWith('pm:')||row?.projectKey)values.projectKey=key.startsWith('pm:')?key:null;
    }
    return values;
  }
  function record(s){
    if(s?.stage!=='accepted')return;
    const existing=linked(s);
    if(existing)return HonorWall.feed(existing.id);
    const same=Achievements.current.find(r=>r.type==='journal'&&r.title===s.title&&
      HonorMap.journalKey(r.venue)===HonorMap.journalKey(s.journal));
    if(same&&!confirm('已有同名同刊成果。仍要另建一条吗？取消后可编辑原成果并关联这篇投稿。'))return HonorWall.feed(same.id);
    Achievements.resetForm();
    el('achTitle').value=s.title||'';
    el('achVenue').value=s.journal||'';
    HonorWall.compose();
    el('hlSource').value=s.id;
    el('hlSource').dispatchEvent(new Event('change',{bubbles:true}));
    HonorWall.notice('已带入录用稿件，请核对发表日期、署名和层级后保存。','info');
    el('achDate').focus();
  }
  async function fromSubmission(id){
    if(!await App.navigate('achievements'))return;
    const s=submission(id);
    if(!s)return HonorWall.notice('投稿记录已变更，请刷新后重试。','error');
    const row=linked(s);
    if(row)return HonorWall.feed(row.id);
    if(s.stage==='accepted')return record(s);
    HonorWall.notice('尚未关联成果，可在成果详情中关联这篇投稿。','info');
  }
  async function fromProject(key){
    if(!await App.navigate('achievements'))return;
    if(!projects.has(key))return HonorWall.notice('原科研条目已变更，请刷新后重试。','error');
    Achievements.resetForm();
    HonorWall.compose();
    el('hlProject').value=key;
    el('achTitle').focus();
  }
  async function openSubmission(id,action){
    if(!await Submissions.openRecord(id))return false;
    const target={plan:'#jPlan',bind:'#sbFolderSel',comments:'#sbDetailTabs',review:'.sb-els-card'}[action];
    const node=target&&el('sbDetail').querySelector(target);
    if(node){
      if(action==='plan')node.open=true;
      node.scrollIntoView({block:'center'});
      (node.querySelector('summary,button')||node).focus({preventScroll:true});
    }
    return true;
  }
  async function run(b){
    const {hl,key}=b.dataset;
    const s=submission(key);
    switch(hl){
      case 'filter':{
        filter=key;
        b.closest('.hl-panel').outerHTML=panel();
        el('honorWall').querySelector('.hl-filters [aria-pressed=true]')?.focus({preventScroll:true});
        return;
      }
      case 'edit':return Achievements.startEdit(key);
      case 'view':return HonorWall.feed(key);
      case 'record':return record(s);
    }
    if(el('honorDialog').open)HonorWall.close();
    if(hl==='project')return App.openProject(key);
    if(hl==='list')return App.navigate('submissions');
    if(hl==='new'){
      if(await App.navigate('submissions'))Submissions.newForProject();
      return;
    }
    if(hl==='round'){
      const route=App.routeId;
      await App.loadScript('js/revisions.js');
      if(route!==App.routeId)return;
      const r=rounds.get(key);
      return r?Revisions.openRound(r.id,App.revisionProgress(r).next?.id):Revisions.open(key);
    }
    return openSubmission(key,hl);
  }
  document.addEventListener('click',async e=>{
    const b=e.target.closest?.('#honorWall [data-hl], #honorPortrait [data-hl]');
    if(!b||b.disabled)return;
    b.disabled=true;
    try{await run(b)}catch(error){HonorWall.notice(error.message,'error')}
    finally{b.disabled=false}
  });
  return {reload,panel,detail,editor,fields,candidates,openSubmission,fromSubmission,fromProject,sourceOf};
})();
