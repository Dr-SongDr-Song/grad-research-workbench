'use strict';

// Categories are a display preference. Keep the original achievement types for
// graduation reports, project links and the personal homepage.
window.HonorMap=(()=>{
  const catalog={
    paper:['论文','journal','conference','thesis'],
    award:['奖项','award'],
    scholarship:['奖学金','scholarship'],
    project:['项目','project'],
    ip:['知识产权','patent','software'],
    certificate:['证书','certificate'],
    other:['其他','other','talk']
  };
  const defaults={
    paper:{t1:'一区 Top',q1:'普通一区',t2:'二区 Top',q2:'普通二区'},
    award:{world:'国际级',national:'国家级',province:'省部级',city:'市级',school:'校级',college:'院级'},
    scholarship:{national:'国家奖学金',province:'省级奖学金',first:'一等奖学金',second:'二等奖学金',third:'三等奖学金',special:'专项奖学金'},
    project:{national:'国家级',province:'省部级',city:'市级',school:'校级',college:'院级',personal:'个人项目'},
    ip:{international:'国际专利',invention:'发明专利',utility:'实用新型',design:'外观设计',software:'软件著作权'},
    certificate:{advanced:'高级',middle:'中级',junior:'初级',qualification:'资格认证',course:'培训结业'},
    other:{major:'重要里程碑',personal:'个人突破',growth:'成长记录'}
  };
  const paths={
    calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h3m3 0h2"/>',
    journal:'<path d="M6 3h13v18H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm-3 15a3 3 0 0 1 3-3h13M8 7h7m-7 4h4"/>',
    climb:'<path d="m2 19 8-15 5 9 3-5 5 11Zm5-9 3 2 2-2m3 3-2 3"/>',
    time:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    arrow:'<path d="M4 12h16m-7-7 7 7-7 7"/>',
    target:'<circle cx="11" cy="13" r="9"/><circle cx="11" cy="13" r="5"/><path d="m11 13 9-9m-3 3V3l-2 2v4h4l2-2z"/>',
    paper:'<path d="M3 4q6-2 9 1 3-3 9-1v16q-5-2-9 0-4-2-9 0ZM12 5v15M6 9h3m6 0h3M6 13h3m6 0h3"/>',
    award:'<path d="M6 3h12q0 12-6 12T6 3ZM6 6H2q0 6 6 6m10-6h4q0 6-6 6m-4 3v5m-5 1h10"/>',
    scholarship:'<path d="m2 9 10-6 10 6-10 5ZM6 12v5q6 5 12 0v-5m4-3v7"/>',
    project:'<path d="M3 20V4h7l2 3h9v13Zm0-9h18"/>',
    ip:'<path d="M9 17C9 14 5 13 5 9a7 7 0 0 1 14 0c0 4-4 5-4 8Zm1 4h4m-2-4v-6L9 8m3 3 3-3"/>',
    certificate:'<path d="M10 18H2V4h20v12h-2M6 8h10m-10 4h3"/><circle cx="15" cy="14" r="3.5"/><path d="M13 17v5l2-1 2 1v-5"/>',
    other:'<path d="M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z"/>',
    archive:'<path d="M4 9h16v11H4zM3 4h18v5H3zm7 5h4"/>',
    goal:'<path d="M5 21V4q4-3 8 0t7 0v10q-4 3-7 0t-8 0"/>',
    plus:'<path d="M5 12h14M12 5v14"/>',
    more:'<path d="m8 5 7 7-7 7"/>',down:'<path d="m6 9 6 6 6-6"/>',
    edit:'<path d="M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11"/><circle cx="10" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
    pin:'<path d="m14 3 7 7-3 1-4 4-1 4-8-8 4-1 4-4zM9 15l-6 6"/>',
    check:'<path d="m4 12 5 5L20 6"/>',
    drawer:'<path d="M3 12 6 4h12l3 8v8H3Zm0 0h6l1 3h4l1-3h6"/>',
    move:'<path d="M9 5h.1m6 0h.1M9 12h.1m6 0h.1M9 19h.1m6 0h.1" stroke-width="3.5"/>'
  };
  const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[k]||''}</svg>`;
  const categoryFor=t=>Object.keys(catalog).find(c=>catalog[c].slice(1).includes(t))||'other';
  function type(r){
    if(r.type==='award' && (r.wallCategory==='scholarship'||(!r.wallCategory&&/奖学金|scholarship/i.test(r.title||''))))return 'scholarship';
    if(r.type==='other'&&r.wallCategory==='certificate')return 'certificate';
    return r.type||'other';
  }
  const category=r=>categoryFor(type(r));
  function placement(value,wallTier){
    return {type:value==='scholarship'?'award':value==='certificate'?'other':value,wallCategory:categoryFor(value),wallTier};
  }
  const oldPaperTiers={cns:'CNS 主刊',family:'CNS 子刊'};
  function paperRole(r){
    return ['first','cofirst','corresponding','other'].includes(r?.role)?r.role:'';
  }
  function configuredLevels(c){
    const pref=window.App?.state?.settings?.honorShelves?.[c];
    if(Array.isArray(pref)&&pref.length&&pref.every(x=>x&&typeof x.id==='string'&&/^[a-z0-9_-]+$/i.test(x.id)&&typeof x.label==='string'&&x.label.trim()))return pref;
  }
  // Preserve renamed levels and user-defined ordering. Never rewrite the saved shelves.
  function retiredLevel(t){
    return Object.hasOwn(oldPaperTiers,t.id)&&/^(?:CNS)?(?:主刊|正刊|子刊)$/i.test(t.label.normalize('NFKC').replace(/\s/g,''));
  }
  function levels(c,builtin=false){
    const pref=builtin?null:configuredLevels(c);
    const visible=c==='paper'?pref?.filter(t=>!retiredLevel(t)):pref;
    if(visible?.length)return visible;
    return Object.entries(defaults[c]||defaults.other).map(([id,label])=>({id,label}));
  }
  function legacyPaperLabel(id){
    return Object.hasOwn(oldPaperTiers,id)&&!levels('paper').some(t=>t.id===id)?oldPaperTiers[id]:'';
  }
  // Use the original order for saved six-level rules. On the four steps, the two
  // historical grades still count for "and above", never for "this level only".
  function countingOrder(c){
    const order=levels(c).map(t=>t.id);
    if(c!=='paper')return order;
    const pref=configuredLevels(c);
    if(pref?.some(retiredLevel)&&!pref.every(retiredLevel))return pref.map(t=>t.id);
    const top=order.indexOf('t1');
    if(top>=0)order.splice(top,0,...Object.keys(oldPaperTiers).filter(id=>!order.includes(id)));
    return order;
  }
  function journalTier(raw){
    const value=String(raw||'').replace(/\s+/g,'');
    if(/非.*(?:主刊|子刊|正刊)|待核/.test(value))return '';
    if(/^CNS$/i.test(value))return 'cns';
    if(/子刊/.test(value))return 'family';
    if(/主刊|正刊/.test(value))return 'cns';
    const zones=[...value.matchAll(/([一二三四1-4])区/g)];
    if(zones.length!==1)return '';
    const top=/top|顶刊/i.test(value)&&!/非top|非顶刊/i.test(value);
    if(/[一1]/.test(zones[0][1]))return top?'t1':'q1';
    if(/[二2]/.test(zones[0][1]))return top?'t2':'q2';
    return '';
  }
  function infer(r,c){
    const level=String(r.level||'').trim();
    const text=level+' '+(r.title||'');
    if(c==='paper'){
      if(r.type!=='journal')return '';
      const venue=String(r.venue||'').trim();
      const grade=journalTier(level);
      if(grade)return grade;
      if(/[区]|待核/.test(level))return '';
      if(/^(nature|science|cell)$/i.test(venue))return 'cns';
      return '';
    }
    let patterns;
    if(c==='award'||c==='project'){
      patterns={world:/国际级|世界级/,national:/国家级|国家自然科学基金/,province:/省部级|省级|部级/,city:/市级|地市级/,school:/校级/,college:/院级/,personal:/个人项目/};
    }else if(c==='scholarship'){
      patterns={national:/国家.*奖学金|国家级/,province:/省级|省政府/,first:/一等|一等奖学金/,second:/二等/,third:/三等/,special:/专项/};
    }else if(c==='ip'){
      if(r.type==='software')return 'software';
      patterns={international:/国际专利|PCT/i,invention:/发明专利/,utility:/实用新型/,design:/外观设计/};
    }else if(c==='certificate'){
      patterns={advanced:/高级/,middle:/中级/,junior:/初级/,course:/结业/};
    }
    if(!patterns)return '';
    for(const s of [level,text]){
      for(const [id,pattern] of Object.entries(patterns))if(pattern.test(s))return id;
    }
    return '';
  }
  // The submission library is a local reference, never a confirmed user rating.
  function originalGrade(r,c,goal=false){
    let id=r.wallTier||'', source='';
    if(!id&&!goal){
      id=infer(r,c);
      if(id)source='根据原记录';
      if(!id&&r.type==='journal'&&r.venue&&!/区|待核/.test(r.level||'')){
        const grade=window.Submissions?.journalZone?.(r.venue);
        id=journalTier(grade);
        if(id)source='参考内置期刊库（2025）';
      }
    }
    return {id,source};
  }
  function locate(r,goal=false){
    const c=category(r),list=levels(c);
    const {id,source}=originalGrade(r,c,goal);
    const hit=list.find(t=>t.id===id);
    if(hit)return {...hit,source};
    if(c==='paper'&&Object.hasOwn(oldPaperTiers,id)){
      const top=list.find(t=>t.id==='t1');
      if(top)return {...top,source:[source,'按原层级归入'+top.label+'展示'].filter(Boolean).join(' · ')};
    }
    return {id:'pending',label:'待分层',source:''};
  }
  // Count one stored paper once, regardless of how many target journals are listed.
  function journalKey(name){
    if(window.JournalCovers)return window.JournalCovers.key(name);
    return String(name||'').normalize('NFKC').toLowerCase().replace(/&/g,'and').replace(/[^\p{L}\p{N}]/gu,'');
  }
  function journalNames(value){
    const seen=new Set(),names=[];
    for(const part of String(value||'').split(/[;；、\n]+/)){
      const name=part.trim(),key=journalKey(name);
      if(key&&!seen.has(key)){names.push(name);seen.add(key);}
    }
    return names;
  }
  function matches(g,rows){
    const paper=g.type==='journal';
    const journals=paper&&Array.isArray(g.journals)?new Set(g.journals.map(journalKey).filter(Boolean)):null;
    const ranked=g.scope==='tier'||g.scope==='above';
    const order=ranked?countingOrder(category(g)):[];
    const index=order.indexOf(g.wallTier);
    if(ranked&&(index<0||g.wallTier==='pending'))return [];
    return rows.filter(r=>{
      if(g.scope==='legacy'||(!g.scope&&!g.wallCategory)){
        if(r.type!==g.type)return false;
      }else if(type(r)!==type(g))return false;
      if(ranked){
        const rank=order.indexOf(originalGrade(r,category(r)).id);
        if(rank<0||(g.scope==='tier'?rank!==index:rank>index))return false;
      }
      if(!paper)return true;
      if(g.pubYear&&String(r.date||'').slice(0,4)!==String(g.pubYear))return false;
      if(g.authorRule==='leadAuthors'?!['first','cofirst'].includes(r.role):g.authorRule&&g.authorRule!==r.role)return false;
      return !journals?.size||journals.has(journalKey(r.venue));
    });
  }
  return {catalog,icon,type,categoryFor,category,placement,levels,locate,paperRole,legacyPaperLabel,journalKey,journalNames,matches};
})();
