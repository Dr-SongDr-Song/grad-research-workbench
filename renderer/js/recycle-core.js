'use strict';
// The main process and the isolated browser preview use the same deletion plans.
// Domain names and nested fields are fixed here; the renderer never supplies a path.
(function(factory) {
  const core=factory();
  if (typeof module!=='undefined' && module.exports) module.exports=core;
  else window.RecycleCore=core;
})(function(){
  const names={
    figurePlots:'科研单图',figureLayouts:'组图方案',originStyles:'Origin 样式',revisions:'返修轮次',submissions:'投稿',experiments:'实验记录',tasks:'待办',projects:'项目',pmProjects:'科研条目',
    literature:'文献',litCollections:'文献分类',litRelations:'文献关联',achievements:'个人成果',honorGoals:'荣誉目标',reports:'日报与周报',
    treasures:'宝藏收藏',treasureFolders:'收藏分类',inspirations:'灵感',dailyPlans:'日程',dailyTemplates:'日模板',weeklyTemplates:'周模板',timeLogs:'时间记录',
    fitnessLogs:'运动记录',fitnessPlans:'运动计划',dailyFinances:'每日收支',monthlyFinances:'每月收支',
    graduation:'毕业与求职记录',githubSubs:'GitHub 订阅',assistantSessions:'AI 会话',assistantMessages:'对话消息',
    pmFiles:'条目文件索引',agentTasks:'后台任务记录'
  };
  const fields={
    revisions:{entries:'返修意见'},submissions:{comments:'投稿意见',history:'投稿时间线',targets:'期刊计划'},
    projects:{milestones:'里程碑',assets:'项目资料',shortcuts:'快捷入口'},pmProjects:{shortcuts:'快捷入口'},
    achievements:{files:'证明材料'},dailyPlans:{items:'日程安排'}
  };
  const managed=Object.keys(names).filter(d=>!['revisions','assistantMessages','litRelations','pmFiles','agentTasks'].includes(d));
  const assert=(cond,msg='数据已变化，请刷新后重试。')=>{if(!cond)throw new Error(msg);};
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const str=s=>String(s??'').trim().replace(/\s+/g,' ').slice(0,180);
  const keyJ=s=>String(s||'').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g,'');
  const stamp=r=>({updatedAt:r.updatedAt??null,createdAt:r.createdAt??null,revision:r.revision??null});
  const label=(d,r)=>str(r.title||r.name||r.keyword||r.fullName||r.label||r.subject||
    (d==='timeLogs' ? [r.date,r.minutes+' 分钟',r.note].filter(Boolean).join(' · '):'')||
    (d==='reports' ? [r.type==='weekly'?'周报':'日报',r.dateRange?.start||r.generatedAt?.slice(0,10)].filter(Boolean).join(' · '):'')||
    r.date||r.month||r.note||r.content||r.text||r.id||names[d]);
  const sublabel=(v)=>str(typeof v==='string'?v:v?.comment||v?.title||v?.name||v?.text||v?.journal||v?.stage||v?.rel);
  const dataHint=(d,r)=>[d==='revisions'?'第 '+r.round+' 轮':'',r.journal,r.manuscriptId,r.projectName,r.dueDate,r.date!==label(d,r)?r.date:''].filter(Boolean).map(str).join(' · ');
  function valid(d) {assert(Object.hasOwn(names,d),'这种数据不支持从这里移除。');}
  function fieldName(d,k) {
    assert(Object.hasOwn(fields,d)&&Object.hasOwn(fields[d],k),'无法识别的子项类型。');
    return fields[d][k];
  }
  function allowed(d,r) {
    if (!r?.id) return false;
    if (d==='graduation') return String(r.key||'').startsWith('custom-');
    if (d==='litCollections') return !r.readOnly&&!r.zoteroKey;
    if (d==='assistantSessions') return r.id!=='pet-chat';
    return true;
  }
  const check=(r,expected)=>{
    assert(r);
    if (expected) for(const k of Object.keys(expected)) assert(equal(r[k]??null,expected[k]??null));
  };
  function unique(d,list,row) {
    assert(row?.id&&!list.some(x=>x.id===row.id),'已有相同编号的记录。为避免覆盖，回收站中的内容已保留。');
    if(d==='revisions'){
      assert(!list.some(x=>x.paperId===row.paperId&&Number(x.round)===Number(row.round)),
        '该轮次号已在使用。请在返修工作台调整现有轮次号后再恢复。');
      assert(!row.submissionId||!list.some(x=>x.submissionId===row.submissionId&&x.paperId!==row.paperId),
        '原投稿已经关联另一篇返修稿件。请先核对该稿件，避免合并不同的返修记录。');
    }
    if(d==='graduation'||d==='monthlyFinances'||d==='dailyPlans'){
      const k=d==='graduation'?'key':d==='monthlyFinances'?'month':'date';
      assert(!row[k]||!list.some(x=>x[k]===row[k]),'相同日期或编号已有记录。请先核对现有内容。');
    }
    if(d==='literature'&&row.zoteroKey) assert(!list.some(x=>x.zoteroKey===row.zoteroKey),'该文献已经重新导入，请先核对。');
    if(d==='treasureFolders')assert(!list.some(x=>x.name.trim().toLowerCase()===row.name.trim().toLowerCase()),'已有同名分类，请先重命名再恢复。');
    if(d==='treasures' && row.galleryId) assert(!list.some(x=>x.galleryId===row.galleryId),'这张图已重新收藏。如需恢复之前的批注，请先移除新收藏。');
    if(d==='originStyles')assert(!list.some(x=>x.name===row.name),'已有同名 Origin 样式，请先核对名称。');
    if(d==='figureLayouts')assert(!list.some(x=>x.name===row.name),'当前已有同名的组图方案，请先另存或移除同名方案。');
    if(d==='fitnessLogs'&&row.planId) assert(!list.some(x=>x.planId===row.planId&&x.date===row.date),'当天已有同一计划的打卡。');
    if(d==='githubSubs'&&row.keyword) assert(!list.some(x=>x.type===row.type&&x.keyword===row.keyword),'已经存在相同的订阅。');
  }
  function insertField(d,k,parent,value,index,clock,uuid) {
    fieldName(d,k);
    const children=[...(parent[k]||[])];
    if(k==='targets') assert(![...children,parent.journal].some(x=>keyJ(x)===keyJ(value)),'该期刊已在当前投稿或期刊计划中。');
    else {
      const id=value?.id||value?.stored;
      assert(!children.some(c=>(id&&(c?.id||c?.stored)===id)||equal(c,value)),'该子项已存在，请先核对。');
      if(k==='entries'&&value.sourceId) assert(!children.some(c=>c.sourceId===value.sourceId),'这条意见已经补入本轮。');
    }
    children.splice(Math.min(index,children.length),0,value);
    return {...parent,[k]:children,updatedAt:clock,...(d==='revisions'?{revision:uuid()}:{})};
  }
  function create({read,commit,uuid}) {
    const bin=()=>read('recycleBin');
    const packet=(domain,kind,title,detail,extra)=>({
      id:uuid(),v:1,deletedAt:new Date().toISOString(),domain,kind,title:str(title),detail:str(detail),...extra
    });
    function prepare(spec) {
      const {domain:d,kind}=spec;
      valid(d);
      const source=read(d);
      const now=new Date().toISOString();
      if (kind==='item') {
        const {field:k,index,record:input}=spec;
        const type=fieldName(d,k);
        const parent=source.find(x=>x.id===input?.id);
        check(parent,stamp(input));
        assert(Array.isArray(parent[k])&&Number.isInteger(index)&&index>=0&&index<parent[k].length&&equal(input[k],parent[k]));
        const item=parent[k][index];
        const updated={...parent,[k]:parent[k].filter((_,i)=>i!==index),updatedAt:now,...(d==='revisions'?{revision:uuid()}:{})};
        const entry=packet(d,kind,sublabel(item)||type,[label(d,parent),dataHint(d,parent)].filter(Boolean).join(' · '),{
          field:k,parentId:parent.id,index,item,...(d==='dailyPlans'?{date:parent.date}:{})
        });
        return {entry,record:updated,changes:{[d]:source.map(x=>x===parent?updated:x)}};
      }
      if(kind==='messages') {
        const sid=spec.sessionId;
        assert(d==='assistantMessages'&&typeof sid==='string'&&sid);
        const list=source.filter(m=>m.sessionId===sid);
        if (!list.length) return null;
        const session=read('assistantSessions').find(s=>s.id===sid);
        const entry=packet(d,kind,session?.title||'对话历史',list.length+' 条消息',{sessionId:sid,messages:list});
        return {entry,changes:{[d]:source.filter(m=>m.sessionId!==sid)}};
      }
      assert(kind==='record'||kind==='paper','无效的移除操作。');
      let matched=[];
      if (kind==='paper') {
        const rows=spec.records;
        assert(d==='revisions'&&Array.isArray(rows)&&rows.length&&rows[0].paperId);
        matched=source.filter(r=>r.paperId===rows[0].paperId);
        assert(matched.length===rows.length&&matched.every(r=>rows.some(v=>v.id===r.id&&equal(stamp(r),stamp(v))&&equal(r.entries,v.entries))),
          '稿件的轮次或内容有变化，请重新打开本稿后再操作。');
      } else {
        const input=spec.records?.[0];
        const r=source.find(row=>row.id===(input?.id||spec.id));
        check(r,input?stamp(input):spec.expected);
        if (d==='revisions'&&input) assert(equal(input.entries,r.entries));
        matched=[r];
      }
      assert(matched.every(r=>allowed(d,r)),'系统预置或只读记录不能在这里删除。');
      const selected=new Set(matched);
      const rows=matched.map(value=>({value,index:source.indexOf(value)}));
      const changes={[d]:source.filter(row=>!selected.has(row))};
      const first=matched[0];
      let detail=dataHint(d,first);
      const extra={rows};
      if (kind==='paper'||d==='revisions') {
        const count=matched.reduce((n,r)=>n+(r.entries?.length||0),0);
        detail=(kind==='paper'?matched.length+' 轮':'第 '+first.round+' 轮')+' · '+count+' 条意见'+(first.manuscriptId?' · '+first.manuscriptId:'');
      }
      if(d==='assistantSessions') {
        const messages=read('assistantMessages');
        extra.messages=messages.filter(m=>m.sessionId===first.id);
        changes.assistantMessages=messages.filter(m=>m.sessionId!==first.id);
        detail=extra.messages.length+' 条消息';
      }
      return {entry:packet(d,kind,label(d,first),detail,extra),changes};
    }
    function move(spec) {
      const plan=prepare(spec);
      if(!plan) return {ok:true,empty:true};
      const {entry,changes,record}=plan;
      if(spec.domain==='experiments'&&spec.kind==='record'){
        const row=entry.rows[0].value;
        assert(!row.deletedAt);
        const deletedAt=entry.deletedAt;
        commit({experiments:read('experiments').map(r=>r===row?{...r,deletedAt,updatedAt:deletedAt}:r)},'remove','experiments',row.id);
        return {ok:true,trashId:JSON.stringify(['experiments',row.id,deletedAt])};
      }
      // Save the recoverable copy first. A crash cannot leave a deletion without a copy.
      commit({recycleBin:[entry,...bin()],...changes},'remove',spec.domain,entry.rows?.[0]?.value?.id);
      return {ok:true,trashId:entry.id,record};
    }
    function remove(domain,id,expected) {
      valid(domain);
      if(!read(domain).some(row=>row.id===id)) return false;
      return move({domain,id,expected,kind:'record'}).ok;
    }
    function softRows(){
      const result=[];
      for(const d of ['experiments','projects','pmProjects']){
        const field=d==='projects'?'processNotes':'notes';
        for(const row of read(d)){
          if(d==='experiments'){
            if(row.deletedAt) result.push({id:JSON.stringify([d,row.id,row.deletedAt]),domain:d,kind:'lab',title:label(d,row),detail:dataHint(d,row),deletedAt:row.deletedAt});
          }else for(const note of (Array.isArray(row[field])?row[field]:[])){
            if(note.deletedAt&&note.id) result.push({id:JSON.stringify([d,row.id,note.deletedAt,note.id]),domain:d,kind:'note',title:str(note.text),detail:label(d,row),deletedAt:note.deletedAt});
          }
        }
      }
      return result;
    }
    function card(entry) {
      const {id,domain,kind,title,detail,deletedAt}=entry;
      valid(domain);
      const type=kind==='paper'?'整篇返修':kind==='note'?'进度记录':kind==='item'?fieldName(domain,entry.field):names[domain];
      return {id,domain,kind,title,detail,deletedAt,type};
    }
    function list({domain,active}={}) {
      if(!active) return [...bin(),...softRows()].map(card).sort((a,b)=>String(b.deletedAt).localeCompare(String(a.deletedAt)));
      assert(managed.includes(domain),'请在原功能中管理此类记录。');
      return read(domain).filter(r=>!r.deletedAt&&allowed(domain,r)).map(r=>({
        domain,id:r.id,title:label(domain,r),type:names[domain],detail:dataHint(domain,r),
        deletedAt:r.updatedAt||r.createdAt||'',expected:stamp(r)
      })).sort((a,b)=>String(b.deletedAt).localeCompare(String(a.deletedAt)));
    }
    function restoreSoft(id,clock){
      const soft=softRows().find(r=>r.id===id);
      assert(soft,'该记录已恢复或发生变化，请刷新后重试。');
      const [d,parentId,,noteId]=JSON.parse(id);
      const field=d==='projects'?'processNotes':'notes';
      const rows=read(d).map(r=>{
        if(r.id!==parentId)return r;
        if(d==='experiments') return {...r,deletedAt:null,updatedAt:clock};
        return {...r,updatedAt:clock,[field]:r[field].map(note=>{
          if(note.id!==noteId) return note;
          const copy={...note};delete copy.deletedAt;return copy;
        })};
      });
      commit({[d]:rows},'restore',d,parentId);
      return {ok:true,domain:d,id:parentId};
    }
    function restore(id) {
      const items=bin(),entry=items.find(r=>r.id===id);
      const now=new Date().toISOString();
      if(!entry)return restoreSoft(id,now);
      const {domain:d,kind}=entry;
      valid(d);assert(entry.v===1,'回收记录版本不匹配。');
      const changes={};
      const next=read(d).slice();
      let parentId=entry.parentId;
      if(kind==='item') {
        let i=next.findIndex(row=>row.id===parentId);
        if(i<0&&d==='dailyPlans'&&entry.date)i=next.findIndex(row=>row.date===entry.date);
        assert(i>=0,'请先从回收站恢复所属的记录或返修轮次，再恢复此项。');
        const parent=next[i];parentId=parent.id;
        if(d==='revisions'&&entry.item?.sourceId&&parent.submissionId) {
          assert(!next.some(other=>other.submissionId===parent.submissionId&&other.entries?.some(v=>v.sourceId===entry.item.sourceId)),'这条意见已重新导入，未覆盖当前回复。');
        }
        next[i]=insertField(d,entry.field,parent,entry.item,entry.index,now,uuid);
        changes[d]=next;
      }else if(kind==='messages'){
        assert(d==='assistantMessages');
        assert(entry.sessionId==='pet-chat'||read('assistantSessions').some(s=>s.id===entry.sessionId),'请先恢复该会话。');
        changes[d]=next;
      }else{
        assert(['record','paper'].includes(kind)&&Array.isArray(entry.rows)&&entry.rows.length);
        for(const {value,index} of entry.rows) {
          assert(allowed(d,value));
          if(d==='dailyPlans'){
            const i=next.findIndex(r=>r.date===value.date);
            if(i>=0) {
              for(const item of value.items||[]) next[i]=insertField(d,'items',next[i],item,next[i].items?.length||0,now,uuid);
              parentId=next[i].id;
              continue;
            }
          }
          unique(d,next,value);
          const restored={...value,updatedAt:now};
          if(d==='revisions'){
            const src=new Set((value.entries||[]).map(e=>e.sourceId).filter(Boolean));
            if(value.submissionId&&src.size) assert(!read(d).some(r=>r.submissionId===value.submissionId&&r.entries?.some(e=>src.has(e.sourceId))),
              '有审稿意见已重新导入。请先处理重复意见，再恢复本轮。');
            restored.revision=uuid();
          }
          if(d==='dailyFinances'||d==='monthlyFinances')restored.revision=Math.max(Date.now(),Number(value.revision||0)+1);
          next.splice(Math.min(index,next.length),0,restored);parentId ||= value.id;
        }
        changes[d]=next;
      }
      if(entry.messages){
        assert(d==='assistantSessions'||d==='assistantMessages');
        const messages=read('assistantMessages').slice();
        const ids=new Set(messages.map(m=>m.id));
        for(const m of entry.messages){
          assert(m.id&&!ids.has(m.id)&&m.sessionId===(entry.sessionId||parentId),'消息已存在或会话不一致，未覆盖当前内容。');
          messages.push(m);ids.add(m.id);
        }
        changes.assistantMessages=messages;
      }
      // Restore the live copy before removing the bin entry.
      changes.recycleBin=items.filter(r=>r.id!==id);
      commit(changes,'restore',d,parentId);
      return {ok:true,domain:d,id:parentId};
    }
    return {move,remove,restore,list,prepare};
  }
  return {create,names,managed};
});
