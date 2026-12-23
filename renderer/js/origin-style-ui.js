'use strict';
(()=>{
 const domain='originStyles',draftKey='rw.origin.style.v1';
 const tabs=[['type','字体字号'],['axes','轴线刻度'],['data','曲线与误差棒'],['size','画布与图层']];
 const families=[['','保留原字体']];
 const fields=[['tick','刻度数字'],['label','轴标题'],['legend','图例'],['tag','子图题号']];
 const pick=(key,label,choices)=>`<select id="os-${key}" aria-label="${label}" data-key="${key}">${choices.map(item=>Array.isArray(item)?`<option value="${item[0]}">${item[1]}</option>`:`<option>${item}</option>`).join('')}</select>`;
 const box=(key,label)=>`<label class="os-toggle"><input id="os-${key}" data-key="${key}" type="checkbox">${label}</label>`;
 function num(k,label,step=0.1,empty='保留'){
   const [title,min,max]=OriginStyle.limits[k];
   const input=`<input data-key="${k}" aria-label="${title}" id="os-${k}" type="number" inputmode="decimal" min="${min}" max="${max}" step="${step}" placeholder="${empty}">`;
   return label?`<label>${label}${input}</label>`:input;
 }
 function panel(){
   const fontOpts=[['','跟随统一字体'],['keep','保留原字体'],...OriginStyle.fonts];
   return `<div class="os-row os-preset">
      <select id="osPreset" aria-label="选择预设或已存样式"></select>
      <input type="text" id="osName" placeholder="输入样式名称" aria-label="样式名称" maxlength="64">
      <button id="osSave">保存样式</button><button id="osRemove" class="fg-danger">删除</button>
      <button id="osReset">恢复默认</button>
    </div>
    <div class="os-card os-target">
      <div class="os-row">
        <b>修改范围</b>${pick('scope','修改范围',[['active','Origin 当前图层'],['all','当前图页的全部二维层'],['pick','指定图层编号']])}
        <input type="text" id="os-layers" data-key="layers" aria-label="图层编号" placeholder="如 1,3-5" maxlength="400" hidden>
        <button id="osFromGroup" title="使用自由组图中选中的层编号">取组图选中层</button>
        <span class="os-gap"></span>${box('duplicate','先复制图窗')}${box('fixed','固定缩放因子为 1')}
        <div class="os-actions">
          <button id="osInspect" title="只读取图名和图层，应用前无需检测">检测图窗</button>
          <button class="fg-main" id="osApply"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3.7a1 1 0 0 1 1.52-.85l10 6.3a1 1 0 0 1 0 1.7l-10 6.3A1 1 0 0 1 5 16.3Z"/></svg><span>一键应用到 Origin</span></button>
        </div>
      </div>
      <div id="osInfo" role="status" aria-live="polite"></div>
    </div>
    <div id="osBody">
      <div id="osSettings" class="os-card">
        <nav class="os-tabs" aria-label="调整项目">${tabs.map(([v,t])=>`<button data-tab="${v}">${t}</button>`).join('')}</nav>
        <div class="os-pad">
          <div class="os-row os-axes" id="osAxisOption"><b>轴范围</b>${pick('axes','轴范围',[['xy','下 X 轴与左 Y 轴'],['all','四边坐标轴'],['x','仅下 X 轴'],['y','仅左 Y 轴'],['opposite','上 X 轴与右 Y 轴'],['x2','仅上 X 轴'],['y2','仅右 Y 轴']])}</div>
          <div data-pane="type">
            <div class="os-row os-legend">${box('text','修改字体和字号')}<span>字号单位 pt</span></div>
            <fieldset data-en="text">
              <label class="os-wide">统一字体${pick('font','统一字体',[...families,...OriginStyle.fonts])}</label>
              <div class="os-fonts">
                ${fields.map(([k,t])=>`<span>${t}</span>${pick(k+'Font',t+'字体',fontOpts)}${num(k+'Size','',.5)}`).join('')}
              </div>
              <label class="os-wide">刻度字重${pick('axisBold','刻度字重',[['','保留原字重'],['1','加粗'],['0','常规']])}</label>
            </fieldset>
            <p>字号留空时保持原值。子图题号只作用于已有的 plabel 对象。原标题、图例文字和数据保持不变。</p>
          </div>
          <div data-pane="axes" hidden>
            <div class="os-row os-legend">${box('lines','修改轴线与刻度')}<span>粗细和长度均为 pt</span></div>
            <fieldset data-en="lines"><div class="os-grid">
              ${num('axisWidth','坐标轴线宽')}<label>刻度方向${pick('direction','刻度方向',[['','保留原方向'],['5','朝内'],['10','朝外'],['15','双向'],['0','不显示刻度线']])}</label>
              ${num('tickWidth','主刻度线宽')}${num('minorWidth','次刻度线宽')}
              ${num('tickLength','主刻度长度',.5)}${num('minorLength','次刻度长度',.5)}
              ${num('gridWidth','主网格线宽')}${num('minorGrid','次网格线宽')}
            </div></fieldset>
            <p>网格线只改粗细，保留原来的显示状态。除非选择新方向，原有刻度方向保持不变。</p>
          </div>
          <div data-pane="data" hidden>
            <div class="os-row os-legend">${box('plots','修改数据线条')}<span>未填写的项目保持原样</span></div>
            <fieldset data-en="plots"><div class="os-grid">
              ${num('lineWidth','曲线线宽 (pt)')}${num('symbolSize','数据点大小 (pt)',.5)}
              ${num('errorWidth','误差棒线宽 (pt)')}${num('errorCap','误差棒端帽宽度 (pt)',.5)}
              ${num('symbolEdge','符号边宽 (半径 %)',1)}
            </div>
            <div class="os-opt">${box('independent','组内独立编辑')}</div></fieldset>
            <p>适用于普通折线、散点、点线及 X / Y 误差棒。符号边宽按默认的随点大小缩放模式计算。独立编辑可统一组内样式，并会取消原来的递增规则。</p>
          </div>
          <div data-pane="size" hidden>
            <div class="os-row os-legend">${box('usePage','调整整页画布 · cm')}<button id="osUsePage">取组图画布</button></div>
            <fieldset data-en="usePage"><div class="os-grid">${num('pageW','画布宽度',.1,'必填')}${num('pageH','画布高度',.1,'必填')}</div></fieldset>
            <div class="os-row os-legend os-border">${box('useBox','调整单个图层框 · cm')}<button id="osUseBox">取选中层位置</button></div>
            <fieldset data-en="useBox"><div class="os-grid">
              ${num('boxW','轴框宽度')}${num('boxH','轴框高度')}${num('boxL','距画布左侧')}${num('boxT','距画布顶部')}
            </div></fieldset>
            <p>画布对应整张 Origin 图页。轴框按坐标轴边缘计，不含轴标题。要改多层拼排，请用“自由组图”。</p>
          </div>
        </div>
      </div>
      <div id="osRight">
        <div class="os-card os-look">
          <div class="os-row"><b>样式示意</b><span id="osSize"></span><div class="os-actions"><button id="osShow">查看代码</button><button id="osCopy">复制 LabTalk</button></div></div>
          <div id="osIllustration" aria-label="使用示例数据的样式示意图"></div>
          <textarea id="osScript" spellcheck="false" readonly hidden aria-label="生成的 LabTalk 脚本"></textarea>
          <div id="osNotes"></div>
        </div>
        <div class="os-card os-guide">
          <b>修改已打开的图</b>
          <ol>
            <li>在 Origin 中点选目标二维图和图层。</li>
            <li>回到这里，选好样式，点“一键应用到 Origin”。</li>
            <li><span id="osGuideEnd"></span>核对效果后在 Origin 保存工程。</li>
          </ol>
          <small>“检测图窗”可查看当前图名和层数。应用时会重新读取当前图窗。若同时打开了多个 Origin 程序，可用“复制 LabTalk”手动执行。</small>
        </div>
      </div>
    </div>`;
 }
 // A physical-size example, independent of the user's actual graph and data.
 function illustrate(el,o){
   const val=(flag,k,normal)=>o[flag]&&o[k]!==''?o[k]:normal;
   const pt=72/2.54;
   const w=o.usePage?o.pageW:8.5,h=o.usePage?o.pageH:6;
   const W=w*pt,H=h*pt;
   if(W<55||H<55||W/H>5||W/H<.25){el.textContent='此比例不便预览，仍可复制脚本。';return;}
   const f=(k)=>!o.text||o[k]==='keep'?'Arial':o[k]||o.font||'Arial';
   const tw=val('text','tickSize',8),lw=val('text','labelSize',9),leg=val('text','legendSize',8),tag=val('text','tagSize',9);
   const ax=val('lines','axisWidth',.8),line=val('plots','lineWidth',1.2),sy=val('plots','symbolSize',4);
   const left=val('useBox','boxL',Math.max(w*.15,(tw*2.5+lw+5)/pt))*pt;
   const top=val('useBox','boxT',h*.1)*pt;
   const right=left+val('useBox','boxW',(W-left-W*.055)/pt)*pt,bottom=top+val('useBox','boxH',(H-top-Math.max(h*.19*pt,tw+lw+10))/pt)*pt;
   if(right-left<20||bottom-top<20||right>W+.01||bottom>H+.01){
     el.textContent='当前轴框不适合示例画布，请在 Origin 图窗副本中核对。';return;
   }
   const x=n=>left+n*(right-left),y=n=>bottom-n*(bottom-top);
   const ink='#243445';
   const svg=[`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" aria-label="样式预览"><rect width="100%" height="100%" fill="white"/>`];
   const stroke=(x1,y1,x2,y2,d,c=ink)=>svg.push(`<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${c}" stroke-width="${d}"/>`);
   const label=(s,a,b,size,font,anchor='middle',rot=false,bold=false)=>svg.push(`<text x="${a}" y="${b}" text-anchor="${anchor}" font-size="${size}" font-family="${f(font)},sans-serif" fill="${ink}" font-weight="${bold?700:400}" ${rot?'transform="rotate(-90 '+a+' '+b+')"':''}>${s}</text>`);
   const tick=(a,b,hor,i)=>{
     const minor=!!(i%2),d=minor?val('lines','minorWidth',.45):val('lines','tickWidth',.8);
     const len=minor?val('lines','minorLength',2):val('lines','tickLength',4);
     const grid=minor?val('lines','minorGrid',0):val('lines','gridWidth',0);
     if(grid)stroke(a,b,hor?a:right,hor?top:b,grid,'#d8e1eb');
     const dir=val('lines','direction','5'),end=['5','15'].includes(dir)?len:0,start=['10','15'].includes(dir)?len:0;
     if(dir!=='0')stroke(hor?a:a-start,hor?b+start:b,hor?a:a+end,hor?b-end:b,d);
     if(!minor)label(hor?i:i*10,hor?a:a-4-start,hor?b+tw+3+start:b+tw*.34,tw,'tickFont',hor?'middle':'end',false,val('text','axisBold','')==='1');
   };
   for(let i=0;i<=10;i++){tick(x(i/10),bottom,true,i);tick(left,y(i/10),false,i);}
   svg.push(`<rect x="${left}" y="${top}" width="${right-left}" height="${bottom-top}" fill="none" stroke="${ink}" stroke-width="${ax}"/>`);
   label('Time (s)',x(.5),H-3,lw,'labelFont');
   label('Signal (%)',lw+1,y(.5),lw,'labelFont','middle',true);
   label('(a)',3,tag+1,tag,'tagFont','start');
   const series=[[8,14,28,48,62,75,81,86,88],[4,10,16,25,38,48,53,57,60]];
   series.forEach((v,j)=>{
     const color=j?'#c95c3d':'#215fa4';
     const coords=v.map((s,i)=>[x((i+1)/10),y(s/100)]);
     svg.push(`<polyline points="${coords.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="${line}"/>`);
     const marker=(a,b)=>svg.push(j?`<rect x="${a-sy/2}" y="${b-sy/2}" width="${sy}" height="${sy}" fill="${color}"/>`:`<circle cx="${a}" cy="${b}" r="${sy/2}" fill="white" stroke="${color}" stroke-width="${sy*val('plots','symbolEdge',30)/200}"/>`);
     for(const [a,b] of coords){
       if(o.plots&&(o.errorWidth!==''||o.errorCap!=='')){
         const wd=val('plots','errorWidth',.6),r=val('plots','errorCap',4)/2;
         stroke(a,b-5,a,b+5,wd,color);
         for(const t of [b-5,b+5])stroke(a-r,t,a+r,t,wd,color);
       }
       marker(a,b);
     }
     const ly=top+7+leg*(.65+j*1.55);
     stroke(left+9,ly,left+26,ly,line,color);marker(left+17.5,ly);
     label(j?'Group B':'Group A',left+30,ly+leg*.32,leg,'legendFont','start');
   });
   el.style.setProperty('--preview-ratio',String(W/H));el.innerHTML=svg.join('')+'</svg>';
 }
 async function install(root,layout){
   const $=id=>root.getElementById(id),el=$('originStylePanel'),api=window.api.store,lib=window.OriginStyle;
   const css=document.createElement('link');css.rel='stylesheet';css.href='css/origin-style.css';root.append(css);
   el.innerHTML=panel();
   const controls=[...el.querySelectorAll('[data-key]')];
   const builtins=[
     ['常用样式',{}],['单栏图 · 8.5 × 6 cm',{usePage:true,font:'Times New Roman',tickSize:8,labelSize:9,legendSize:8,lineWidth:1.2}],
     ['双栏图 · 17.5 × 11 cm',{usePage:true,pageW:17.5,pageH:11,tickSize:9,labelSize:10,legendSize:9,tagSize:12,lineWidth:1.5}],
     ['只改文字',{fixed:false,lines:false,plots:false}],['只改线宽',{fixed:false,text:false}],['只改画布',{text:false,lines:false,plots:false,usePage:true}]
   ];
   let records=[],savedId='',result=null,flash,copying=false,connecting=false;
   const opt=k=>$('os-'+k);
   const values=()=>Object.fromEntries(controls.map(f=>[f.dataset.key,f.type==='checkbox'?f.checked:f.value]));
   function hydrate(obj){
     const v={...lib.initial,...obj};
     for(const f of controls){
       const k=f.dataset.key;
       if(f.type==='checkbox')f.checked=v[k]===true;
       else {f.value=String(v[k]??'');if(f.tagName==='SELECT'&&f.selectedIndex<0)f.value=lib.initial[k];}
     }
   }
   const say=(str,error=false,success=false)=>{
     $('osInfo').textContent=str;$('osInfo').classList.toggle('os-error',error);
     $('osInfo').classList.toggle('os-done',success);
   };
   function summary(){
     if(!result)return;
     say((result.settings.duplicate?'图窗副本':'直接修改原图')+'　·　'+result.scope+'　·　'+result.summary.join('、'));
   }
   function notice(str){
     clearTimeout(flash);say(str);flash=setTimeout(summary,3400);
   }
   function sync(store=false){
     clearTimeout(flash);result=null;
     const v=values();opt('layers').hidden=v.scope!=='pick';
     for(const set of el.querySelectorAll('[data-en]'))set.disabled=!v[set.dataset.en];
     $('osRemove').disabled=!savedId;
     $('osGuideEnd').textContent=v.duplicate?'每次应用都会新建图窗副本。':'已关闭复制，将直接修改原图。';
     try{
       const bad=controls.find(f=>f.validity?.badInput&&!f.matches(':disabled'));
       if(bad)throw Error('请检查'+bad.getAttribute('aria-label')+'的数值。');
       result=lib.build(v);
       $('osScript').value=result.code;
       $('osNotes').textContent=result.notes.join(' ')||'预览用示例曲线展示字体和线条，原图中的文字、颜色和数据会保留。';
       $('osNotes').classList.toggle('os-caution',result.notes.length>0);
       $('osSize').textContent=v.usePage?result.settings.pageW+' × '+result.settings.pageH+' cm':'8.5 × 6 cm';
       $('osSize').classList.toggle('os-demo',!v.usePage);
       illustrate($('osIllustration'),result.settings);summary();
       if(store)try{
         localStorage.setItem(draftKey,JSON.stringify({...v,duplicate:true}));
         window.DataCare?.flush().catch(()=>{});
       }catch{notice('脚本已生成。未能记住本次设置，请保存样式。');}
     }catch(err){
       result=null;say(err.message,true);$('osScript').value='';$('osSize').textContent='';$('osSize').classList.remove('os-demo');$('osIllustration').textContent='请先检查所选参数';$('osNotes').textContent='';
     }
     $('osCopy').disabled=!result;$('osSave').disabled=!result;
     $('osApply').disabled=connecting||!result;
     $('osApply').classList.toggle('os-original',!v.duplicate);
     if(!connecting)$('osApply').querySelector('span').textContent=v.duplicate?'一键应用到 Origin':'直接修改原图';
   }
   function tab(name){
     for(const btn of el.querySelectorAll('[data-tab]'))btn.setAttribute('aria-pressed',String(btn.dataset.tab===name));
     for(const pane of el.querySelectorAll('[data-pane]'))pane.hidden=pane.dataset.pane!==name;
     $('osAxisOption').hidden=!['type','axes'].includes(name);
   }
   function toggleCode(visible){
     $('osIllustration').hidden=visible;$('osScript').hidden=!visible;
     $('osShow').textContent=visible?'查看示意':'查看代码';
     $('osShow').closest('.os-row').querySelector('b').textContent=visible?'LabTalk 脚本':'样式示意';
   }
   async function refresh(){
     try{
       records=await api.list(domain);
       const sel=$('osPreset'),old=sel.value;
       sel.replaceChildren(new Option('选用样式…',''),...builtins.map(([name],i)=>new Option(name,'preset-'+i)),...records.map(r=>new Option('我的 · '+r.name,r.id)));
       if(savedId&&!records.some(r=>r.id===savedId))savedId='';
       sel.value=savedId||old||'';
       if(sel.selectedIndex<0)sel.value='';
       $('osRemove').disabled=!savedId;
     }catch(err){App.toast('读取 Origin 样式失败。'+err.message,'error');}
   }
   function detach(){savedId='';$('osName').value='';$('osPreset').value='';}
   function useLayers(indexes){
     if(!indexes?.length)throw Error('请先选择组图中的图层。');
     opt('scope').value='pick';opt('layers').value=indexes.map(i=>i+1).join(',');
     if(indexes.length>1)opt('useBox').checked=false;
     opt('duplicate').checked=true;
     sync(true);
   }
   function usePlot(o){
     const axes={lineWidth:['line','both'].includes(o.kind)?o.lineWidth:'',symbolSize:['both','scatter'].includes(o.kind)?o.markerSize:''};
     detach();hydrate({usePage:true,pageW:o.width,pageH:o.height,font:o.font,tickFont:o.tickFont,tickSize:o.tickSize,labelFont:o.labelFont,labelSize:o.labelSize,legendFont:o.legendFont,legendSize:o.legendSize,axisWidth:o.axisWidth,...axes,direction:o.ticks==='in'?'5':'10',gridWidth:'',minorGrid:'',tickWidth:'',minorWidth:'',tagSize:'',tagFont:'keep'});
     tab('type');sync(true);
   }
   for(const btn of el.querySelectorAll('[data-tab]'))btn.onclick=()=>tab(btn.dataset.tab);
   for(const f of controls)f.oninput=()=>sync(true);
   $('osShow').onclick=()=>toggleCode($('osScript').hidden);
   $('osReset').onclick=()=>{detach();hydrate({});tab('type');toggleCode(false);sync(true);};
   $('osPreset').onchange=()=>{
     const val=$('osPreset').value,rec=records.find(r=>r.id===val);
     if(!val){detach();sync();return;}
     const opts=rec?rec.options:builtins[Number(val.slice(7))][1];
     savedId=rec?.id||'';$('osName').value=rec?.name||'';
     hydrate({...opts,duplicate:true});sync(true);
     tab(opts.usePage||opts.useBox?'size':opts.text===false?'axes':'type');
   };
   $('osSave').onclick=async()=>{
     const name=$('osName').value.trim();
     if(!name){$('osName').focus();say('请先输入样式名称。',true);return;}
     sync();if(!result)return;
     const rec=records.find(r=>r.name===name);
     if(rec&&!confirm('覆盖已保存的样式“'+name+'”？'))return;
     $('osSave').disabled=true;
     try{
       const body={name,options:{...result.settings,duplicate:true}};
       const item=rec?await api.update(domain,rec.id,body,{updatedAt:rec.updatedAt??null}):await api.create(domain,body);
       if(!item)throw Error('样式已被移除，请刷新后重试。');
       savedId=item.id;await refresh();notice('已保存“'+name+'”。下次加载时默认先复制图窗。');
     }catch(e){say(e.message,true);}finally{$('osSave').disabled=!result;}
   };
   $('osRemove').onclick=async()=>{
     const item=records.find(r=>r.id===savedId);
     if(!item||!confirm('将样式“'+item.name+'”移入回收站？当前参数继续保留。'))return;
     try{await api.remove(domain,item.id,{updatedAt:item.updatedAt??null});detach();await refresh();notice('已移入回收站，当前参数已保留。');}
     catch(e){say(e.message,true);}
   };
   $('osFromGroup').onclick=()=>{
     const l=layout();
     if(!l.valid)return say('请先核对自由组图里的排版。',true);
     useLayers(l.selection);
   };
   $('osUsePage').onclick=()=>{
     const l=layout();
     if(!l.valid)return say('请先核对自由组图里的排版。',true);
     opt('usePage').checked=true;opt('pageW').value=Number(l.cw.toFixed(4));opt('pageH').value=Number(l.ch.toFixed(4));sync(true);
   };
   $('osUseBox').onclick=()=>{
     const l=layout(),r=l.boxes[l.index];
     if(!l.valid||!r||l.selection.length!==1)return say('请在自由组图中只选择一个图层。',true);
     opt('useBox').checked=true;['boxL','boxT','boxW','boxH'].forEach((k,i)=>opt(k).value=Number(r[i].toFixed(4)));
     useLayers([l.index]);
   };
   async function connect(inspect){
     if(connecting)return;
     clearTimeout(flash);
     const bridge=window.api.originStyle;
     if(!bridge?.apply)return say('请从托盘退出并重启 Windows 工作台，或使用“复制 LabTalk”。',true);
     if(!inspect){
       sync();if(!result)return;
       if(!result.settings.duplicate&&!confirm('将直接修改 Origin 当前图窗的'+result.scope+'。'+(result.settings.usePage?'画布尺寸会影响整页。':'')+'\n不会自动保存工程。确定直接修改原图？'))return;
     }
     const sent=result;
     connecting=true;
     $('osApply').disabled=$('osInspect').disabled=true;
     const label=$('osApply').querySelector('span');
     if(!inspect)label.textContent='正在应用…';
     const areas=[el.querySelector('.os-preset'),el.querySelector('.os-target .os-row'),$('osBody')];
     for(const area of areas)area.inert=true;
     say(inspect?'正在检测当前图窗…':'正在连接 Origin，请暂时不要切换图窗…');
     try{
       const reply=await (inspect?bridge.inspect():bridge.apply(sent.settings));
       if(!reply?.ok)return say(reply?.error||'未收到 Origin 的执行结果，请先核对图窗。',true);
       if(inspect)return say('当前图窗 '+reply.source+'　·　选中第 '+reply.layer+' 层，共 '+reply.layers+' 层。应用时会重新检测。',false,true);
       const title=sent.settings.duplicate?'已生成副本 '+reply.target+'，原图 '+reply.source+' 保留':'已修改原图 '+reply.target;
       const scope=reply.pageOnly?'整页画布':sent.settings.scope==='active'?'第 '+reply.layer+' 层':reply.count+' 个二维图层';
       say(title+'　·　'+scope+'　·　'+(reply.warning||'请在 Origin 核对后保存工程。'),false,!reply.warning);
     }catch{say('工作台未收到执行结果。请先核对 Origin 图窗，再决定是否重试。',true);}
     finally{
       connecting=false;
       for(const area of areas)area.inert=false;
       $('osInspect').disabled=false;$('osApply').disabled=!result;
       label.textContent=opt('duplicate').checked?'一键应用到 Origin':'直接修改原图';
     }
   }
   $('osApply').onclick=()=>connect(false);
   $('osInspect').onclick=()=>connect(true);
   $('osCopy').onclick=async()=>{
     if(copying)return;
     sync();if(!result)return;
     if(!result.settings.duplicate&&!confirm('这段脚本会直接修改原图，请确认已保留副本。继续复制？'))return;
     copying=true;
     try{await navigator.clipboard.writeText(result.code);notice('已复制。在 Origin 中激活图窗，打开脚本窗口，粘贴后选中整段按 Enter。');}
     catch{toggleCode(true);$('osScript').select();notice('已选中整段代码，请按 Ctrl+C 复制。');}
     finally{copying=false;}
   };
   let last={};
   try{last=JSON.parse(localStorage.getItem(draftKey)||'{}');lib.build(last);}catch{last={};}
   hydrate({...last,duplicate:true});tab('type');sync();await refresh();
   return {sync:()=>sync(),usePlot,useLayers,refresh};
 }
 window.OriginStyleUI={install};
})();
