/* Local desktop planner. Nothing writes to the submission or achievement ledgers. */
(() => {
'use strict';
const root=document.getElementById('page-graduation');
if(!root)return;
const store=window.api.store;
const esc=v=>String(v??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const now=()=>{let d=new Date();return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
function plus(s,n){
 if(!s)return '';
 const [y,m,d]=s.split('-').map(Number);
 const t=new Date(Date.UTC(y,m-1+n,1));
 t.setUTCDate(Math.min(d,new Date(Date.UTC(y,m+n,0)).getUTCDate()));
 return t.toISOString().slice(0,10);
}
const days=s=>Math.round((Date.parse(s)-Date.parse(now()))/86400000);
const fmt=s=>s?esc(s).replace(/-/g,'.'):'未设日期';
function latestStart(s,n){const back=plus(s,-n);if(!back)return '';const end=new Date(Date.parse(back));end.setUTCMonth(end.getUTCMonth()+1,0);const m=end.toISOString().slice(0,10);return plus(m,n)<=s?m:back}
const due=s=>!s?'':days(s)<0?'超期 '+(-days(s))+' 天':days(s)===0?'今天到期':'还剩 '+days(s)+' 天';
const tabs={home:'本周重点',rules:'培养与时间',paper:'小论文',chapter:'大论文章节',lab:'实验与模拟',career:'求职'};
const types={rules:'培养节点',paper:'研究论文',chapter:'论文章节',lab:'实验或模拟',career:'求职事项'};
const stages={drafting:'写作中',ready:'待投稿',submitted:'已投稿',under_review:'外审中',major_revision:'大修',minor_revision:'小修',accepted:'已录用',rejected:'已拒稿'};
const hints={
 rules:'添加培养节点和复核日期，按所在单位公布的要求填写依据。',
 paper:'可关联投稿或已有个人成果。只有填写认定依据并确认可计的条目才会计入合计。',
 chapter:'逐章记录写作进度、下一步和交付日期。',
 lab:'按研究任务记录实验、分析或模拟的进度及相关材料。',
 career:'记录职位、投递与面试进展，并设置下一次跟进日期。'
};
let tab='home',db=[],papers=[],ach=[],tasks=[],items=[],cfg={},busy=false,seq=0;
const uid=()=>crypto.randomUUID();
const btn=(label,act,id='',cls='')=>`<button type="button" class="${cls}" data-gact="${act}" data-gid="${esc(id)}">${esc(label)}</button>`;
const jump=(label,id)=>btn(label,'jump',id);
const byType=t=>items.filter(i=>i.type===t&&i.state!=='搁置');
const findPaper=i=>papers.find(p=>p.id===i.link);
const priority=i=>!['完成','搁置','已结束','已入职'].includes(i.state);
const closed=i=>i.state==='完成'||i.state==='已入职';
function derive(){
 cfg={key:'config',months:'',planned:'',passed:'',deadline:'',grad:'',low:'',high:'',school:'',policy:'',week:'',
   ...db.find(x=>x.key==='config')};
 // Load both edited legacy rows and user-created entries without generating sample data.
 items=db.filter(x=>x.key&&Object.hasOwn(types,x.type)&&x.key!=='config'&&x.key!=='simulation-inputs')
   .map(x=>({state:'待办',next:'',note:'',date:'',credit:'待核',...x}));
}
function creditCount(){
 const seen=new Set();
 return byType('paper').reduce((n,x)=>{
  const id=x.link||x.achId||x.key;
  if(seen.has(id)||x.credit!=='已确认可计'||!x.proof?.trim()||(x.link&&findPaper(x)?.stage!=='accepted'))return n;
  seen.add(id);return n+1/Number(x.share||1);
 },0);
}
const amount=n=>String(Math.round(n*100)/100);
function goals(){
 const n=creditCount();
 const parts=['已核可计 '+amount(n)+' 篇当量'];
 if(cfg.low!==''&&cfg.low!=null)parts.push('个人目标下限 '+Number(cfg.low)+' 篇，还差 '+amount(Math.max(0,cfg.low-n))+' 篇');
 if(cfg.high!==''&&cfg.high!=null)parts.push('个人目标上限 '+Number(cfg.high)+' 篇，还差 '+amount(Math.max(0,cfg.high-n))+' 篇');
 return '<div class="dg-goal"><b>论文进度</b>　'+parts.join('。')+'。</div>';
}
function calendar(){
 const start=cfg.passed||cfg.planned, target=cfg.deadline;
 const months=cfg.months===''||cfg.months==null?null:Number(cfg.months);
 const earliest=Number.isInteger(months)&&months>=0?plus(start,months):'';
 const warn=earliest&&target&&earliest>target;
 const flag=cfg.grad&&((earliest&&earliest>=cfg.grad)||(target&&target>cfg.grad));
 const t=cfg.grad;
 return `${goals()}<div class="dg-dates"><div><small>${cfg.passed?'实际开题通过':'计划开题通过（试算）'}</small><b>${fmt(start)}</b></div><div><small>仅按间隔推算可申请日</small><b>${fmt(earliest)}</b></div><div><small>本批答辩申请截止</small><b>${fmt(target)}</b></div><div><small>目标拿证日（试算）</small><b>${fmt(t)}</b></div></div>
 <div class="dg-advice ${(warn||flag)?'dg-warn':''}">${flag?'申请节点与拿证计划冲突，请核对日期。':warn?'按填写的间隔推算，申请日已超过本批截止日期。':(earliest&&target)?'推算结果在本批申请期限内，具体资格请按所在单位的要求核实。':'请在日期与认定规则中填写开题日期、所需间隔和申请截止日。'} ${target&&Number.isInteger(months)&&months>=0?'按截止日倒推，最晚应于 '+fmt(latestStart(target,months))+' 通过开题。':''}</div>
 ${tab==='rules'?`<div class="dg-note">培养年限与来源　${esc(cfg.school||'尚未填写')}<br>成果要求与依据　${esc(cfg.policy||'尚未填写')}</div>`:''}`;
}
function line(x){
 const p=findPaper(x), date=x.date;
 return `<article class="dg-row"><div class="dg-status ${closed(x)?'dg-pass':''}">${esc(x.state)}</div><div><strong>${esc(x.title)}</strong>
 ${x.type==='paper'?`<div class="dg-meta">${p?esc(p.journal)+' · '+esc(stages[p.stage]||p.stage):x.link?'原投稿记录未找到':x.achId?'个人成果记录':'未关联投稿'}　/　认定：${esc(x.credit||'待核')+(x.credit==='已确认可计'?'（1/'+Number(x.share||1)+'）':'')}</div>`:''}
 <p>${esc(x.next)}</p>${x.note?`<details><summary>依据与记录</summary><p>${esc(x.note)}</p></details>`:''}</div>
 <div class="dg-date ${priority(x)&&date&&days(date)<1?'dg-red':''}">${fmt(date)}<small>${priority(x)?due(date):''}</small></div>
 <div class="dg-ops">${btn('编辑','edit',x.key)}${priority(x)&&date?btn('加入待办','task',x.key):''}</div></article>`;
}
function section(label,body,action=''){return `<section class="dg-panel"><div class="dg-heading"><h3>${esc(label)}</h3>${action}</div>${body}</section>`}
function overview(){
 const pending=items.filter(i=>priority(i)&&i.date).sort((a,b)=>a.date.localeCompare(b.date));
 const todo=tasks.filter(t=>t.status!=='done'&&t.dueDate).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).slice(0,6);
 const rev=papers.filter(p=>['minor_revision','major_revision'].includes(p.stage));
 const next=pending.filter(x=>days(x.date)<=7);
 const pack=next.length?next:pending.slice(0,3);
 return section('毕业时间试算',calendar(),btn('培养节点 →','tab','rules'))+
 `<div class="dg-split"><div>${section(next.length?'未来 7 天及逾期事项':'接下来要做的事',pack.map(line).join('')||'<p>暂无已排期事项</p>',btn('新增事项','new','rules'))}
 ${section('论文与学位材料',`<div class="dg-measures">${[['投稿库中已录用',papers.filter(p=>p.stage==='accepted').length,'paper'],['已核可计当量',amount(creditCount()),'paper'],['章节已完成',byType('chapter').filter(closed).length+' / '+byType('chapter').length,'chapter'],['待办培养节点',byType('rules').filter(priority).length,'rules']].map(([label,num,id])=>btn(label+'　'+num,'tab',id)).join('')}</div><p>按已填认定凭证及共一人数折算。投稿、个人成果和培养要求分别核实。</p>`)}</div>
 <div>${section('日程与待办',todo.map(t=>`<div class="dg-mini"><span>${esc(t.title)}</span><small class="${days(t.dueDate)<=0?'dg-red':''}">${fmt(t.dueDate)}</small></div>`).join('')||'<p>暂无到期待办</p>',jump('全部 →','tasks'))}
 ${section('投稿追踪',rev.length?rev.map(p=>`<p>${esc(p.journal)} · ${esc(stages[p.stage])}　${fmt(p.deadline)}</p>`).join(''):'<p>投稿库暂无大修或小修记录。</p>',jump('查看 →','submissions'))}
 ${section('本周交付',`<p>${esc(cfg.week||'填写本周准备完成的事项或交付材料。')}</p>`,btn('填写','config'))}</div></div>`;
}
function papersPanel(){
 const linked=new Set(byType('paper').map(i=>i.link));
 return section('其他投稿',papers.filter(p=>!linked.has(p.id)).map(p=>`<div class="dg-mini"><span>${esc(p.title)}</span><small>${esc(stages[p.stage]||p.stage)}</small></div>`).join('')||'<p>暂无其他投稿</p>',jump('投稿追踪 →','submissions'))+
 section('个人成果中的期刊记录',ach.filter(a=>a.type==='journal').map(a=>`<div class="dg-mini"><span>${esc(a.title)}<small>${esc(a.venue)}　${esc(a.date)}　${esc(a.link)}</small></span><small>${esc(({first:'一作',cofirst:'共一',participant:'参与'})[a.role]||'位次待核')}</small>${btn('登记认定','record',a.id)}</div>`).join('')||'<p>暂无记录</p>',jump('个人成果 →','achievements'));
}
// Keep earlier storage keys so existing checklists remain editable.
const evidence=[
 ['basis','已记录原始数据及其来源'],
 ['thermal','已记录实验或运行条件'],
 ['rates','已定义分析指标与单位'],
 ['field','已整理测量范围及边界条件'],
 ['gradient','已记录数据的变化趋势'],
 ['energy','已检查输入输出的一致性'],
 ['process','已整理可复现的分析步骤']
];
function advice(d){
 const notes=[];
 if(!d.basis)notes.push('先整理原始数据，记录来源、版本和保存位置。');
 if(!d.thermal||!d.field)notes.push('补充运行条件与测量范围，注明适用边界。');
 if(!d.rates)notes.push('明确指标定义，统一数据单位。');
 if(!d.gradient)notes.push('检查变化趋势，记录异常值和缺失项。');
 if(!d.energy)notes.push('用一组已知结果复核输入和输出。');
 if(!d.process)notes.push('整理复现步骤，记录软件版本和使用的参数。');
 if(!notes.length)notes.push('清单已勾选完毕。请按记录复核结果，并保存分析文件。');
 return notes.map(n=>`<li>${esc(n)}</li>`).join('');
}
function modelPanel(){
 const current=db.find(x=>x.key==='simulation-inputs')||{};
 return section('实验与模拟准备',`<p>按已有材料勾选，保存后可在下次打开时继续核对。</p>
 <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:18px;margin:12px 0">
 <div>${evidence.map(([id,name])=>`<label style="display:flex;align-items:center;gap:8px;padding:6px 3px;cursor:pointer;font-size:13px"><input type="checkbox" data-sim="${id}" style="margin:0;accent-color:#00695e;width:16px;height:16px" ${current[id]?'checked':''}>${esc(name)}</label>`).join('')}</div>
 <div class="dg-advice"><strong>下一步建议</strong><ol style="padding-left:18px;line-height:1.85;margin:6px 0" id="simAdvice">${advice(current)}</ol></div></div>`,btn('保存条件','saveSim','','dg-primary'));
}
function readEvidence(){return Object.fromEntries([...root.querySelectorAll('input[data-sim]')].map(c=>[c.dataset.sim,c.checked]))}
root.addEventListener('change',e=>{
 if(e.target.matches('input[data-sim]')){
  root.querySelector('#simAdvice').innerHTML=advice(readEvidence());
  root.querySelector('[data-gact="saveSim"]').textContent='保存条件 *';
 }
});
async function saveSim(){
 const row=db.find(x=>x.key==='simulation-inputs');
 const patch={key:'simulation-inputs',...readEvidence()};
 busy=true;
 try{
  root.querySelectorAll('input[data-sim]').forEach(c=>c.disabled=true);
  const saved=row?await store.update('graduation',row.id,patch):await store.create('graduation',patch);
  if(!saved)throw Error('保存未完成，请刷新后重试。');
  if(row)Object.assign(row,saved);else db.push(saved);
  const button=root.querySelector('[data-gact="saveSim"]');
  if(button)button.textContent='保存条件';
  App.toast('模拟条件已保存');
 }finally{busy=false;root.querySelectorAll('input[data-sim]').forEach(c=>c.disabled=false)}
}

function paint(){
 const group=items.filter(x=>x.type===tab),active=group.filter(x=>x.state!=='搁置');if(tab==='career')active.sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'));
 root.innerHTML=`<div class="dg-shell"><header class="dg-header"><div><small>个人规划　 /　 ${fmt(now())}</small><h2>毕业与求职</h2></div><div>${jump('项目管理','pm')}${jump('投稿追踪','submissions')}${btn('日期与认定规则','config')}${btn('刷新','reload')}</div></header>
 <div class="dg-tabs">${Object.entries(tabs).map(([k,v])=>btn(v,'tab',k,k===tab?'dg-on':'')).join('')}</div>
 ${tab==='home'?overview():(tab==='lab'?modelPanel():'')+(tab==='rules'?section('时间试算与依据',calendar()):'')+section(tabs[tab]+'　'+active.length,`<p class="dg-hint">${hints[tab]}${tab==='paper'?'　已核可计 '+amount(creditCount())+' 篇当量。':''}</p>`+active.map(line).join('')+(group.length>active.length?`<details><summary>已搁置（${group.length-active.length}）</summary>${group.filter(x=>x.state==='搁置').map(line).join('')}</details>`:''),btn('＋ 新增'+types[tab],'new',tab,'dg-primary'))+(tab==='paper'?papersPanel():'')}
 <footer>数据保存在工作台本地。日期根据你填写的规划计算，请按实际培养要求核实。加入待办会复制一份日程，两处状态分别维护。</footer><dialog class="dg-dialog"></dialog></div>`;
}
async function render(){
 const n=++seq;
 const result=await Promise.all(['graduation','submissions','achievements','tasks'].map(k=>store.list(k)));
 if(n!==seq)return;
 [db,papers,ach,tasks]=result;derive();paint();
}
function field(k,label,val='',type='text',required=false){
 let attr=`name="${k}" ${required?'required':''}`;
 const html=Array.isArray(type)?`<select ${attr}>${type.map(t=>{const [v,l]=Array.isArray(t)?t:[t,t];return `<option value="${esc(v)}" ${v===val?'selected':''}>${esc(l)}</option>`}).join('')}</select>`:type==='area'?`<textarea ${attr} rows="3" maxlength="6000">${esc(val)}</textarea>`:`<input ${attr} type="${type}" value="${esc(val)}" ${type==='number'?'min="0" max="120"':type==='date'?'':'maxlength="250"'}>`;
 return `<label>${esc(label)}${html}</label>`;
}
function editor(x){
 const dlg=root.querySelector('dialog'),config=x.key==='config';
 const f=(k,label,type,required)=>field(k,label,x[k],type,required);
 const forms=config?f('planned','预计开题通过日','date')+f('passed','实际开题通过日（优先）','date')+f('months','开题至申请答辩的最少月数','number')+f('deadline','本批申请答辩截止日（请核实）','date')+f('grad','目标拿证日（个人计划）','date')+f('low','个人估计下限（篇）','number')+f('high','个人估计上限（篇）','number')+f('school','学籍、最短年限、提前申请与来源','area')+f('policy','学院成果要求与依据','area')+f('week','本周交付与待导师决定的问题','area'):
 f('title','名称','text',true)+f('state','进度',['待办','进行中','待确认','受阻',...(x.type==='career'?['已投递','面试','已获意向','已入职','已结束']:[]),'完成','搁置'])+f('date','下次复核或交付日','date')+
 (x.type==='paper'?f('link','关联投稿（只读跟踪）',[['','不关联'],...papers.map(p=>[p.id,p.title])])+f('credit','学院认定',['待核','已确认可计','不可计'])+field('share','第一作者人数（独一或按整篇计填 1）',x.share||1,'number',true)+f('proof','认定依据（日期、口径与凭证位置）','area'):'')+
 f('next','下一步与交付标准','area')+f('note','依据、文件位置或跟进记录','area');
 dlg.innerHTML=`<form><h3>${config?'日期与认定规则':types[x.type]}</h3>${forms}<p role="alert"></p><div class="dg-end">${btn('取消','cancel')}<button class="dg-primary" type="submit">保存</button></div></form>`;
 dlg.showModal();
 dlg.querySelector('form').onsubmit=async e=>{
  e.preventDefault();if(busy)return;
  const patch=Object.fromEntries(new FormData(e.target));
  const error=dlg.querySelector('[role=alert]');
  if(!config&&!patch.title.trim()){error.textContent='请填写名称';return}
  if(patch.credit==='已确认可计'&&(!patch.proof.trim()||(patch.link&&findPaper(patch)?.stage!=='accepted'))){error.textContent='需填写学院认定依据，关联稿件须已经录用。';return}
  if(patch.link&&patch.state!=='搁置'&&items.some(i=>i.key!==x.key&&i.link===patch.link&&i.state!=='搁置')){error.textContent='此稿件已有对应条目，请在原条目中维护。';return}
  if(config&&patch.low!==''&&patch.high!==''&&+patch.low>+patch.high){error.textContent='目标下限不能高于上限。';return}
  if(patch.share!==undefined&&+patch.share<1){error.textContent='第一作者人数至少为 1。';return}
  if(config&&patch.passed>now()){error.textContent='实际通过日不能晚于今天，请填写预计日期。';return}
  busy=true;
  try{
   const row={...x,...patch};
   if(x.id){if(!await store.update('graduation',x.id,row))throw Error('原记录已变动，请刷新')}
   else await store.create('graduation',row);
   dlg.close();await render();App.toast('规划已保存');
  }catch(err){error.textContent=err.message;App.toast(err.message,'error')}finally{busy=false}
 };
}
async function addTask(i){
 if(!i||busy)return;
 busy=true;
 try{
  const list=await store.list('tasks');
  if(list.some(t=>(t.degreeKey===i.key&&t.status!=='done')||(t.title===i.title&&t.dueDate===i.date))){App.toast('已有相应待办，请在日程中查看');return}
  await store.create('tasks',{title:i.title,note:i.next||'',priority:'high',dueDate:i.date,startDate:now()<i.date?now():i.date,degreeKey:i.key,status:'todo',remindAt:null,projectId:null,completedAt:null,aiSplit:null});
  await render();App.toast('已加入日程与待办');
 }finally{busy=false}
}
root.addEventListener('click',async e=>{
 const b=e.target.closest('[data-gact]');if(!b||busy)return;
 const {gact:a,gid:k}=b.dataset;
 try{
  if(a==='tab'){tab=k;paint();document.querySelector('.main').scrollTop=0}
  if(a==='jump')App.navigate(k);
  if(a==='reload')await render();
  if(a==='cancel')root.querySelector('dialog').close();
  if(a==='saveSim')await saveSim();
  if(a==='config')editor(cfg);
  if(a==='new')editor({key:'custom-'+uid(),type:k,state:'待办'});
  if(a==='record'){
   const v=ach.find(r=>r.id===k);
   editor(items.find(i=>i.achId===k)||{key:'custom-'+uid(),achId:k,type:'paper',title:v.title,note:[v.venue,v.date,v.link].filter(Boolean).join('　'),state:'待确认',next:'核实成果适用时间、署名和学位论文相关性，填写学院认定依据。'});
  }
  if(a==='edit')editor(items.find(i=>i.key===k));
  if(a==='task')await addTask(items.find(i=>i.key===k));
 }catch(err){App.toast(err.message,'error')}
});
window.Graduation={render};
})();
