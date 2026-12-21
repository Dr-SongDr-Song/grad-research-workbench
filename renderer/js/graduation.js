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
const defs=[
 ['rules','学籍、年限与提前申请','向研究生科索取适用年级文件，核对转博起算、最短年限、提前批次及办理截止日。','2026-12-25'],
 ['rules','创新成果认定','逐篇核对时间、署名、单位、主题、录用或见刊要求。单列 Fuel 与两篇在写稿的结论。','2026-12-25'],
 ['rules','学分、资格考试与培养记录','从培养系统抄录学分缺口、资格考试和必修环节的真实日期。','2027-01-15'],
 ['rules','开题答辩准备','倒排资格考试，备齐文献与方案。2026 秋通知要求第三学期完成，核对本届安排。','2027-09-01'],
 ['rules','国际学术会议与记载单','至少 1 次。参会并有收录论文或摘要，或程序册列出口头报告。留存签字记载单与报告全文，评阅前办理。','2027-12-31'],
 ['rules','社会实践或申请免修','预答辩申请前完成。硕士期间满 4 周且考核通过可申请免修，以获批为准。','2027-06-30'],
 ['rules','学分与年度考核','总学分 ≥17，学位课程 ≥10、研究 6、社会实践 1。逐年保存成绩及考核记录。','2027-07-01'],
 ['rules','中期考核准备','准备研究进展、至少一组独立验证、创新点与补实验清单。暂按 2028 秋准备。','2028-09-01'],
 ['rules','提前毕业决策','先核对书面条件、整稿、已认定成果和就业批次。条件缺一，保留 2030 年毕业节奏。','2028-12-31'],
 ['rules','预答辩与查重送审','核对先后顺序、盲评材料和创新成果审核时点，按学院最新通知填写。',''],
 ['rules','申请答辩、答辩与形审','确认答辩申请间隔、评阅处理、修改意见和形审通过记录。',''],
 ['rules','毕业与学位分别办结','核对毕业资格、公示、分委会、归档、双证及入职可用时间。',''],
 ['paper','A　前驱体与载体效应','第 3 章。核对六种材料的可比条件、原始图表、补充材料与作者确认。','2026-12-25','52142488-c562-47e8-8b03-e4f2f5dae827'],
 ['paper','B　微量 Mn 与 Ni 界面','第 4 章。逐图对照 Fuel，分开温度和流量，核查动力学及 DFT 的证据边界。','2026-12-31','1debbeaa-1a64-4bd4-b094-3fccbb75d5e3'],
 ['paper','C　光热响应与反应器建模','第 5 章。先核对温度、流量、GC 与功率。用独立批次预测温升和产率，按验证结果决定模型复杂度。','2027-12-31'],
 ['paper','D　运行优化与能耗验证（备选）','第 6 章。在相同净产量下比较运行方案，区分光功率和实测用电。仅有独立新问题与验证时单独成稿。','2028-06-30'],
 ['paper','E　变光循环下的热响应与失活','仅在取得新循环数据及独立失活证据后成稿，否则作为第 6 章稳健性检验。','2028-09-30'],
 ['paper','F　光热 C1 综述','支持第 1 章。先核实提案要求与综述是否可计，再决定追加写作时间。','2027-01-31','b8fa6bc5-c399-4502-869f-5494a7973fc5'],
 ['paper','G　甲醇模型迁移（有条件）','按论文分组，热催化数据仅作基线。无独立测试与增量就暂停，不挤占主线。','2027-02-28'],
 ['paper','H　Cu 基甲醇实验（有条件）','通过回收、定量和跨日复测，再由导师判断是否切换或做共享边界验证。','2027-02-28'],
 ['paper','I　高熵合金 DFT（独立储备）','和学位论文关联弱，不预计入。仅在基本完成且不影响主线时收尾。','','951ac096-c86d-4020-9777-adcc4c1c76b7'],
 ['paper','J　Fuel 既有成果（待认定）','核对转博前成果归属和与 Mn 稿的差异。仅作前期基础，不当作新增论文。','2026-12-25'],
 ['chapter','01　绪论与问题','从材料差异引出实际温度、产率与能耗，整理综述、Fuel 和本论文的贡献边界。','2027-06-30'],
 ['chapter','02　实验与计算方法','装置、校准、流量基准、碳平衡、测温误差与模拟验证方案。','2027-04-30'],
 ['chapter','03　载体与前驱体','对应 A。建立代表样品和可复测基线，区分结构与热效应。','2027-03-31'],
 ['chapter','04　Mn 界面与反应行为','对应 B。分清吸附、表观动力学和反应路径证据。','2027-05-31'],
 ['chapter','05　光热响应与反应器模型','对应 C。分开验证温度响应与表观速率，留出流量和新批次。只有验证需要才升级空间模型。','2027-12-31'],
 ['chapter','06　运行优化与能耗边界','对应 C 或 D。先存预测再做复验。固定产量比较用电，或同输入比较产量。没有电表不宣称节电。','2028-06-30'],
 ['chapter','07　结论与适用范围','汇总可证实的创新点、误差、适用条件和负结果。','2028-09-30'],
 ['lab','安全与甲醇定量复核','先核实跳闸整改和复机许可。用空白、全流程回收、定量限与跨日重复区分检测和制备问题。','2027-01-31'],
 ['lab','甲醇方向决策','有安全平台、可靠回收及跨日可重复产率再与导师讨论切换，否则保留为先导。','2027-02-28'],
 ['lab','原始数据与配气基准','逐批核实配气、Ar 内标、GC、流量参考状态，整理同步的温度与功率序列，保留原始值。','2026-12-25'],
 ['lab','热响应与速率基线','以空白和升降温记录估算有效时间常数，用校核后的多工况数据验证表观速率。','2027-06-30'],
 ['lab','模型验证与停止条件','新批次验证对比简单基线。只有出现影响判断的空间差异且有独立测点时升级；系统边界明确后再扩展流程。','2027-09-30'],
 ['lab','运行策略独立复验','选光强或流量中的一个变量，先存预测再复测。保持产量和品质可比，报告单位净产物用电及误差。','2028-04-30'],
 ['career','2030 届校招准备','若按 2030 年毕业，提前核实秋招开放时间，更新双版本简历、作品集和证明。','2029-06-01'],
 ['career','岗位样本与简历初版','收集 10 条真实招聘信息，分别记录催化研发、反应器与热流体岗位的要求。','2027-03-31'],
 ['career','实验与模拟案例','各做一页可公开案例，写清个人贡献、数据来源、误差和设计决策，经导师确认可披露范围。','2028-03-31'],
 ['career','核对提前批校招资格并开始投递','按预计拿证月份确认应届资格和入职时点。按公司新增岗位，记录进度及下次跟进日。','2028-07-01']
].map(([type,title,next,date,link],i)=>({key:'v1-'+i,type,title,next,date,link:link||'',state:'待办',note:'',credit:'待核'}));
defs.find(i=>i.title.startsWith('J　')).achId='5eb0f553-efd1-4bec-bc1b-86555abfb97b';
defs.filter(i=>/^[EGHI]　/.test(i.title)).forEach(i=>i.state='搁置');
const hints={rules:'日期是个人准备节点。请在备注里记录本届通知、教务答复或系统截图位置。',paper:'A–J 为候选池，含搁置项。稿件进度从投稿追踪读取。只在有明确依据时标记学院认定，同一成果只登记一次。',chapter:'每章填入核心结论、原始数据位置、关键图号和还缺的证据。',lab:'记录装置条件、原始数据、验收标准和偏差。日期是建议复核日。',career:'每个岗位单独建一条，记录公司、岗位、投递阶段、拿证要求和下一次跟进。'};
let tab='home',db=[],papers=[],ach=[],tasks=[],items=[],cfg={},busy=false,seq=0;
const uid=()=>crypto.randomUUID();
const sources=[['开题与间隔','energy.hust.edu.cn/info/1163/7512.htm'],['中期','energy.hust.edu.cn/info/1163/7564.htm'],['学位批次','energy.hust.edu.cn/info/1164/7195.htm'],['毕业审核','gs.hust.edu.cn/info/1043/6832.htm'],['学位报送','gs.hust.edu.cn/info/1042/6831.htm']];
const btn=(label,act,id='',cls='')=>`<button type="button" class="${cls}" data-gact="${act}" data-gid="${esc(id)}">${esc(label)}</button>`;
const jump=(label,id)=>btn(label,'jump',id);
const byType=t=>items.filter(i=>i.type===t&&i.state!=='搁置');
const findPaper=i=>papers.find(p=>p.id===i.link);
const priority=i=>!['完成','搁置','已结束','已入职'].includes(i.state);
const closed=i=>i.state==='完成'||i.state==='已入职';
function derive(){
 cfg=db.find(x=>x.key==='config')||{key:'config',months:18,planned:'2027-10-01',grad:'2029-12-31',school:'080700 学博，硕博连读，预计 2030 年毕业。2029 年底为冲刺情景，具体日期待核。',policy:'学博常规申请需中科院 JCR 三区及以上论文 1 篇，并满足学院质量标准第 5 条所列条件之一。翻倍口径与 8–10 篇估计待学院确认。',low:8,high:10};
 items=defs.map(d=>({...d,...db.find(x=>x.key===d.key)})).concat(db.filter(x=>x.key?.startsWith('custom-')&&types[x.type]));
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
 return '<div class="dg-goal"><b>2030 年计划毕业　/　提前申请试算</b>　已登记可计 '+amount(n)+' 篇当量。按 '+Number(cfg.low)+' 至 '+Number(cfg.high)+' 篇估算，还差 '+amount(Math.max(0,cfg.low-n))+' 至 '+amount(Math.max(0,cfg.high-n))+' 篇。该目标为个人估计，学院条件及认定另核。</div>';
}
function calendar(){
 const start=cfg.passed||cfg.planned, earliest=plus(start,Number(cfg.months??18)), target=cfg.deadline;
 const warn=earliest&&target&&earliest>target;
 const flag=cfg.grad&&((earliest&&earliest>=cfg.grad)||(target&&target>cfg.grad));
 const t=cfg.grad;
 return `${goals()}<div class="dg-dates"><div><small>${cfg.passed?'实际开题通过':'计划开题通过（试算）'}</small><b>${fmt(start)}</b></div><div><small>仅按间隔推算可申请日</small><b>${fmt(earliest)}</b></div><div><small>本批答辩申请截止</small><b>${fmt(target)}</b></div><div><small>目标拿证日（试算）</small><b>${fmt(t)}</b></div></div>
 <div class="dg-advice ${(warn||flag)?'dg-warn':''}">${flag?'目标拿证与可申请日或批次截止冲突，请复核。':warn?'按当前间隔赶不上这一批，请核对能否提前开题或改选下一批。':(earliest&&target)?'按当前间隔可赶上申请日，仍需核实其他条件。':'填写开题日期和本批申请截止日，即可判断时间冲突。'} ${target?'按此截止日，开题建议不晚于 '+fmt(latestStart(target,Number(cfg.months??18)))+'。':''} 默认间隔 18 个月，取自学院 2026 秋通知。${btn('编辑日期与规则','config')}</div>
 ${tab==='rules'?`<div class="dg-note">目标日期倒排（建议）　求职准备 ${fmt(plus(t,-12))}　全文首稿 ${fmt(plus(t,-7))}　送审准备 ${fmt(plus(t,-5))}。各条目日期独立维护。<br>学籍与年限　${esc(cfg.school||'待核')}<br>成果标准　${esc(cfg.policy||'待核')}<br>往届原文　${sources.map(([s],i)=>btn(s,'source',i)).join(' ')}</div>`:''}`;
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
 ${section('本周交付',`<p>${esc(cfg.week||'每周选一份能交给导师的材料，写明要他决定的问题。')}</p>`,btn('填写','config'))}</div></div>`;
}
function papersPanel(){
 const linked=new Set(byType('paper').map(i=>i.link));
 return section('其他投稿',papers.filter(p=>!linked.has(p.id)).map(p=>`<div class="dg-mini"><span>${esc(p.title)}</span><small>${esc(stages[p.stage]||p.stage)}</small></div>`).join('')||'<p>暂无其他投稿</p>',jump('投稿追踪 →','submissions'))+
 section('个人成果中的期刊记录',ach.filter(a=>a.type==='journal').map(a=>`<div class="dg-mini"><span>${esc(a.title)}<small>${esc(a.venue)}　${esc(a.date)}　${esc(a.link)}</small></span><small>${esc(({first:'一作',cofirst:'共一',participant:'参与'})[a.role]||'位次待核')}</small>${btn('登记认定','record',a.id)}</div>`).join('')||'<p>暂无记录</p>',jump('个人成果 →','achievements'));
}
const evidence=[
 ['basis','核对配气、流量基准、GC 与碳平衡'],
 ['thermal','有同步的升降温、功率与空白记录'],
 ['rates','有多温度、多流量的独立重复工况'],
 ['field','有可靠的多位置温度和几何边界'],
 ['gradient','空间温差或流动问题影响设计选择'],
 ['energy','有实测用电、净产量和可比基准'],
 ['process','已有分离、循环和公用工程边界']
];
function advice(d){
 const notes=[];
 if(!d.basis) notes.push('先统一数据口径。对照配气记录、GC 原始谱与流量计标况，暂不拟合定量动力学。');
 if(d.thermal) notes.push('用升温、降温曲线拟合有效时间常数，再用独立光强或流量验证。没有可靠吸收功率时不拆分吸收率与散热系数。');
 else notes.push('先补一组有时间戳的升温、降温和空白记录，检查能否做动态热模型。');
 if(d.basis&&d.rates)notes.push('试做表观速率与物料衡算。先查传递限制、平衡接近程度及混合方式，再决定是否用一维反应器。');
 else if(d.basis)notes.push('先补跨日重复和多流量序列，单一流量曲线只用于初筛。');
 if(d.gradient&&d.field)notes.push('空间效应已影响决策，优先做简化空间模型。薄层导热与光吸收可用 COMSOL，流量分配或旁路可用 Fluent，保留独立测点验证。');
 else if(d.gradient)notes.push('怀疑有热点或旁路，先补多点测温与流路证据。暂不解释局部温度或本征动力学。');
 else notes.push('暂不要求三维建模。只有空间效应足以改变结论时再升级。');
 if(d.basis&&d.energy)notes.push(d.process?'可以评估系统能耗；需要比较分离、循环或热回收时再选 Aspen Plus 或 DWSIM。':'先按同等净产量比较实测用电。流程边界不齐时，止于装置级评价。');
 else notes.push('节能结论待核。灯额定功率、表面温度和转化率不能替代单位净产量实测用电。');
 return notes.map(n=>`<li>${esc(n)}</li>`).join('');
}
function modelPanel(){
 const current=db.find(x=>x.key==='simulation-inputs')||{};
 return section('按数据选模拟方法',`<p>只勾选已核实的条件。勾选后即时试算，点“保存条件”写入本地。未勾选表示待核。</p>
 <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:18px;margin:12px 0">
 <div>${evidence.map(([id,name])=>`<label style="display:flex;align-items:center;gap:8px;padding:6px 3px;cursor:pointer;font-size:13px"><input type="checkbox" data-sim="${id}" style="margin:0;accent-color:#00695e;width:16px;height:16px" ${current[id]?'checked':''}>${esc(name)}</label>`).join('')}</div>
 <div class="dg-advice"><strong>建议采用的分析</strong><ol style="padding-left:18px;line-height:1.85;margin:6px 0" id="simAdvice">${advice(current)}</ol></div></div>
 <details><summary>为什么先核对数据</summary><p>12 月 14 日版动力学工作表的入口列见 15 和 16，稿件名义配气为 18%。核对批次和标定含义。系数 0.267857 对应约 22.4 L/mol，补充材料写 298 K、100 kPa，先核实流量计参考状态。不要直接覆盖原表。</p></details>`,btn('保存条件','saveSim','','dg-primary'));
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
 root.innerHTML=`<div class="dg-shell"><header class="dg-header"><div><small>博士规划　 /　 ${fmt(now())}</small><h2>毕业与求职</h2></div><div>${jump('科研条目','pm')}${jump('投稿追踪','submissions')}${btn('刷新','reload')}</div></header>
 <div class="dg-tabs">${Object.entries(tabs).map(([k,v])=>btn(v,'tab',k,k===tab?'dg-on':'')).join('')}</div>
 ${tab==='home'?overview():(tab==='lab'?modelPanel():'')+(tab==='rules'?section('时间试算与依据',calendar()):'')+section(tabs[tab]+'　'+active.length,`<p class="dg-hint">${hints[tab]}${tab==='paper'?'　已核可计 '+amount(creditCount())+' 篇当量。':''}</p>`+active.map(line).join('')+(group.length>active.length?`<details><summary>已搁置（${group.length-active.length}）</summary>${group.filter(x=>x.state==='搁置').map(line).join('')}</details>`:''),btn('＋ 新增'+types[tab],'new',tab,'dg-primary'))+(tab==='paper'?papersPanel():'')}
 <footer>数据保存在工作台本地。全部预设日期均为规划假设，编辑后保存。加入待办会复制一份日程，两处状态分别维护。</footer><dialog class="dg-dialog"></dialog></div>`;
}
async function render(){
 const n=++seq;
 const result=await Promise.all(['graduation','submissions','achievements','tasks'].map(k=>store.list(k)));
 if(n!==seq)return;
 [db,papers,ach,tasks]=result;derive();paint();
}
function field(k,label,val='',type='text',required=false){
 let attr=`name="${k}" ${required?'required':''}`;
 const html=Array.isArray(type)?`<select ${attr}>${type.map(t=>{const [v,l]=Array.isArray(t)?t:[t,t];return `<option value="${esc(v)}" ${v===val?'selected':''}>${esc(l)}</option>`}).join('')}</select>`:type==='area'?`<textarea ${attr} rows="3" maxlength="6000">${esc(val)}</textarea>`:`<input ${attr} type="${type}" value="${esc(val)}" ${type==='number'?'min="0" max="120"':type==='date'?'min="2000-01-01" max="2100-12-31"':'maxlength="250"'}>`;
 return `<label>${esc(label)}${html}</label>`;
}
function editor(x){
 const dlg=root.querySelector('dialog'),config=x.key==='config';
 const f=(k,label,type,required)=>field(k,label,x[k],type,required);
 const forms=config?f('planned','预计开题通过日','date')+f('passed','实际开题通过日（优先）','date')+f('months','开题至申请答辩的最少月数','number',true)+f('deadline','本批申请答辩截止日（请核实）','date')+f('grad','目标拿证日（个人计划）','date')+f('low','个人估计下限（篇）','number',true)+f('high','个人估计上限（篇）','number',true)+f('school','学籍、最短年限、提前申请与来源','area')+f('policy','学院成果要求与依据','area')+f('week','本周交付与待导师决定的问题','area'):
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
  if(config&&(+patch.low>+patch.high||+patch.low<1)){error.textContent='请核对目标篇数的上下限。';return}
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
  if(a==='source')await window.api.shell.openExternal('https://'+sources[Number(k)][1]);
 }catch(err){App.toast(err.message,'error')}
});
window.Graduation={render};
})();
