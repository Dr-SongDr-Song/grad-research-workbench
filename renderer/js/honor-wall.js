'use strict';

window.HonorWall=(()=>{
  const A=window.Achievements,M=window.HonorMap,{catalog,levels,category,categoryFor,icon,locate}=M;
  const $=id=>document.getElementById(id),esc=x=>App.esc(String(x??''));
  const apiStore=()=>window.api.store;
  let tab='paper',opened='',editing=null,initialDraft='',oldGoal='',noticeTimer,busy=false,moving=null;
  const rowsFor=c=>A.current.filter(r=>category(r)===c);
  const linked=id=>id&&A.current.find(r=>r.goalId===id);
  const manual=g=>g.mode!=='count';
  const lamp=(on,mini=false)=>`<svg viewBox="0 0 36 38" class="ps-light ${on?'is-lit':'is-off'} ${mini?'ps-mini':''}" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
     ${on?`<path d="M18 1v3m-10 0 1.8 2.8M1.8 12l3 1.1m-2.5 9.5 2.8-1.3M28 4l-1.8 2.8m8 5.2-3 1.1m2.5 9.5-2.8-1.3" stroke="#e7a02b" stroke-width="2.15"/>`:''}
     <path d="M18 7.1A9.6 9.6 0 0 0 8.3 17c0 3.9 2 5.5 4.2 8.1.9 1.1 1.1 2 1.1 3.3h8.8c0-1.3.2-2.2 1.1-3.3 2.2-2.6 4.2-4.2 4.2-8.1A9.6 9.6 0 0 0 18 7.1Z" fill="${on?'url(#ps-amber)':'#f3f6f9'}" stroke="${on?'#d68b1b':'#abbcc9'}" stroke-width="1.8"/>
     <path d="M18 27v-7l-3.5-3.4M18 20l3.5-3.4" stroke="${on?'#b16e15':'#b7c6d1'}" stroke-width="1.75"/>
     ${on?'<path d="M12 16q.4-4.5 5.5-5.4" stroke="#fffbed" stroke-width="2.2"/>':''}
     <path d="M14 31.5h8m-6.1 3.2h4.2" stroke="${on?'#966427':'#9cafbf'}" stroke-width="2.2"/>
    </svg>`;
  const defs=`<svg width="0" height="0" class="ps-defs" aria-hidden="true"><defs>
    <radialGradient id="ps-amber" cx=".38" cy=".30" r=".8"><stop stop-color="#fff3a1"/><stop offset=".6" stop-color="#ffdb50"/><stop offset="1" stop-color="#ffb321"/></radialGradient>
    <linearGradient id="ps-gold" x2=".85" y2=".35"><stop stop-color="#e7972f"/><stop offset=".45" stop-color="#ffd577"/><stop offset=".76" stop-color="#edac40"/><stop offset="1" stop-color="#f8c967"/></linearGradient>
    <filter id="ps-shadow" x="-40%" y="-100%" width="200%" height="340%"><feGaussianBlur stdDeviation="2.4"/></filter>
  </defs></svg>`;
  const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
  const roleNames={first:'一作',cofirst:'共同一作',corresponding:'通讯作者',other:'其他作者'};
  const categoryName=()=>tab==='other'?'其他成果':catalog[tab][0];
  const defaultType=tier=>tab==='ip'&&tier==='software'?'software':catalog[tab][1];
  const unitFor=c=>c==='paper'?'篇':c==='certificate'?'份':'项';
  const roleLabel=r=>roleNames[M.paperRole(r)]||A.roleLabels[r.role]||'未填写';
  function roleBadge(r){
    return `<span class="ps-role" data-role="${M.paperRole(r)}">${esc(roleLabel(r))}</span>`;
  }
  function journalCover(r){
    if(r.type!=='journal')return null;
    const venue=String(r.venue||'').trim();
    return window.JournalCovers?.find(venue||r.wallName);
  }
  function paperCover(r){
    const cover=journalCover(r);
    const fallback=r.type==='journal'?(String(r.venue||cover?.name||'期刊论文').split(/\s+/).map(s=>s[0]).join('').toUpperCase().slice(0,5)||'期刊论文'):A.typeLabels[r.type]||'论文';
    return `<span class="jc-cover" aria-hidden="true">
      <span class="jc-empty">${icon('journal')}<small>${esc(fallback)}</small></span>
    </span>`;
  }
  function portrait(r){
    const place=locate(r),cover=journalCover(r);
    const label=`${icon(category(r))}<span>${esc(catalog[category(r)][0])}　/　${esc(place.label)}</span>`;
    if(!cover)return `${label}<small>${esc(place.source)}</small>`;
    return `<div class="jc-detail">
       <span class="jc-symbol">${paperCover(r)}</span>
       <div>
         <span class="jc-place">${label}</span>
         <strong>${esc(cover.name)}</strong>
         ${cover.issn?`<small>ISSN ${esc(cover.issn)}</small>`:''}
         ${place.source?`<small>${esc(place.source)}</small>`:''}
       </div>
     </div>`;
  }
  function legend(){
    if(tab!=='paper')return `<div class="pw-note ps-legend">
       <strong>${icon(tab)}${categoryName()}阶梯</strong>
       <b class="ps-earned">已取得</b><b class="ps-next">下一目标</b><b class="ps-higher">更高目标</b>
       <button class="pw-action pw-set" data-hw="config">${icon('edit')}调整层级</button></div>`;
    return `<div class="pw-note ps-legend"><span>论文署名</span>
       ${Object.entries(roleNames).map(([id,name])=>`<b data-role="${id}">${name}</b>`).join('')}
       <button class="pw-action ps-follow" data-hw="pipeline">稿件进展 ${icon('down')}</button>
       <button class="pw-action pw-set" data-hw="config">${icon('edit')}调整层级</button></div>`;
  }
  const scenery=`<svg class="ps-sky" viewBox="0 0 1020 596" preserveAspectRatio="none" aria-hidden="true" fill="none">
    <g stroke="#75adae" stroke-width=".8" opacity=".23">
      ${repeat(26,i=>`<path d="M-30 ${190+i*4} C90 ${104+i*11} 280 ${260-i*4} 520 ${21-i*4}"/>`)}
    </g>
    <path d="M480 94q7-1 11 5q4-9 15-10m-8 22q5-2 9 2q3-6 10-7m-65 15q8 0 11 4q4-8 12-8" stroke="#83aeb2"/>
    <g fill="#83afb4" opacity=".45"><circle cx="377" cy="74" r="3"/><circle cx="619" cy="68" r="2"/><circle cx="414" cy="140" r="2.4"/><circle cx="762" cy="32" r="2.3"/></g>
  </svg>`;
  const wave=`<svg class="ps-wave" viewBox="0 0 680 204" preserveAspectRatio="none" fill="none" aria-hidden="true">
    <g stroke="#6faeac" stroke-width=".86" opacity=".22">
      ${repeat(26,i=>`<path d="M${14+i*13} 212 Q${170+i*6} ${63+i*6} ${425+i*5} ${108+i*4} T737 ${-90+i*8}"/>`)}
    </g></svg>`;
  const summit=`<div class="ps-flag"><svg viewBox="0 0 88 111" aria-hidden="true">
      <g fill="#fff8dd" stroke="#cea058" stroke-width="1" transform="translate(22 2)">
   <ellipse cx="0" cy="102" rx="28" ry="4" fill="#ac9057" stroke="none" opacity=".35" filter="url(#ps-shadow)"/>
   <ellipse cx="0" cy="102" rx="16" ry="3" fill="url(#ps-gold)"/>
   <rect x="-2" y="10" width="4" height="92" rx="2" fill="#f5d697"/>
   <circle cy="9" r="4" fill="url(#ps-gold)"/>
   <path d="M2 16C25 5 33 33 58 16L51 34l7 12C36 61 21 34 2 47Z" fill="url(#ps-gold)" stroke="#cf912c"/>
  </g>
  </svg></div>`;
  const blankCover=`<svg viewBox="-3 -7 76 96" aria-hidden="true">
    <path d="M0 0 7-4H65V80L59 84H0Z" fill="#fff" opacity=".69" stroke="#649399" stroke-width="1.5" stroke-dasharray="3 3"/>
    <path d="M0 0H59V84M59 0l6-4M5 0v84" stroke="#97b7b7" fill="none"/>
    <path d="M23 40h16M31 32v16" stroke="#598a8f" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
  function emblem(categoryKey,index){
    const categories=['award','scholarship','project','ip','certificate','other'];
    const k=categories.indexOf(categoryKey);
    const stem='ps-object-'+k+'-'+index+'-';
    const paint=id=>'url(#'+stem+id+')';
    const gradient=(id,stops,tilt=0)=>`<linearGradient id="${stem+id}" x2="1" y2="${tilt}">${stops.map((color,i)=>`<stop offset="${i/(stops.length-1)}" stop-color="${color}"/>`).join('')}</linearGradient>`;
    const variant=(Math.floor(index/3)+index%3)%3;
    const [ink,shade,glint]=[
      ['#165860','#30968f','#89ddd2'],
      ['#234775','#4278ac','#95cfed'],
      ['#473975','#7460a9','#c7aceb']
    ][(variant+[0,1,1,0,0,2][k])%3];
    const metal=paint('metal'),enamel=paint('enamel'),silk=paint('silk');
    const brass='#ae6a1e',gold='#f4b947';
    const star=(x,y,s)=>`<path transform="translate(${x} ${y}) scale(${s})" d="M0-11 3-3.5 11-3 5 2 7 10 0 5.5-7 10-5 2-11-3-3-3.5Z" fill="${metal}" stroke="${brass}" stroke-width="1.1"/><path transform="translate(${x} ${y}) scale(${s})" d="M0-10V0L-10-3l7-.5Z" fill="#fff3b2"/>`;
    const base=`<path d="M24 77h34l3 14H21Z" fill="${enamel}" stroke="${ink}"/>
      <rect x="18" y="90" width="46" height="7.8" rx="1.6" fill="${silk}" stroke="${ink}"/>
      <path d="M20 91h42M24 77h34" stroke="#ffe4a3" stroke-width="1.6"/>
      <rect x="31" y="81" width="20" height="6" rx="1" fill="${metal}"/>
      <path d="M34 84h14" stroke="${brass}"/>`;
    const book=(x,y,w,color)=>`<g transform="translate(${x} ${y})">
      <path d="M${w} 0H6Q-1 0-1 7T6 14H${w}L${w-2} 7Z" fill="${color}" stroke="${ink}"/>
      <path d="M${w} 2H10Q5 2 5 7T10 12H${w}Q${w-3} 7 ${w} 2Z" fill="#fff6dd" stroke="#dfd5ba"/>
      <path d="M11 6h${w-14}M20 9h${w-22}" stroke="#e4d5b0"/>
      <path d="M3 4q-2 3 0 6" stroke="white" opacity=".6" fill="none"/></g>`;
    let object='';
    if(categoryKey==='award'){
      object=`<path d="M20 23H7Q3 48 29 52M62 23h13q4 25-22 29" stroke="${brass}" stroke-width="6.5" fill="none"/>
        <path d="M20 23H7Q3 48 29 52M62 23h13q4 25-22 29" stroke="${metal}" stroke-width="4.2" fill="none"/>
        <path d="M35 50Q40 69 26 73v5h30v-5Q42 69 47 50Z" fill="${metal}" stroke="${brass}"/>
        <path d="M18 16H64C64 43 57 56 41 59Q18 54 18 16Z" fill="${metal}" stroke="${brass}" stroke-width="1.4"/>
        <path d="M24 21Q24 43 34 50Q29 41 30 21" fill="#fffbe0" opacity=".67"/>
        <rect x="15" y="11" width="52" height="7" rx="3" fill="${metal}" stroke="${brass}"/>
        <path d="M18 13h42" stroke="#ffffda" stroke-width="1.6"/>
        <circle cx="41" cy="35" r="11.5" fill="${enamel}" stroke="#ffeda8" stroke-width="1.6"/>
        ${star(41,35,.77)}
        <rect x="33" y="59" width="16" height="5" rx="2" fill="${metal}" stroke="${brass}"/>
        ${base}`;
    }else if(categoryKey==='scholarship'){
      object=`${book(7,84,66,enamel)}${book(13,69,56,'#dc9462')}${book(8,54,61,silk)}
        <path d="M47 56h9v19l-4-4-5 4Z" fill="#cb6044"/>
        <path d="M16 31v18q23 15 48 0V30" fill="${silk}" stroke="${ink}"/>
        <path d="M17 46q23 14 46 0" fill="none" stroke="${gold}" stroke-width="2"/>
        <path d="m3 30 38-17 38 17-38 17Z" fill="${enamel}" stroke="${ink}" stroke-width="2"/>
        <path d="m6 30 35-15 36 15" fill="none" stroke="${glint}"/>
        <path d="m41 29 29 7v18" fill="none" stroke="${gold}" stroke-width="2.2"/>
        <circle cx="41" cy="29" r="3.5" fill="${metal}"/>
        <path d="M70 53q-4 1-4 14l8 1q-1-14-4-15Z" fill="${metal}" stroke="${brass}"/>
        <circle cx="70" cy="53" r="2.6" fill="#ffd677" stroke="${brass}"/>`;
    }else if(categoryKey==='project'){
      object=`<path d="M6 92V25q0-4 4-4h18l7 7h34q4 0 4 5v57Z" fill="${silk}" stroke="${ink}" stroke-width="1.6"/>
        <path d="M12 72V36h54v37Z" fill="#cfebeb"/>
        <path d="M17 66V18h39l10 10v39Z" fill="#fffdf3" stroke="#93adbe"/>
        <path d="M56 18v10h10" fill="#dde9ee" stroke="#93adbe"/>
        <path d="M23 27h23M23 32h15" fill="none" stroke="${shade}" stroke-width="2"/>
        <path d="M26 52v-8m10 8V39m10 13V42m10 10V35" fill="none" stroke="${shade}" stroke-width="5"/>
        <path d="m24 41 11-6 10 4 14-8" fill="none" stroke="#e46d35" stroke-width="2"/>
        <path d="M6 56h24l6 5h39l-6 32q-.5 4-4 4H12q-4 0-4-4Z" fill="${enamel}" stroke="${ink}" stroke-width="1.5"/>
        <path d="M8 58h21l6 5h38" stroke="${glint}" stroke-width="2" fill="none"/>
        <rect x="23" y="72" width="33" height="13" rx="2" fill="#f7fbf4"/>
        <path d="M28 77h22m-22 4h13" stroke="${shade}" stroke-width="1.7"/>`;
    }else if(categoryKey==='ip'){
      const teeth=Array.from({length:12},(_,i)=>`<path d="m35 22 1.5-9h9l1.5 9Z" transform="rotate(${i*30} 41 48)" fill="${shade}" stroke="${ink}"/>`).join('');
      object=`${teeth}<circle cx="41" cy="48" r="29" fill="${enamel}" stroke="${ink}"/>
        <circle cx="41" cy="48" r="24" fill="${ink}" stroke="${glint}" stroke-width="2"/>
        <path d="M34 57C34 51 26 49 26 41a15 15 0 0 1 30 0c0 8-8 10-8 16Z" fill="${metal}" stroke="#fff4c6" stroke-width="1.5"/>
        <path d="M31 39q1-6 8-8" stroke="#ffffeb" fill="none" stroke-width="3"/>
        <path d="M41 56V45l-5-5m5 5 5-5" fill="none" stroke="${brass}" stroke-width="2.2"/>
        <path d="M35 60h12m-11 4h10m-7 4h4" stroke="#f7ecca" stroke-width="2.6"/>${base}`;
    }else if(categoryKey==='certificate'){
      object=`<rect x="9" y="14" width="64" height="82" rx="3" fill="${silk}" stroke="${ink}"/>
        <rect x="12" y="12" width="58" height="81" rx="2" fill="#fff9ea" stroke="${brass}"/>
        <path d="M23 18h36q0 5 5 5v59q-5 0-5 5H23q0-5-5-5V23q5 0 5-5Z" fill="none" stroke="#d6ad69" stroke-width="1.4"/>
        <path d="M26 43h30" stroke="${ink}" stroke-width="3.5"/>
        <path d="M25 51h32m-32 5h32m-32 5h18" stroke="#91a6ad" stroke-width="1.9"/>
        ${star(41,30,.72)}
        <path d="m49 77-6 20 7-3 3 6 3-21 6 21 3-6 7 3-8-22Z" fill="#be3c35" stroke="#ac4130"/>
        <circle cx="56" cy="73" r="12" fill="#df5f44" stroke="#ae372e"/>
        <circle cx="56" cy="73" r="9" fill="#bb4032" stroke="#ffb27f"/>${star(56,73,.6)}
        <path d="M25 78q10-14 5-3t8-2l-1 4 5-3" fill="none" stroke="${ink}" stroke-width="1.5"/>`;
    }else{
      object=`<path d="M11 13h22l19 36-20 7Z" fill="${silk}" stroke="${ink}"/>
        <path d="m18 14 17 36" stroke="${glint}" stroke-width="3"/>
        <path d="M49 13h22L50 57l-20-6Z" fill="${enamel}" stroke="${ink}"/>
        <path d="M64 14 47 49" stroke="${glint}" stroke-width="3"/>
        <rect x="27" y="45" width="28" height="8" rx="2" fill="${metal}" stroke="${brass}"/>
        <circle cx="41" cy="72" r="26" fill="${metal}" stroke="${brass}" stroke-width="1.8"/>
        <circle cx="41" cy="72" r="21" fill="${silk}" stroke="${brass}"/>
        <circle cx="41" cy="72" r="18.5" fill="none" stroke="#ffefc3" stroke-dasharray="1 4" stroke-width="1.8"/>
        ${star(41,71,1.32)}`;
    }
    return `<svg viewBox="0 0 82 105" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">
      <defs>
        ${gradient('metal',['#c68026','#ffe496','#fff5bf','#edac40','#d4902a','#ffdf7e'],.22)}
        ${gradient('enamel',[glint,shade,ink],.65)}
        ${gradient('silk',[ink,shade,ink],.18)}
      </defs>
      <ellipse cx="42" cy="99" rx="34" ry="4.2" fill="#235768" opacity=".15"/>
      <ellipse cx="42" cy="98" rx="24" ry="2.6" fill="#163d4c" opacity=".18"/>
      ${object}
    </svg>`;
  }
  const gridIcon=`<svg viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5">
    <rect x="2" y="2" width="5.5" height="5.5" rx="1"/><rect x="10.5" y="2" width="5.5" height="5.5" rx="1"/>
    <rect x="2" y="10.5" width="5.5" height="5.5" rx="1"/><rect x="10.5" y="10.5" width="5.5" height="5.5" rx="1"/></svg>`;
  const paperKey=r=>String(title(r,false)).trim().normalize('NFKC').toLowerCase();
  const paperWindow=3;
  let pageObserver;
  function coverButton(e,index){
    const paper=tab==='paper';
    return `<button type="button" class="ps-cover" ${stamp(e)} aria-label="查看${esc(e.r.title)}${paper?'，'+esc(roleLabel(e.r)):''}">
        ${paper?paperCover(e.r):emblem(tab,index)}</button>`;
  }
  function bindPaperLists(wall,entries,offsets){
    const lists=wall.querySelectorAll('.ps-lines[data-paging]');
    if(!lists.length)return;
    const lookup=new Map(entries.filter(e=>!e.goal).map(e=>[String(e.r.id),e]));
    const updates=new Map();
    pageObserver=new ResizeObserver(changes=>changes.forEach(({target})=>updates.get(target)?.()));
    for(const list of lists){
      const stair=list.closest('.ps-stair'),spines=stair.querySelector('.ps-spines');
      const controls=stair.querySelector('.ps-paging'),rows=list.children;
      const prev=controls.querySelector('.ps-prev'),next=controls.querySelector('.ps-next-page');
      const size=()=>rows[0].offsetHeight||51;
      let last=-1,visible=0;
      function sync(){
        const length=Math.max(1,Math.min(rows.length,Math.round(list.clientHeight/size())||paperWindow));
        const first=Math.max(0,Math.min(rows.length-length,Math.round(list.scrollTop/size())));
        if(first===last&&visible===length)return;
        visible=length;
        controls.hidden=length===rows.length;
        controls.querySelector('span').textContent=`${first+1}–${first+length} / ${rows.length}`;
        prev.disabled=first===0;
        next.disabled=first+length>=rows.length;
        if(first||last!==-1||length!==paperWindow){
          const base=Number(list.dataset.paging);
          const covers=repeat(length,j=>coverButton(lookup.get(rows[first+j].dataset.id),base+j));
          spines.innerHTML=covers+(stair.classList.contains('ps-peak')?summit:'');
        }
        last=first;
      }
      prev.onclick=()=>{list.scrollTop-=visible*size();};
      next.onclick=()=>{list.scrollTop+=visible*size();};
      list.onscroll=sync;
      list.scrollTop=offsets.get(stair.dataset.drop)||0;
      sync();
      updates.set(list,sync);
      pageObserver.observe(list);
    }
  }
  function paperLine(e,index){
    const r=e.r,name=title(r,false);
    const sub=r.title&&r.title!==name?r.title:r.venue&&r.venue!==name?r.venue:r.date;
    return `<button type="button" class="ps-entry ps-line" ${stamp(e)}>
      <span class="ps-index">${String(index+1).padStart(2,'0')}</span>
      <b>${esc(name)}</b>${roleBadge(r)}
      <small>${esc(sub||'')}</small></button>`;
  }
  function goalTile(g){
    const s=status(g),ranked=['above','tier'].includes(g.scope);
    const scope=manual(g)?'手动跟进':ranked?(g.scope==='above'?'本层及以上':'仅本层'):'不限层级';
    const label=manual(g)?s.label:`${s.n} / ${s.target}`;
    const hint=tab==='paper'?scope:g.phase==='higher'?'更高目标':'下一目标';
    const style=s.done?'is-done':g.phase==='higher'?'ps-higher':'ps-next';
    return `<button type="button" class="ps-wish ${style}" ${stamp({r:g,goal:true,place:locate(g,true)})}>
      ${lamp(s.done,true)}<span>${esc(g.title)}</span><b>${esc(label)}</b>
      <small>${s.done?'已达成 · ':''}${hint}</small>
      <i aria-hidden="true"><i style="width:${s.percent}%"></i></i>
      </button>`;
  }
  function candidates(list,compact,outside=false){
    if(!list.length)return '';
    const items=list.map(p=>`<button type="button" data-hw="submission" data-id="${esc(p.id)}" title="${esc([p.title,p.journal,'投稿顺序 '+p.order,p.status].join(' · '))}" class="${p.current?'is-current':''}">
        ${journalCover({type:'journal',venue:p.journal})?paperCover({type:'journal',venue:p.journal}):icon('journal')}
        <span><b>${esc(p.journal)}</b><small>${outside?esc(window.Submissions?.journalZone?.(p.journal)||'未定分区')+' · ':''}${esc(p.title)}</small></span>
        <em>${esc(p.status)}<small>顺序 ${esc(p.order)}</small></em></button>`).join('');
    const heading=`投稿计划 · ${list.length}`;
    if(outside)return `<details class="ps-candidates ps-outside">
      <summary>阶梯外的投稿期刊 · ${list.length} 项 ${icon('down')}</summary>
      <div>${items}</div></details>`;
    if(compact){
      const current=list.find(p=>p.current)||list[0];
      return `<details class="ps-candidates"><summary>${heading}<span>${esc(current.status+' · '+current.journal)}</span>${icon('down')}</summary><div>${items}</div></details>`;
    }
    return `<div class="ps-candidates"><strong>${heading}</strong><div>${items}</div></div>`;
  }
  function stair(tier,i,total,items,completed,plans){
    const paper=tab==='paper',results=items.filter(e=>!e.goal),goals=items.filter(e=>e.goal);
    const top=i===total-1,shown=results.slice(0,paperWindow),n=results.length;
    const dense=paper&&n>shown.length;
    // Two papers can share both a journal and an author role. Keep their titles visible.
    const detailed=dense||(paper&&new Set(results.map(e=>paperKey(e.r))).size<n);
    const label=esc(tier.label),id=esc(tier.id);
    const covers=shown.map((e,j)=>coverButton(e,paperWindow*i+j));
    const records=detailed?`<div class="ps-lines" ${dense?`data-paging="${paperWindow*i}"`:''} role="group" aria-label="${label}的 ${n} 篇论文">${results.map(paperLine).join('')}</div>`:
      shown.map(e=>`<button type="button" class="ps-entry" ${stamp(e)}>
        <span>${esc(title(e.r,false))}</span>${paper?roleBadge(e.r):e.r.pinned?icon('pin'):''}</button>`).join('');
    const allGoals=[...goals.map(e=>e.r),...completed];
    const action=paper?'记录论文':'记录成果';
    const add=`data-hw="add" data-tier="${id}" aria-label="在${label}${action}"`;
    const wish=allGoals.length?`<div class="ps-goals">${allGoals.map(goalTile).join('')}</div>`:'';
    const more=!detailed&&n>shown.length;
    const tierAction=`data-hw="tier" data-tier="${id}"`;
    const rise=total===1?0:i/(total-1);
    return `<div class="ps-stair${top?' ps-peak':''}${n?' ps-filled':''}${detailed?' ps-detailed':''}" data-drop="${id}" style="--rise:${rise}">
      <div class="ps-spines">
        ${covers.join('')||(!top?`<button type="button" class="ps-blank" ${add}>${paper?blankCover:emblem(tab,3*i)}</button>`:'')}
        ${top?summit:''}
      </div>
      <div class="ps-face">
        ${detailed?'<div class="ps-tierbar">':''}
        <button class="ps-tier" ${tierAction} aria-expanded="${opened===tier.id}" title="${label} · 查看全部、调整分层或新增">
          <strong>${label}</strong><span>${lamp(!!n,true)}${n?n+' '+unitFor(tab):'待点亮'}</span></button>
        ${detailed?`<button class="ps-more" ${tierAction} aria-label="${opened===tier.id?'收起':'平铺查看'}${label}全部 ${n} 篇论文">${gridIcon}${opened===tier.id?'收起':'平铺'}</button></div>`:''}
        ${records}
        ${dense?`<div class="ps-paging">
          <button type="button" class="ps-prev" aria-label="${label}上一组" title="上一组">${icon('more')}</button>
          <span aria-live="polite"></span>
          <button type="button" class="ps-next-page" aria-label="${label}下一组" title="下一组">${icon('more')}</button></div>`:''}
        ${wish}
        ${more?`<button class="ps-more" ${tierAction}>查看全部 ${items.length} 项 ${icon('more')}</button>`:''}
        ${candidates(plans,detailed||n+allGoals.length>=3)}
        ${!n?`<div class="ps-actions"><button class="ps-quick" ${add}>${icon('plus')}${action}</button>
          <button class="ps-quick" data-hw="newgoal" data-tier="${id}">${icon('goal')}设定目标</button></div>`:''}
      </div>
    </div>`;
  }
  function stairs(floors,entries,earned,done){
    // Keep first choices on the wall, including unranked journals. The tracker
    // and manuscript panel retain the complete sequence and its original numbering.
    const plans=tab==='paper'?(window.HonorLinks?.candidates?.()||[])
      .filter(p=>p.order===1)
      .map(p=>({...p,tier:locate({type:'journal',venue:p.journal}).id})):[];
    const groups=floors.slice().reverse().map(t=>({t,items:entries.filter(e=>e.place.id===t.id),
      completed:done.filter(g=>locate(g,true).id===t.id),plans:plans.filter(p=>p.tier===t.id)}));
    const general=[...entries.filter(e=>e.goal&&e.place.id==='pending').map(e=>e.r),
      ...done.filter(g=>locate(g,true).id==='pending')];
    const counts=groups.map(group=>group.items.filter(e=>!e.goal).length);
    const lights=counts.map(n=>n>0);
    const columns=tab==='paper'&&counts.some(n=>n>3)
      ?counts.map(n=>`minmax(${n>3?164:136}px,${n>7?1.65:n>3?1.4:1}fr)`).join(' '):'';
    return `${defs}${legend()}
       <div class="ps-scroll" role="region" aria-label="${categoryName()}阶梯，按层级从低到高排列">
        <div class="ps-land" style="--levels:${groups.length}">
          ${scenery}
          <div class="ps-summary">
            <div><strong>${earned.length}</strong>${tab==='award'?'次获奖':unitFor(tab)+categoryName()}<i></i>
            <strong>${lights.filter(Boolean).length}<small> / ${groups.length}</small></strong>已点亮层级</div>
            <div class="ps-meter">${lights.map(on=>`<span class="${on?'is-lit':''}"></span>`).join('')}</div>
          </div>
          <div class="ps-flight${general.length&&groups.length>=3&&counts[0]>=3?' ps-inset':''}"${columns?` style="grid-template-columns:${columns}"`:''}>
             ${groups.map(({t,items,completed,plans},i)=>stair(t,i,groups.length,items,completed,plans)).join('')}
             ${wave}
             ${general.length?`<div class="ps-foundation" data-drop="pending">
               <strong>${icon('goal')}跨层目标</strong><div>${general.map(goalTile).join('')}</div>
             </div>`:''}
          </div>
        </div>
       </div>
       <div class="ps-caption"><span>${lamp(true,true)}已点亮</span><span>${lamp(false,true)}待点亮</span>
         ${candidates(plans.filter(p=>p.tier==='pending'),false,true)}
         <span>${columns?'点「平铺」查看本层全部论文':`点击层级查看全部，拖动${tab==='paper'?'论文':'成果'}可调整层级`}</span></div>`;
  }
  const templates=[
    ['year','calendar','年度篇数','按发表年份统计'],
    ['venue','journal','目标期刊','选择一本或多本期刊'],
    ['rank','climb','层级突破','只计本层或向上累计']
  ];
  const goalShortcuts=[
    ['single','goal','单项目标','记录进度，完成后关联成果'],
    ['total','target','数量目标','累计同类成果，自动点亮'],
    ['step','climb','层级突破','选择层级，累计本层成果']
  ];
  function startPreset(key){
    if(tab==='paper')return goalEditor({},key);
    if(key==='single')return goalEditor({mode:'manual'});
    if(key==='total')return goalEditor({mode:'count',scope:'type'});
    const tiers=levels(tab),lit=new Set(rowsFor(tab).map(r=>locate(r).id));
    const best=tiers.findIndex(t=>lit.has(t.id));
    const next=tiers[best<0?tiers.length-1:Math.max(0,best-1)];
    return goalEditor({mode:'count',scope:'tier',wallTier:next.id,phase:'higher'});
  }
  function count(g){return M.matches(g,A.current).length;}
  function goalNote(row){
    const goals=A.goals.filter(g=>manual(g)?row.goalId===g.id:M.matches(g,[row]).length);
    return goals.length?`<div class="pg-record-links">计入${row.type==='journal'?'论文':''}目标 ${goals.map(g=>`<button type="button" data-linked-goal="${esc(g.id)}">${esc(g.title)}</button>`).join('')}</div>`:'';
  }
  function goalSummary(g){
    const rule=locate(g,true), ranked=g.scope==='tier'||g.scope==='above';
    if(g.type!=='journal'){
      const scope=ranked?rule.label+(g.scope==='above'?'及以上':''):manual(g)&&rule.id!=='pending'?rule.label:'';
      return [A.typeLabels[M.type(g)],scope,manual(g)?'手动跟进':'按数量累计'].filter(Boolean).join(' · ');
    }
    const names=g.journals||[];
    const authors={...roleNames,leadAuthors:'一作或共同一作',first:'第一作者'};
    const place=M.legacyPaperLabel(g.wallTier)||rule.label;
    const subtitle=[g.pubYear&&g.pubYear+' 年',names.length>1?names.length+' 本指定期刊':names[0],
      ranked?place+(g.scope==='above'?'及以上':''):manual(g)&&rule.id!=='pending'?place:'',
      authors[g.authorRule]].filter(Boolean);
    return subtitle.join(' · ')||(manual(g)?'手动跟进':A.typeLabels[g.type]||'论文');
  }
  function planCard(g){
    const isManual=manual(g),results=isManual?[]:M.matches(g,A.current),s=status(g,results.length);
    const today=App.todayStr(),due=g.dueDate;
    const late=!s.done&&due&&due<today;
    const time=due?(late?'已逾期 · ':due===today?'今天到期 · ':'')+due.replaceAll('-','.'):'';
    // For large goals, show the current row of lights and keep the exact total visible.
    const unit=unitFor(category(g));
    const first=Math.max(0,Math.min(s.n-4,s.target-6));
    const visible=Math.min(6,s.target-first);
    const compact=s.target>6;
    const lamps=isManual?lamp(s.done):repeat(visible,i=>lamp(first+i<s.n));
    const over=!isManual&&s.n>s.target;
    const label=isManual?s.label:over?`累计 <strong>${s.n}</strong> ${unit}`:`<strong>${s.n}</strong> / ${s.target} ${unit}`;
    const names=results.slice(0,2).map(r=>title(r,false)).join('、')+(results.length>2?' 等':'');
    const detail=isManual?(s.done?title(linked(g.id),false):''):over?`目标 ${s.target} ${unit} · 超额 ${s.n-s.target} ${unit}`:s.done?names:`还差 ${s.target-s.n} ${unit}`;
    const footer=[detail,compact?`第 ${first+1}–${first+visible} 盏`:'',s.done?'':time].filter(Boolean).join(' · ');
    const kind=g.phase==='higher'?'ps-higher':'ps-next';
    const tag=tab==='paper'?'进行中':g.phase==='higher'?'更高目标':'下一目标';
    return `<button class="pg-plan ${s.done?'is-done':kind}" data-hw="goal" data-id="${esc(g.id)}" title="${esc(g.title)}" ${!s.done&&tab!=='paper'?'data-kind="goal" draggable="true"':''}>
      <span class="pg-plan-row"><strong>${esc(g.title)}</strong><span class="ps-state">${s.done?icon('check')+'已达成':tag}</span></span>
      <span class="pg-small">${esc(goalSummary(g))}</span>
      <span class="ps-progress"><span class="ps-lamps" aria-hidden="true">${lamps}</span><span>${label}</span></span>
      ${footer?`<span class="pg-date${late?' pg-late':''}">${icon(s.done?'check':'time')}<span>${esc(footer)}</span></span>`:''}
      ${g.note?`<span class="pg-note">${esc(g.note)}</span>`:''}
    </button>`;
  }
  function goalRail(active,done){
    const sorted=active.slice().sort((a,b)=>String(a.dueDate||'9999').localeCompare(b.dueDate||'9999'));
    const shortcuts=(tab==='paper'?templates:goalShortcuts).map(([key,symbol,name,tip])=>`<button data-hw="preset" data-preset="${key}" title="${tip}">
       <i>${icon(symbol)}</i><span>${name}<small>${tip}</small></span>${icon('more')}</button>`).join('');
    const plans=[...sorted,...done];
    const heading=categoryName()+'目标';
    return `<aside class="pg-rail${plans.length?' pg-active':''}" aria-label="${heading}">
      <div class="pg-head">
        <div><h2>${heading}</h2><span>${plans.length?`已达成 ${done.length} 项 · 进行中 ${active.length} 项`:'从一个小目标开始'}</span></div>
        <svg aria-hidden="true" viewBox="0 0 130 84" class="pg-flight" fill="none">
          <path d="M1 72C15 47 55 76 46 51S8 65 42 64Q64 65 73 38" stroke="#4c8e91" stroke-width="1.6" stroke-dasharray="4 4"/>
          <path d="m53 24 63-16-29 49-11-20Z" fill="#fcffff" stroke="#2c7779" stroke-linejoin="round" stroke-width="1.4"/>
          <path d="M76 37 116 8 68 32l3 16Z" fill="#6bb6b4" stroke="#2c7779" stroke-linejoin="round" stroke-width="1.4"/>
          <path d="m76 37-5 11 8-5Z" fill="#276969"/>
          <path d="m37 13 1 6 5 2-5 1-1 6-2-6-5-1 5-2Zm73 42 1 4 4 2-4 1-1 4-1-4-4-1 4-2Z" fill="#d5a254"/>
        </svg>
      </div>
      <div class="pg-shortcuts">${shortcuts}</div>
      ${plans.length?`<div class="pg-plans">${plans.map(planCard).join('')}</div>`:
        `<div class="ps-tip">${lamp(true,true)}${tab==='paper'?'每篇符合目标的论文点亮一盏灯。':'每项符合目标的成果点亮一盏灯。'}</div>`}
    </aside>`;
  }


  function status(g,hits){
    const isManual=manual(g),n=isManual?0:hits??count(g),target=Math.max(1,Number(g.target)||1);
    const done=isManual?!!linked(g.id):n>=target;
    const percent=done?100:Math.min(100,Math.max(0,isManual?Number(g.progress)||0:n*100/target));
    return {done,n,target,percent,label:done?'已达成':isManual?(Number(g.progress)||0)+'%':n+' / '+target};
  }
  function focusRow(row){tab=category(row);opened='';}
  function title(r,goal){
    return (!goal&&(r.wallName||(r.type==='journal'&&r.venue)))||r.title||'未命名';
  }
  const findRow=(id,goal)=>(goal?A.goals:A.current).find(r=>r.id===id);
  const tierLabel=()=>catalog[tab][0];
  function choiceList(c,tier,mode){
    const start=mode==='record'?[['',c==='paper'?'自动判断（可手选）':'根据记录自动判断']]:[];
    const pairs=[...start,...levels(c).map(x=>[x.id,x.label]),['pending','待分层']];
    const current=tier&&pairs.some(([v])=>v===tier)?tier:mode==='record'&&!tier?'':'pending';
    return pairs.map(([k,v])=>`<option value="${esc(k)}"${k===current?' selected':''}>${esc(v)}</option>`).join('');
  }
  function groupRows(){
    const earned=rowsFor(tab).sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||String(b.date||'').localeCompare(String(a.date||'')));
    const goals=A.goals.filter(r=>category(r)===tab);
    const active=goals.filter(r=>!status(r).done),done=goals.filter(r=>status(r).done);
    const entries=[...earned.map(r=>({r,goal:false})),...active.map(r=>({r,goal:true}))];
    for(const e of entries)e.place=locate(e.r,e.goal);
    return {entries,done,earned,active};
  }
  function stamp(e){
    const {r,goal,place}=e;
    const tip=[r.title,tab==='paper'&&!goal&&r.venue,tab==='paper'&&!goal&&roleLabel(r),place.label,place.source,goal?'目标进度 '+status(r).label:r.date].filter(Boolean).join(' · ');
    return `data-hw="${goal?'goal':'view'}" data-id="${esc(r.id)}" data-kind="${goal?'goal':'record'}" draggable="true" title="${esc(tip)}"`;
  }
  function drawerRow(e){
    const {r,goal,place}=e;
    const info=goal?[r.phase==='higher'?'更高目标':'下一目标',status(r).label,r.dueDate]:
      [r.venue,r.date,place.source].filter(x=>x!==r.title);
    return `<div class="pw-detail">
      <button type="button" ${stamp(e)}>${tab==='paper'&&!goal?roleBadge(r):`<span class="pw-dot ${goal?'pw-wish':''}"></span>`}
        <span><b>${esc(r.title)}</b><small>${esc(info.filter(Boolean).join(' · '))}</small></span></button>
      <select data-kind="${goal?'goal':'record'}" data-move="${esc(r.id)}" aria-label="${esc(r.title)}的层级">${choiceList(tab,place.id)}</select>
    </div>`;
  }
  function sheetCard(e){
    const {r,place}=e;
    const journal=r.venue||r.wallName||A.typeLabels[M.type(r)]||'论文';
    return `<article class="ps-paper-item">
      <button type="button" class="ps-paper-card" ${stamp(e)}>
        <span class="ps-art">${paperCover(r)}</span>
        <span class="ps-paper-text"><span class="ps-journal">${esc(journal)}</span>
          <strong>${esc(r.title||'未命名论文')}</strong>
          <span class="ps-byline">${roleBadge(r)}<time>${esc(r.date||'')}</time></span>
        </span>
      </button>
      <select class="ps-transfer" data-kind="record" data-move="${esc(r.id)}" aria-label="调整${esc(r.title)}的层级" title="调整层级">${choiceList(tab,place.id)}</select>
    </article>`;
  }
  function paperSheet(tier,items){
    const papers=items.filter(e=>!e.goal),goals=items.filter(e=>e.goal);
    const id=esc(tier.id);
    return `<div class="pw-open ps-sheet" id="pwOpen" data-level="${id}">
      <div class="pw-openbar">
        <strong>${esc(tier.label)}</strong><span class="ps-total" aria-live="polite">共 ${papers.length} 篇</span>
        <input type="search" class="ps-filter" aria-label="搜索本层论文" placeholder="搜索题名、期刊、署名或年份" autocomplete="off">
        <button class="pw-action" data-hw="newgoal" data-tier="${id}">${icon('goal')}设定目标</button>
        <button class="pw-action" data-hw="add" data-tier="${id}">${icon('plus')}记录论文</button>
        <button data-hw="tier" data-tier="${id}" class="pw-x" aria-label="收起">收起 ${icon('down')}</button>
      </div>
      <div class="ps-card-grid">${papers.map(sheetCard).join('')}</div>
      <div class="ps-no-results" hidden>本层没有匹配的论文。<button data-hw="clear-filter">清空搜索</button></div>
      ${goals.length?`<div class="ps-layer-goals"><strong>本层目标</strong>${goals.map(drawerRow).join('')}</div>`:''}
    </div>`;
  }
  function filterSheet(input){
    const sheet=input.closest('.ps-sheet');
    const terms=input.value.normalize('NFKC').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const cards=sheet.querySelectorAll('.ps-paper-item');
    let n=0;
    for(const card of cards){
      const key=card.querySelector('.ps-paper-card').title.normalize('NFKC').toLowerCase();
      card.hidden=!terms.every(term=>key.includes(term));
      if(!card.hidden)n++;
    }
    sheet.querySelector('.ps-total').textContent=terms.length?`${n} / ${cards.length} 篇`:`共 ${cards.length} 篇`;
    sheet.querySelector('.ps-no-results').hidden=!!n;
    sheet.querySelector('.ps-layer-goals')?.toggleAttribute('hidden',!!terms.length);
  }
  function drawer(tier,items){
    if(tier.id!==opened)return '';
    return `<div class="pw-open" id="pwOpen">
      <div class="pw-openbar"><strong>${esc(tier.label)}</strong><span>${items.length?'共 '+items.length+' 项':''}</span>
        <button class="pw-action" data-hw="newgoal" data-tier="${tier.id}">${icon('goal')}设定目标</button>
        <button class="pw-action" data-hw="add" data-tier="${tier.id}">${icon('plus')}记录成果</button>
        <button data-hw="tier" data-tier="${tier.id}" aria-label="收起" class="pw-x">×</button>
      </div>
      ${items.map(drawerRow).join('')}
    </div>`;
  }
  function pending(list){
    if(!list.length)return '';
    const tier={id:'pending',label:'待分层'};
    return `<div class="pw-pending" data-drop="pending">
       <button class="pw-bin" data-hw="tier" data-tier="pending" aria-expanded="${opened==='pending'}">${icon('drawer')}待分层 · ${list.length} ${icon('down')}</button>
       <div class="pw-strip">${list.slice(0,4).map(e=>`<button ${stamp(e)}>${journalCover(e.r)?paperCover(e.r):icon(e.goal?'goal':'move')}<span>${esc(title(e.r,e.goal))}</span></button>`).join('')}</div>
       <button data-hw="tier" data-tier="pending" class="pw-hint">${opened==='pending'?'收起':'拖到对应层级，或点此分层'}</button>
      </div>${drawer(tier,list)}`;
  }
  function draw(){
    pageObserver?.disconnect();
    const {entries,active,done,earned}=groupRows(),wall=$('honorWall'),floors=levels(tab);
    const selected=floors.find(t=>t.id===opened);
    const current=selected?entries.filter(e=>e.place.id===opened):[];
    const grid=tab==='paper'&&current.some(e=>!e.goal);
    const oldSheet=wall.querySelector('.ps-sheet');
    const search=grid&&oldSheet?.dataset.level===opened?oldSheet.querySelector('.ps-filter').value:'';
    const last=wall.querySelector('.pg-board')?.dataset.collection===tab;
    const offsets=new Map(last?Array.from(wall.querySelectorAll('.ps-lines'),el=>[el.closest('.ps-stair').dataset.drop,el.scrollTop]):[]);
    const scrollX=last?wall.querySelector('.ps-scroll').scrollLeft:0;
    const local=entries.some(e=>e.place.source.includes('期刊库'));
    const tabs=Object.entries(catalog).map(([k,[label]])=>{
      const n=rowsFor(k).length;
      return `<button data-hw="tab" data-tab="${k}" aria-pressed="${tab===k}">${icon(k)}${label}${n?`<small>${n}</small>`:''}</button>`;
    }).join('');
    wall.innerHTML=`<div class="pw-bar"><h1>荣誉墙</h1>
       <button class="pw-action pw-archive" data-hw="archive">${icon('archive')}成果档案</button>
       <button class="pw-action" data-hw="newgoal">${icon('goal')}${tab==='paper'?'设论文目标':'设定目标'}</button>
       <button class="pw-action pw-primary" data-hw="add">${icon('plus')}记录成果</button></div>
      <section class="pw-panel">
       <nav class="pw-tabs" aria-label="成果分类">${tabs}</nav>
       <div class="pg-board pg-split${tab==='paper'?'':' ps-collection'}" data-collection="${tab}">
       <div class="pg-canvas">
       ${stairs(floors,entries,earned,done)}
       ${selected&&!grid?drawer(selected,current):''}
       ${pending(entries.filter(e=>e.place.id==='pending'&&!e.goal))}
       ${local?'<div class="pw-source">部分分层参考内置期刊库（2025），可手动调整。</div>':''}
       </div>
       ${goalRail(active,done)}
       ${grid?paperSheet(selected,current):''}
       </div>
       ${tab==='paper'?window.HonorLinks?.panel()||'':''}
      </section>`;
    if(search){
      const input=wall.querySelector('.ps-filter');
      input.value=search;
      filterSheet(input);
    }
    if(scrollX)wall.querySelector('.ps-scroll').scrollLeft=scrollX;
    if(tab==='paper')bindPaperLists(wall,entries,offsets);
  }
  function reveal(){
    const el=$('pwOpen');
    if(el?.classList.contains('ps-sheet')){
      el.scrollIntoView({block:'start'});
      el.querySelector('.ps-filter').focus({preventScroll:true});
      return;
    }
    if(el&&el.getBoundingClientRect().bottom>window.innerHeight-16)el.scrollIntoView({block:'nearest'});
  }
  async function move(id,goal,to){
    const r=findRow(id,goal);
    if(!r||busy||locate(r,goal).id===to||!(to==='pending'||levels(tab).some(t=>t.id===to)))return;
    if(goal&&['tier','above'].includes(r.scope)&&to==='pending'){
      draw();
      return notice('此目标按层级计数，请先将累计范围改为所有层级。','error');
    }
    busy=true;
    try{
      const patch={wallTier:to};
      if(goal&&r.type==='journal'&&r.autoTitle)patch.title=paperTitle({...r,...patch});
      const result=await apiStore().update(goal?'honorGoals':'achievements',id,patch,{updatedAt:r.updatedAt??null});
      if(!result)throw new Error('这条记录已变更，重新打开后再试。');
      await A.render();
      notice('已移至「'+locate(result,goal).label+'」','ok');
    }catch(e){draw();notice(e.message,'error');}
    finally{busy=false;}
  }
  function afterSave(){
    const pending=new Set(A.goals.filter(g=>!status(g).done).map(g=>g.id));
    return ()=>{
      const hits=A.goals.filter(g=>pending.has(g.id)&&status(g).done);
      notice(hits.length?'成果已保存，达成 '+hits.length+' 个目标':'成果已保存','ok');
    };
  }


  function notice(message,kind){
    if(!$('honorDialog').open)return App.toast(message,kind);
    clearTimeout(noticeTimer);
    const el=$('honorNotice');
    el.textContent=message;
    el.dataset.kind=kind;
    el.hidden=false;
    if(kind!=='error') noticeTimer=setTimeout(()=>el.hidden=true,3000);
  }
  function show(id,focus){
    const d=$('honorDialog');
    $('honorNotice').hidden=true;
    for(const pane of d.querySelectorAll('.hw-sheet'))pane.hidden=pane.id!==id;
    d.dataset.mode=id==='honorFeed'?(A.focusId?'detail':'archive'):id;
    if(!d.open)d.showModal();
    d.scrollTop=0;
    $(focus).focus({preventScroll:true});
  }
  function close(){
    $('honorDialog').close();
    A.focusId=null;
    editing=null;
    initialDraft='';
  }
  function draft(){
    if(!$('honorConfig').hidden)return JSON.stringify(readFloors());
    if(!$('honorCompose').hidden)return JSON.stringify(A.formPayload());
    if(!$('honorEditor').hidden)return JSON.stringify(goalPayload());
    return '';
  }
  async function requestClose(){
    if(A.fileBusy||busy)return;
    if(initialDraft&&initialDraft!==draft()&&!confirm('放弃这次未保存的修改？'))return;
    if(!$('honorCompose').hidden){
      busy=true;
      try{await A.cleanUploads([]);A.resetForm();}
      finally{busy=false;}
    }
    close();
  }
  async function commitGoal(event){
    event.preventDefault();
    if(busy)return;
    const payload=goalPayload();
    if(payload.type==='journal'&&!manual(payload)){
      if($('hgJournal').value.trim()&&!M.journalNames($('hgJournal').value).length){
        $('hgJournal').focus();return notice('请填写期刊全名，或清空期刊条件。','error');
      }
      if(preset==='venue'&&!payload.journals.length){
        $('hgJournal').focus();return notice('请先选一本期刊，或输入期刊全名。','error');
      }
      if(preset==='rank'&&(payload.wallTier==='pending'||payload.scope==='type')){
        $('hgTier').focus();return notice('请选择一个层级，并统计本层或本层及以上。','error');
      }
    }
    if(!payload.title){ $('hgTitle').focus(); return notice('请填写目标名称','error'); }
    const finish=event.submitter===$('hgFinish') && manual(payload);
    busy=true;
    try{
      let row=editing;
      if(!row)row=await api.store.create('honorGoals',payload);
      else if(draft()!==oldGoal)row=await api.store.update('honorGoals',row.id,payload,{updatedAt:row.updatedAt??null});
      if(!row)throw new Error('目标已变更，请重新打开。');
      editing=row;
      focusRow(row);
      initialDraft=oldGoal=draft();
      await A.render();
      if(finish&&!linked(row.id))return add(row);
      close();
      notice(status(row).done?'目标已达成':'目标已保存','ok');
    }catch(e){notice(e.message,'error');}
    finally{busy=false;}
  }
  async function removeGoal(){
    const g=editing;
    if(!g||busy||!confirm(`将目标「${g.title}」移入回收站？已取得的成果会保留。`))return;
    busy=true;
    try{
      if(!await api.store.remove('honorGoals',g.id,{updatedAt:g.updatedAt??null}))throw new Error('目标已变更，请重新打开。');
      close();
      await A.render();
      notice('目标已移入回收站','ok');
    }catch(e){notice(e.message,'error');}
    finally{busy=false;}
  }
  function feed(id){
    A.focusId=id||null;
    const r=A.current.find(r=>r.id===id);
    $('honorPortrait').innerHTML=r?portrait(r)+(category(r)==='paper'?window.HonorLinks?.detail(r)||'':''):'';
    A.fillFilters();
    A.renderList();
    show('honorFeed',id?'honorClose':'achSearch');
  }
  function updateChoices(prefix,tier){
    const c=categoryFor($(prefix+'Type').value);
    const list=$(prefix+'Tier');
    list.innerHTML=choiceList(c,tier,prefix==='ach'?'record':'goal');
    if(tier&&tier!=='pending'&&!levels(c).some(x=>x.id===tier)){
      const old=c==='paper'&&M.legacyPaperLabel(tier);
      list.add(new Option(old?'保留原层级 · '+old:'待分层（原层级已移除）',tier));
      list.value=tier;
    }
    if(prefix==='hg')configure();
  }
  const prompts={
    paper:['论文标题','期刊名称','填写期刊全名','例如，第一篇一区论文'],
    award:['奖项名称','授奖单位','举办方或授奖单位','例如，获得省级竞赛奖项'],
    scholarship:['奖学金名称','授予单位','学校或基金会','例如，获得国家奖学金'],
    project:['项目名称','立项单位','项目主管单位','例如，主持省级项目'],
    ip:['专利或软件名称','登记单位','登记或授权单位','例如，获得第一项发明专利'],
    certificate:['证书名称','发证单位','发证机构','例如，通过资格考试'],
    other:['成果名称','相关单位','可留空','写下希望达成的目标']
  };
  function recordFields(goalId,tier){
    const t=$('achType').value,c=categoryFor(t),paper=c==='paper',journal=t==='journal';
    const [name,issuer,placeholder]=prompts[c];
    const label=(id,text)=>document.querySelector('#honorCompose label[for="'+id+'"]').textContent=text;
    if(journal){library();$('achVenue').setAttribute('list','hgLibrary');}
    else $('achVenue').removeAttribute('list');
    $('achTitle').placeholder=name;
    const org=t==='conference'?'会议名称':t==='thesis'?'毕业院校':issuer;
    label('achVenue',org+'（选填）');
    $('achVenue').placeholder=paper&&!journal?org:placeholder;
    $('achAlias').placeholder=journal?'默认显示期刊名':'默认显示成果名称';
    $('achMore').querySelector('summary').textContent=paper?'作者、级别、链接和备注':'更多信息与备注';
    label('achAuthors',paper?'作者 / 完成人':'获得人 / 参与人');
    label('achRole',paper?'本人署名':'本人角色');
    for(const opt of $('achRole').options){
      if(opt.value==='other')opt.textContent=paper?'其他作者':'其他';
      opt.hidden=opt.value!==$('achRole').value&&(paper?['lead','participant']:['first','cofirst','corresponding']).includes(opt.value);
    }
    label('achLevel',paper?'原始级别 / 收录':'原始级别');
    $('achLevel').placeholder=paper?'例如，一区 Top':'证书或原记录上的级别';
    label('achLink',paper?'链接 / DOI（可选）':'相关链接（可选）');
    $('achLink').placeholder=paper?'https://... 或 10.xxxx/...':'https://...';
    $('achNote').placeholder=paper?'引用格式、补充说明……':'补充说明……';
    const select=$('achGoal');
    select.replaceChildren(new Option('不关联目标',''));
    for(const g of A.goals){
      if(manual(g)&&(g.id===goalId||(category(g)===c&&!linked(g.id))))select.add(new Option(g.title,g.id));
    }
    if(goalId&&!Array.from(select.options).some(x=>x.value===goalId))select.add(new Option('保留原目标关联',goalId));
    select.value=goalId||'';
    $('achGoalLink').hidden=select.options.length<2;
    updateChoices('ach',tier);
  }
  function compose(goalId,tier){
    planSource=null;
    $('achPreview').hidden=true;
    recordFields(goalId,tier);
    window.HonorLinks?.editor(A.editingRecord,A.projectId);
    show('honorCompose','achTitle');
    initialDraft=draft();
  }
  function add(goal,tier){
    A.resetForm();
    $('achDate').value=App.todayStr();
    $('achType').value=goal?M.type(goal):defaultType(tier);
    if(goal)$('achTitle').value=goal.title;
    compose(goal?.id,goal?.wallTier||tier);
  }
  let journals=[],preset='',pickedTarget=false,planSource=null,autoDate=false;
  function library(){
    const saved=A.current.filter(r=>r.type==='journal'&&r.venue).map(r=>r.venue);
    const options=window.Submissions?.journalChoices?.()||[];
    // Show each catalogue title, including both sides of a journal rename.
    const banks=new Set(options.map(x=>M.journalKey(x.name)));
    for(const name of saved){
      const key=M.journalKey(name);
      if(!banks.has(key)){banks.add(key);options.push({name,zone:'已录入'});}
    }
    $('hgLibrary').replaceChildren(...options.map(({name,zone,topics,impact})=>
      new Option([zone,impact&&'IF '+impact,topics].filter(Boolean).join(' · '),name)));
  }
  function journalList(){
    return M.journalNames([...journals,$('hgJournal').value].join('；'));
  }
  function showJournals(){
    $('hgJournalTags').innerHTML=journals.map((v,i)=>`<button type="button" data-omit="${i}" aria-label="移除 ${esc(v)}">${esc(v)} <span>×</span></button>`).join('');
    $('hgJournal').placeholder=journals.length?'继续添加期刊':'搜索期刊库或输入全名，留空不限期刊';
  }
  function addJournal(){
    if(!$('hgJournal').value.trim())return $('hgJournal').focus();
    if(!M.journalNames($('hgJournal').value).length)return notice('请填写有效期刊名','error');
    journals=journalList();
    $('hgJournal').value='';
    showJournals();configure();$('hgJournal').focus();
  }
  function paperTitle(g){
    const pub=g.pubYear?g.pubYear+' 年':'';
    const place=M.legacyPaperLabel(g.wallTier)||locate(g,true).label;
    const group=g.journals?.length>1?'指定期刊':g.journals?.[0];
    const rank=g.scope==='above'?place+'及以上':g.scope==='tier'?place:'';
    const role=g.authorRule==='leadAuthors'?'一作或共同一作':roleNames[g.authorRule];
    return [pub,group||rank,role,'发表 '+(g.target||1)+' 篇'].filter(Boolean).join(' · ').slice(0,120);
  }
  function goalPayload(){
    const mode=$('hgMode').value,auto=mode==='count';
    const type=$('hgType').value,filtered=auto&&type==='journal';
    const g={title:$('hgTitle').value.trim(),...M.placement(type,$('hgTier').value),phase:$('hgPhase').value,
      mode,scope:auto?$('hgScope').value:'type',target:auto?Number($('hgTarget').value):1,
      progress:auto?0:Number($('hgProgress').value),
      dueDate:$('hgDue').value,note:$('hgNote').value.trim()};
    if(filtered||editing?.type==='journal'){
      g.journals=filtered?journalList():[];
      g.pubYear=filtered?$('hgYear').value:'';
      g.authorRule=filtered?$('hgAuthor').value:'';
      g.autoTitle=filtered&&!g.title;
      if(g.autoTitle)g.title=paperTitle(g);
    }
    return g;
  }
  function previewMatches(g,paper){
    const box=$('hgCurrent'),detail=$('hgMatchDetail');
    box.hidden=manual(g);
    detail.hidden=true;
    if(manual(g))return;
    const hits=M.matches(g,A.current),target=g.target||1;
    const unit=unitFor(category(g));
    const percent=Math.min(100,100*hits.length/target);
    const caption=hits.length>=target?'已达到目标':'还差 '+(target-hits.length)+' '+unit;
    box.innerHTML=`<span>已匹配 <strong>${hits.length}</strong> / ${target} ${unit}</span>
      <span class="pg-progress"><span><i style="width:${percent}%"></i></span></span><b>${caption}</b>`;
    if(hits.length){
      detail.hidden=false;
      $('hgMatchSummary').textContent='查看计入的'+(paper?'论文':'成果')+'（'+hits.length+'）';
      $('hgMatches').innerHTML=hits.map(r=>`<li>${esc(r.title)}<small>${esc([r.venue,r.date,A.roleLabels[r.role]].filter(Boolean).join(' · '))}</small></li>`).join('');
    }
  }
  function configure(){
    const auto=$('hgMode').value==='count',journal=$('hgType').value==='journal',paper=auto&&journal;
    const hit=!!(editing&&manual(editing)&&linked(editing.id));
    const unassigned=$('hgTier').value==='pending',scope=$('hgScope');
    $('honorGoalForm').classList.toggle('pg-paper',paper);
    $('hgHeading').textContent=journal?(editing?'编辑论文目标':'设定论文目标'):(editing?'我的目标':'设定目标');
    $('hgManual').hidden=auto||hit;
    $('hgCount').hidden=!auto;
    $('hgCountLabel').textContent=paper?'目标篇数':'目标数量';
    $('hgTarget').disabled=!auto;
    $('hgMode').disabled=hit;
    $('hgScopeBox').hidden=!auto;
    $('hgScope').options[0].disabled=unassigned;
    scope.options[3].hidden=!paper;
    scope.options[3].disabled=!paper||unassigned;
    if((unassigned&&scope.value==='tier')||((!paper||unassigned)&&scope.value==='above'))scope.value='type';
    const none=Array.from($('hgTier').options).find(o=>o.value==='pending');
    const compact=$('honorGoalForm').classList.contains('pg-compact');
    const placeOnly=paper&&preset==='venue'&&compact&&scope.value==='type';
    document.querySelector('#hgLevelLine label[for="hgTier"]').textContent=placeOnly?'展示位置':'目标层级';
    if(none)none.textContent=placeOnly?'阶梯底座':paper?'不指定层级（阶梯底座）':'不指定层级';
    scope.options[1].disabled=paper&&preset==='rank'&&!unassigned;
    for(const id of ['hgYearBox','hgRoleBox','hgJournalBox'])$(id).hidden=!paper;
    $('hgPhaseBox').hidden=paper;
    $('hgTitle').required=!paper;
    $('hgNameLabel').textContent=paper?'目标名称（可自动生成）':'目标名称';
    let g=goalPayload();
    if(auto&&!pickedTarget){
      const next=preset==='venue'&&!g.journals.length?1:count(g)+1;
      $('hgTarget').value=preset==='year'?Math.max(next,3):next;
      g=goalPayload();
    }
    const shortcut=paper&&templates.find(t=>t[0]===preset);
    $('hgQuick').hidden=!shortcut;
    if(shortcut){
      $('hgHeading').textContent=shortcut[2];
      const extra=compact&&preset!=='rank'&&(
        g.authorRule||g.scope!=='type'||(preset==='year'&&g.journals.length));
      $('hgQuickText').textContent=extra?'已应用筛选 · '+goalSummary(g):'期刊论文 · 自动累计';
    }
    $('hgTitle').placeholder=paper?paperTitle(g):prompts[categoryFor($('hgType').value)][3];
    $('hgValue').textContent=$('hgProgress').value+'%';
    $('hgFinish').hidden=auto||hit;
    $('hgSave').classList.toggle('btn-primary',auto||hit);
    $('hgRecord').textContent=paper?'记录论文':'记录成果';
    $('hgRecord').hidden=!(auto&&editing&&oldGoal===JSON.stringify(g));
    $('hgHelp').textContent=paper?(scope.value==='above'?'按当前层级顺序向上累计，待分层论文不计入。':g.pubYear?'按论文取得日期的年份统计，日期未填的论文不计入。':'按已录入的期刊论文统计，计划完成日不限制统计范围。'):
      auto?'按所选范围累计已有成果，达到数量后自动完成。':
      hit?'已关联成果，移除对应成果后目标会重新开启。':
      '达成后记录成果，或在已有成果的编辑页关联此目标。';
    previewMatches(g,paper);
  }
  function goalEditor(g,kind=''){
    if(!g)return;
    editing=g.id?g:null;
    pickedTarget=!!editing;
    preset=kind;
    $('honorGoalForm').dataset.quick=kind;
    $('honorGoalForm').classList.toggle('pg-compact',templates.some(t=>t[0]===kind));
    $('hgAdvanced').textContent='更多条件';
    $('hgAdvanced').setAttribute('aria-expanded','false');
    autoDate=kind==='year';
    const year=Number(App.todayStr().slice(0,4));
    const years=new Set(Array.from({length:21},(_,i)=>String(year+10-i)));
    for(const r of A.current){
      const y=String(r.date||'').slice(0,4);
      if(/^\d{4}$/.test(y))years.add(y);
    }
    if(g.pubYear)years.add(String(g.pubYear));
    $('hgYear').replaceChildren(new Option('不限年份',''),...Array.from(years).sort().reverse().map(y=>new Option(y+' 年',y)));
    $('hgYear').value=kind==='year'?String(year):g.pubYear||'';
    journals=Array.isArray(g.journals)?g.journals.slice():[];
    $('hgJournal').value='';
    library();showJournals();
    $('hgAuthor').value=g.authorRule||'';
    $('hgTitle').value=g.autoTitle?'':g.title||'';
    $('hgType').replaceChildren(...Object.entries(A.typeLabels).map(([k,v])=>new Option(v,k)));
    $('hgType').value=editing?M.type(g):defaultType(g.wallTier);
    $('hgPhase').value=g.phase||'next';
    $('hgDue').value=g.dueDate||(kind==='year'?year+'-12-31':'');
    $('hgMode').value=kind?'count':g.mode||'manual';
    $('hgTarget').value=g.target&&g.mode==='count'?g.target:1;
    $('hgProgress').value=g.progress||0;
    $('hgNote').value=g.note||'';
    $('hgExtra').open=!!g.note;
    $('hgMatchDetail').open=false;
    $('hgRemove').hidden=!editing;
    $('hgSave').textContent=editing?'保存修改':'保存目标';
    const legacy=g.scope==='legacy'||(editing&&g.mode==='count'&&!g.scope&&!g.wallCategory);
    $('hgScope').options[2].hidden=!legacy;
    const tiers=levels('paper');
    const tier=kind==='rank'?(tiers.find(t=>t.id==='t1')||tiers[0]).id:g.wallTier||'pending';
    $('hgScope').value=legacy?'legacy':kind==='rank'?'above':g.scope||(tier!=='pending'?'tier':'type');
    updateChoices('hg',tier);
    initialDraft=oldGoal=JSON.stringify(goalPayload());
    configure();
    show('honorEditor',kind==='venue'?'hgJournal':kind==='year'?'hgTarget':kind==='rank'?'hgTier':'hgTitle');
  }
  function recordForPlan(){
    if(!editing||oldGoal!==draft())return;
    const g=goalPayload();
    A.resetForm();
    $('achType').value=M.type(g);
    if(g.journals?.length===1)$('achVenue').value=g.journals[0];
    if(Object.hasOwn(roleNames,g.authorRule))$('achRole').value=g.authorRule;
    compose(null,['tier','above'].includes(g.scope)?g.wallTier:'');
    planSource=g;
    recordPreview();
  }
  function recordPreview(){
    const box=$('achPreview');
    if(!planSource){box.hidden=true;return;}
    const row=A.formPayload(),g=planSource;
    const matches=!!M.matches(g,[row]).length;
    const hint=matches?'保存后会计入此目标':'当前信息不符合目标，保存后不会计入';
    box.classList.toggle('pg-mismatch',!matches);
    box.hidden=false;
    box.textContent=hint+' · '+goalSummary(g)+(g.journals?.length>1?'（'+g.journals.join('、')+'）':'');
  }
  function goalEvents(){
    $('honorCompose').addEventListener('input',recordPreview);
    $('honorCompose').addEventListener('change',recordPreview);
    $('hgAdvanced').onclick=()=>{
      const folded=$('honorGoalForm').classList.toggle('pg-compact');
      $('hgAdvanced').textContent=folded?'更多条件':'收起条件';
      $('hgAdvanced').setAttribute('aria-expanded',String(!folded));
      configure();
    };
    $('hgRemove').onclick=removeGoal;
    $('hgRecord').onclick=recordForPlan;
    $('hgAddJournal').onclick=addJournal;
    $('hgJournal').addEventListener('keydown',e=>{
      if(e.key==='Enter'&&!e.isComposing){e.preventDefault();addJournal();}
    });
    $('hgJournalTags').onclick=e=>{
      const b=e.target.closest('[data-omit]');
      if(!b)return;
      journals.splice(Number(b.dataset.omit),1);showJournals();configure();
    };
    $('hgType').onchange=()=>{
      if($('hgScope').value==='legacy')$('hgScope').value='type';
      updateChoices('hg','pending');
      if(!pickedTarget)$('hgTarget').value=count(goalPayload())+1;
      configure();
    };
    $('hgYear').onchange=()=>{
      const year=$('hgYear').value;
      if(autoDate)$('hgDue').value=year?year+'-12-31':'';
      configure();
    };
    $('hgTier').onchange=()=>{
      if(!editing&&$('hgTier').value!=='pending'&&$('hgScope').value==='type'&&preset!=='venue')$('hgScope').value='tier';
      configure();
    };
    $('hgTarget').addEventListener('input',()=>{pickedTarget=true;});
    $('hgDue').addEventListener('input',()=>{autoDate=false;});
    for(const name of ['hgMode','hgTier','hgAuthor','hgScope','hgTarget','hgTitle','hgJournal','hgProgress','hgDue','hgYear','hgNote'])$(name).oninput=configure;
    $('achList').addEventListener('click',e=>{
      const button=e.target.closest('[data-linked-goal]');
      if(!button)return;
      const row=findRow(button.dataset.linkedGoal,true);
      if(row){A.focusId=null;goalEditor(row);}
    });
  }


  function readFloors(){
    return [...$('hcRows').querySelectorAll('input')].map(e=>({id:e.dataset.key,label:e.value.trim()}));
  }
  function listFloors(list){
    $('hcRows').innerHTML=list.map((t,i)=>`<div class="pw-config-row">
      <span>${i+1}</span><input class="input" aria-label="第 ${i+1} 层" maxlength="20" data-key="${t.id}" value="${esc(t.label)}">
      <button data-change="-1" aria-label="上移" ${i===0?'disabled':''}>↑</button>
      <button data-change="1" aria-label="下移" ${i===list.length-1?'disabled':''}>↓</button>
      <button data-change="0" aria-label="移除本层" ${list.length===1?'disabled':''}>×</button></div>`).join('');
  }
  function config(){
    $('hcHeading').textContent=tierLabel()+' · 调整层级';
    listFloors(levels(tab));
    show('honorConfig','honorClose');
    initialDraft=draft();
  }
  async function saveLevels(){
    if(busy)return;
    const list=readFloors(),labels=new Set(list.map(x=>x.label));
    if(labels.has('')||labels.has('待分层')||labels.size!==list.length)return notice('请填写不同的层名，并避开“待分层”。','error');
    busy=true;
    try{
      const settings=await apiStore().getSettings();
      const honorShelves={...settings.honorShelves,[tab]:list};
      App.state.settings=await apiStore().saveSettings({honorShelves});
      opened='';
      close();draw();
      notice('分层已保存','ok');
    }catch(e){notice(e.message,'error');}
    finally{busy=false;}
  }
  document.addEventListener('DOMContentLoaded',()=>{
    const wall=$('honorWall');
    wall.addEventListener('input',e=>{
      if(e.target.matches('.ps-filter'))filterSheet(e.target);
    });
    wall.addEventListener('click',event=>{
      const el=event.target.closest('[data-hw]');
      if(!el||busy)return;
      const {hw,id,tier}=el.dataset;
      switch(hw){
        case 'tab': tab=el.dataset.tab;opened='';draw();wall.querySelector('[aria-pressed=true]').focus({preventScroll:true});break;
        case 'add': return add(null,tier);
        case 'archive': return feed();
        case 'view': return feed(id);
        case 'pipeline':{
          const section=wall.querySelector('.hl-panel');
          section?.scrollIntoView({block:'start'});
          section?.querySelector('button')?.focus({preventScroll:true});
          break;
        }
        case 'submission': return window.HonorLinks?.openSubmission(id,'plan').catch(e=>notice(e.message,'error'));
        case 'config': return config();
        case 'clear-filter':{
          const input=wall.querySelector('.ps-filter');
          input.value='';filterSheet(input);input.focus();break;
        }
        case 'tier':{
          const returnToStairs=el.closest('.ps-sheet');
          opened=opened===tier?'':tier;draw();
          wall.querySelector('button[aria-expanded][data-tier="'+tier+'"]')?.focus({preventScroll:true});
          if(returnToStairs)wall.scrollIntoView({block:'start'});
          else reveal();
          break;
        }
        case 'preset': return startPreset(el.dataset.preset);
        case 'newgoal': return goalEditor({wallTier:tier||'pending',phase:tier===levels(tab)[0].id?'higher':'next'},tab==='paper'?'new':'');
        case 'goal': return goalEditor(findRow(id,true));
      }
    });
    wall.onchange=e=>{
      const el=e.target.closest('[data-move]');
      if(el)move(el.dataset.move,el.dataset.kind==='goal',el.value);
    };
    wall.addEventListener('dragstart',e=>{
      const item=e.target.closest('[draggable=true]');
      if(!item)return;
      moving={id:item.dataset.id,goal:item.dataset.kind==='goal'};
      e.dataTransfer.setData('application/x-honor-row',moving.id);
      e.dataTransfer.effectAllowed='move';
    });
    function clearDrop(){wall.querySelectorAll('.pw-target').forEach(e=>e.classList.remove('pw-target'));}
    wall.ondragover=e=>{
      const layer=e.target.closest('[data-drop]');
      if(!moving||!layer)return;
      e.preventDefault();
      e.dataTransfer.dropEffect='move';
      if(!layer.classList.contains('pw-target')){clearDrop();layer.classList.add('pw-target');}
    };
    wall.ondragleave=e=>{if(!e.target.closest('[data-drop]')?.contains(e.relatedTarget))clearDrop();};
    wall.ondrop=e=>{
      const layer=e.target.closest('[data-drop]');
      if(!moving||!layer)return;
      e.preventDefault();clearDrop();
      move(moving.id,moving.goal,layer.dataset.drop);
      moving=null;
    };
    wall.ondragend=()=>{moving=null;clearDrop();};
    $('hcRows').onclick=e=>{
      const btn=e.target.closest('[data-change]');
      if(!btn||btn.disabled)return;
      const list=readFloors(),i=[...$('hcRows').children].indexOf(btn.parentElement),d=Number(btn.dataset.change);
      if(!d)list.splice(i,1);
      else [list[i],list[i+d]]=[list[i+d],list[i]];
      listFloors(list);
    };
    $('hcAdd').onclick=()=>{
      const list=readFloors();
      listFloors([...list,{id:'tier-'+crypto.randomUUID(),label:''}]);
      $('hcRows').lastElementChild.querySelector('input').focus();
    };
    $('hcDefault').onclick=()=>listFloors(levels(tab,true));
    $('hcSave').onclick=saveLevels;
    $('honorClose').onclick=requestClose;
    $('honorDialog').addEventListener('cancel',e=>{e.preventDefault();requestClose();});
    $('honorGoalForm').onsubmit=commitGoal;
    $('achType').onchange=()=>recordFields('','');
    goalEvents();
  });
  return {draw,close,requestClose,notice,compose,feed,paperCover,afterSave,focusRow,goalNote};
})();
