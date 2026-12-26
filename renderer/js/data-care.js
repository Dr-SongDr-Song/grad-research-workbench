'use strict';
(()=>{
  const $=id=>document.getElementById(id), api=window.api, {names,managed}=window.RecycleCore;
  const groups=[['treasures','treasureFolders'],['achievements','honorGoals'],['figurePlots','figureLayouts','originStyles'],['projects','pmProjects','pmFiles'],['literature','litCollections','litRelations'],['dailyPlans','dailyTemplates','weeklyTemplates'],['assistantSessions','assistantMessages'],['dailyFinances','monthlyFinances'],['fitnessPlans','fitnessLogs']];
  const group=d=>groups.find(g=>g.includes(d))||[d];
  const groupLabel={treasures:'宝藏库与分类',achievements:'个人成果与目标',figurePlots:'Origin 与科研作图',projects:'项目与科研条目',literature:'文献与分类',dailyPlans:'日程与模板',assistantSessions:'对话与消息',dailyFinances:'收支记录',fitnessPlans:'运动与计划',revisions:'返修工作台'};
  const sections=Object.keys(names).filter(d=>group(d)[0]===d);
  const message=e=>String(e?.message||e).replace(/^Error invoking remote method '[^']+': (?:Error: )?/,'');
  const pretty=t=>t&&!isNaN(Date.parse(t))?new Date(t).toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):'';
  const dialog=document.createElement('dialog');
  dialog.id='careBin';dialog.setAttribute('aria-labelledby','careTitle');
  dialog.innerHTML=`<div class="care-head"><h2 id="careTitle">回收站</h2><button class="care-close" aria-label="关闭" type="button">×</button></div>
    <div class="care-tabs"><button id="careDeleted" type="button">已删除</button><button id="careManage" type="button">管理记录</button></div>
    <div class="care-filter"><select id="careDomain" aria-label="选择数据类型"></select><input id="careQuery" type="search" placeholder="搜索名称、稿号或内容摘要" aria-label="搜索记录"></div>
    <div id="careNotice" role="status" aria-live="polite"></div>
    <div id="careRows" role="list"></div>
    <div class="care-bottom"><span id="careCount"></span><button id="carePrev" type="button">上一页</button><button id="careNext" type="button">下一页</button></div>`;
  document.body.append(dialog);
  let active=false, domain='', batch=[], page=0, token=0, writing=false;
  const changed=new Set(), size=30;
  const notice=(text,error=false)=>{
    $('careNotice').textContent=text||(active?'移除后可在“已删除”中恢复。返修意见、轮次和整篇稿件请到返修工作台操作。':'回收站不会自动清空。恢复子项时，请先恢复所属的记录。');
    $('careNotice').classList.toggle('care-error',error);
  };
  function render(){
    const q=$('careQuery').value.trim().toLowerCase();
    const rows=batch.filter(r=>(active||!domain||group(domain).includes(r.domain))&&(!q||[r.type,r.title,r.detail].join(' ').toLowerCase().includes(q)));
    page=Math.min(page,Math.max(0,Math.ceil(rows.length/size)-1));
    $('careCount').textContent=rows.length?`共 ${rows.length} 项   ·   第 ${page+1} / ${Math.ceil(rows.length/size)} 页`:'共 0 项';
    $('carePrev').disabled=!page;
    $('careNext').disabled=(page+1)*size>=rows.length;
    const list=$('careRows');list.replaceChildren();list.scrollTop=0;
    if(!rows.length){
      const p=document.createElement('p'); p.className='care-empty';
      p.textContent=q?'没有符合搜索条件的记录':active?'此类型暂无可移除的记录':domain?'此类型没有已删除的记录':'回收站是空的';
      list.append(p);
    }
    for(const r of rows.slice(page*size,(page+1)*size)){
      const el=document.createElement('div');
      el.className='care-row';el.setAttribute('role','listitem');
      el.innerHTML='<div><div class="care-meta"><span></span><time></time></div><strong></strong><small></small></div><button type="button"></button>';
      el.querySelector('span').textContent=r.type;
      el.querySelector('time').textContent=pretty(r.deletedAt);
      const title=el.querySelector('strong');title.textContent=r.title||'未命名';title.title=title.textContent;
      const info=el.querySelector('small');info.textContent=r.detail||'';info.title=info.textContent;
      const btn=el.querySelector('button');btn.textContent=active?'移入回收站':'恢复';
      btn.className=active?'care-remove':'care-restore';
      btn.onclick=()=>act(r,btn);
      list.append(el);
    }
  }
  async function load(text){
    const id=++token;
    $('careRows').textContent='正在读取…';batch=[];
    try{
      const rows=await api.bin.list({active,domain});
      if(id!==token) return;
      batch=rows;render();notice(text);
    }catch(e){
      if(id!==token)return;
      render();$('careRows').textContent='读取失败，请关闭后重试。';notice(message(e),true);
    }
  }
  async function act(r,button){
    if(writing)return;
    if(group(r.domain).includes('assistantSessions')&&window.Assistant?._isSending)return notice('请等待对话发送完毕。',true);
    if(active&&!confirm(`将${r.type}“${r.title}”移入回收站？${r.domain==='assistantSessions'?'\n该会话的消息也会一起移入。':''}\n可在“已删除”中恢复。`))return;
    writing=true;button.disabled=true;
    for(const el of dialog.querySelectorAll('.care-tabs button, .care-filter *'))el.disabled=true;
    try{
      if(active)await api.bin.move({domain:r.domain,kind:'record',id:r.id,expected:r.expected});
      else await api.bin.restore(r.id);
      changed.add(r.domain);
      if(r.domain==='treasures') window.Gallery?.syncStars?.();
      await load((active?'已移入回收站 · ':'已恢复 · ')+(r.title||r.type).slice(0,48));
    }catch(e){notice(message(e),true);button.disabled=false;}
    finally{
      writing=false;
      for(const el of dialog.querySelectorAll('.care-tabs button, .care-filter *'))el.disabled=false;
    }
  }
  function selectMode(manage,d){
    if(writing)return;
    active=manage;page=0;$('careQuery').value='';
    domain=active?(managed.includes(d)?d:'tasks'):(names[d]?group(d)[0]:'');
    $('careDeleted').setAttribute('aria-pressed',String(!active));$('careManage').setAttribute('aria-pressed',String(active));
    const select=$('careDomain');select.replaceChildren();
    if(!active)select.add(new Option('全部类型',''));
    for(const key of active?managed:sections)select.add(new Option(active?names[key]:(groupLabel[key]||names[key]),key));
    select.value=domain;
    return load();
  }
  $('careDeleted').onclick=()=>selectMode(false,'');
  $('careManage').onclick=()=>selectMode(true,domain);
  $('careQuery').oninput=()=>{page=0;render();};
  $('careDomain').onchange=e=>{domain=e.target.value;page=0;active?load():render();};
  $('carePrev').onclick=()=>{page--;render();};
  $('careNext').onclick=()=>{page++;render();};
  dialog.querySelector('.care-close').onclick=()=>{if(!writing)dialog.close();};
  dialog.oncancel=e=>{if(writing)e.preventDefault();};
  dialog.onclose=async()=>{
    token++;batch=[];$('careRows').replaceChildren();
    if(!changed.size)return;
    const domains=[...changed];changed.clear();
    const pages={figurePlots:['originLayout'],projects:['pm','projects','tasks','lab','submissions','revisions'],experiments:['lab','pm'],tasks:['tasks','board','pm','projects'],dailyPlans:['dailyPlan'],timeLogs:['time'],githubSubs:['github'],submissions:['submissions','revisions','pm'],revisions:['revisions','submissions','pm'],assistantSessions:['assistant'],dailyFinances:['financeRecords','assetTrends'],fitnessPlans:['fitness']};
    try{
      if(domains.some(d=>group(d).includes('assistantSessions'))&&window.Assistant&&!Assistant._isSending){
        const s=Assistant.state;
        s.sessions=(await api.store.list('assistantSessions')).filter(a=>a.id!=='pet-chat');
        if(s.sessionId&&s.sessions.some(a=>a.id===s.sessionId))await Assistant.loadSession(s.sessionId);
        else {s.sessionId=null;s.messages=[];if(s.sessions.length)await Assistant.loadSession(s.sessions[0].id);}
      }
      const current=App.state.activePage;
      if(domains.includes('tasks'))window.Board?.invalidate?.();
      if(current==='today'||domains.some(d=>(pages[group(d)[0]]||[group(d)[0]]).includes(current)))await App.navigate(current);
    }catch(e){App.toast('请重新打开当前页面。'+message(e),'error');}
  };
  window.RecycleBin={open(d){
    if(!dialog.open)dialog.showModal();
    const ready=selectMode(false,d);
    $('careQuery').focus();return ready;
  }};
  $('flowBin').onclick=$('settingsBin').onclick=()=>window.RecycleBin.open();

  // Only app-owned preferences and local models belong in the data directory.
  // An isolated browser preview has no file system and never runs this mirror.
  const keys=new Set(['wb.familyCost.v1','rw.origin.layout.v1','rw.origin.style.v1','workbench.assetTrends.preferences','research-workbench.finance-range','research-workbench.finance-ai-cache.v1','research-workbench.watermark-prefs.v1','research-workbench.pm-order','workbench.nav-labels','researchWB.tasks.view','researchWB.tasks.anchor','researchWB.tasks.ganttSpan','researchWB.board.chartsCollapsed','research-workbench.last-entry','research-workbench.last-project','research-workbench.money-tab']);
  keys.add('rw.origin.colors.v1');
  keys.add('research.pal.offline.v1');
  keys.add('wb_power_price_yuan');keys.add('wb_usage_app_categories_v1');
  const allowed=k=>keys.has(k)||k.startsWith('research-workbench.progress-draft.')||k.startsWith('research-workbench.open-folders.');
  const readKeys=()=>Object.fromEntries(Object.keys(localStorage).filter(allowed).sort().map(k=>[k,localStorage.getItem(k)]));
  let paused=false,last='',loaded=false,queue=Promise.resolve(),mirrorError='';
  async function applyMirror(force=true){
    if(!api.backups)return;
    const saved=(await api.store.list('workspaceState')).find(r=>r.id==='renderer')?.values;
    if(saved&&typeof saved==='object'&&!Array.isArray(saved)){
      const values=Object.entries(saved).filter(([k,v])=>allowed(k)&&typeof v==='string');
      for(const [k,v] of values)if(force||localStorage.getItem(k)===null)localStorage.setItem(k,v);
      if(force)for(const k of Object.keys(readKeys()))if(!Object.hasOwn(saved,k))localStorage.removeItem(k);
      last=JSON.stringify(Object.fromEntries(values.sort(([a],[b])=>a<b?-1:a>b?1:0)));
    }else last='{}';
    loaded=true;
  }
  async function saveKeys(){
    if(paused||!api.backups)return;
    if(!loaded)await applyMirror(false);
    const values=readKeys(),json=JSON.stringify(values);
    if(json!==last){
      await api.store.upsertBy('workspaceState','id',{id:'renderer',values});
      last=json;
    }
    mirrorError='';
  }
  function flush(){
    queue=queue.catch(()=>{}).then(saveKeys);
    return queue;
  }
  function warn(e){
    const reason='工作区偏好未保存到备份。'+message(e);
    if(mirrorError!==reason)App.toast(reason,'error',8000);
    mirrorError=reason;
  }
  window.DataCare={flush,applyMirror,suspend:()=>{paused=true;},resume:()=>{paused=false;},
    async beforeChange(restoring=false){
      try{await flush();paused=true;return true;}catch(e){
        warn(e);
        if(restoring&&confirm('当前工作区偏好无法写入副本。继续从选定的备份还原其他数据和已备份的偏好吗？')){paused=true;return true;}
        return false;
      }
    },
    async afterChange(){
      try{await applyMirror();}catch(e){warn(e);}
      setTimeout(()=>location.reload(),1100);
    }};
  let checking=false;
  async function refresh(run=false){
    if(!api.backups){
      $('backupBadge').textContent='仅桌面版可用';$('backupStatus').textContent='浏览器预览不会写入桌面数据目录。';
      $('checkBackup').disabled=$('openAutoBackups').disabled=true;return;
    }
    if(checking)return;checking=true;
    if(run){$('backupBadge').textContent='备份中';$('checkBackup').disabled=true;}
    try{
      if(run)await flush();
      const s=await (run?api.backups.run():api.backups.status());
      const alert=s.error||s.warning||mirrorError;
      $('backupBadge').textContent=alert?'请检查':s.busy?'备份中':s.lastAt?'已备份':'等待首次备份';
      $('backupBadge').classList.toggle('care-error',!!alert);
      const disk=s.totalBytes?'  ·  共 '+(s.totalBytes/1048576).toFixed(1)+' MB':'';
      $('backupStatus').textContent=[s.lastAt?'上次成功 '+pretty(s.lastAt)+'  ·  已保留 '+s.count+' 份'+disk:'',alert,s.folder].filter(Boolean).join('\n');
      if(run&&!s.error)App.toast('已创建本地自动备份副本','ok');
    }catch(e){$('backupBadge').textContent='检查失败';$('backupStatus').textContent=message(e);}
    finally{checking=false;$('checkBackup').disabled=false;}
  }
  $('checkBackup').onclick=()=>refresh(true);
  $('openAutoBackups').onclick=async()=>{
    try{const err=await api.backups.folder();if(err)throw new Error(err);}
    catch(e){App.toast(message(e),'error');}
  };
  document.addEventListener('workbench:page',e=>{if(e.detail.page==='settings')refresh();});
  if(api.backups){
    api.backups.onWarning?.(reason=>{App.toast('自动备份未完成。'+reason,'error',10000);refresh();});
    const tick=()=>{if(!paused)flush().catch(warn);};
    tick();setInterval(tick,3500);
    document.addEventListener('visibilitychange',tick);
    setInterval(()=>{if(App.state.activePage==='settings'&&!document.hidden)refresh();},5000);
  }else refresh();
})();
