'use strict';
(()=>{
 const demo='时间 (min)\t样品 A\t样品 B\n0\t5\t4\n2\t17\t11\n4\t32\t19\n6\t46\t30\n8\t57\t41\n10\t63\t48\n12\t67\t53\n14\t69\t55\n16\t70\t56';
 const colors=['#185f9c','#cf583c','#148475','#8267a8','#ce8821','#9c4a7a','#4c687d','#77a63e','#167fa4','#ac4847','#634c94','#31383e'];
 const defaults={kind:'both',width:8.5,height:6,font:'Arial',fontCN:'宋体',tickFont:'',labelFont:'',legendFont:'',tickSize:8,labelSize:9,legendSize:8,titleSize:10,bold:false,lineWidth:1.25,axisWidth:0.75,markerSize:4,x:'时间 (min)',y:'响应 (%)',title:'',grid:false,legend:'tl',frame:true,ticks:'in',xmin:'',xmax:'',ymin:'',ymax:''};
 const fonts=['Arial','Times New Roman','Calibri','Cambria','Georgia','Verdana','Tahoma','Segoe UI','Consolas','宋体','微软雅黑','黑体','楷体','仿宋'];
 const select=(k,label,choices)=>`<label>${label}<select id="fg-${k}">${choices.map(opt=>Array.isArray(opt)?`<option value="${opt[0]}">${opt[1]}</option>`:`<option>${opt}</option>`).join('')}</select></label>`;
 const num=(key,text,min=3,max=60,step=.5)=>`<label>${text}<input type="number" required id="fg-${key}" min="${min}" max="${max}" step="${step}"></label>`;
 const check=(k,t)=>`<label><input type="checkbox" id="fg-${k}">${t}</label>`;
 const field=(k,t,h='')=>`<label>${t}<input type="text" maxlength="100" id="fg-${k}" placeholder="${h}"></label>`;
 const axisInputs=()=>['xmin','xmax','ymin','ymax'].map((k,i)=>`<label>${['X 最小','X 最大','Y 最小','Y 最大'][i]}<input type="number" step="any" id="fg-${k}" placeholder="自动"></label>`).join('');
 const exportOptions=k=>`<select id="${k}Format" aria-label="导出格式"><option value="svg">SVG 矢量图</option><option value="300">PNG · 300 dpi</option><option value="600">PNG · 600 dpi</option><option value="1200">PNG · 1200 dpi</option></select>`;
 const panel=`
 <div class="fig-row fig-lib">
  <select id="fgLibrary" aria-label="我的单图"></select><button id="fgNew">新建</button>
  <input id="fgName" maxlength="64" aria-label="单图名称" placeholder="单图名称">
  <button id="fgSave" class="fg-main">保存单图</button><button id="fgCopy">另存副本</button><button id="fgTrash" class="fg-danger">删除</button>
 </div>
 <div id="fgEditor">
  <div id="fgLeft">
   <div class="fg-card">
    <div class="fig-row fg-kinds" aria-label="图形类型">
     <button data-kind="line"><svg viewBox="0 0 24 20"><path d="M2 16L9 6l6 5 7-9"/></svg>折线</button>
     <button data-kind="scatter"><svg viewBox="0 0 24 20"><path stroke-width="4" d="M4 15h0M12 10h0M9 4h0M19 5h0M18 14h0"/></svg>散点</button>
     <button data-kind="both"><svg viewBox="0 0 24 20"><path d="M3 16L9 6l6 5 6-8"/><path stroke-width="4" d="M3 16h0M9 6h0M15 11h0M21 3h0"/></svg>点线</button>
     <button data-kind="bar"><svg viewBox="0 0 24 20"><path stroke-width="4" stroke-linecap="butt" d="M5 18V8M12 18V3M19 18V6"/></svg>柱形</button>
     <span id="fgScale"></span>
    </div>
    <div id="fgPreview" aria-label="单图预览"></div>
    <div id="fgWarn" role="status"></div>
    <div class="fig-row fg-output">${exportOptions('fg')}<button id="fgExport">导出单图</button><button id="fgPlace" class="fg-main">保存并放入组图</button></div>
    <div class="fig-row fg-origin"><button id="fgOrigin">带入“修改子图”</button><small>将字号、字体、线宽及尺寸应用到已打开的 Origin 图。</small></div>

   </div>
   <div class="fg-card" id="fgTable">
    <div class="fig-row"><strong>数据</strong><span id="fgCount"></span><button id="fgImport">导入 CSV / TXT</button><button id="fgDemo">示例</button><button id="fgClear">清空</button></div>
    <input id="fgFile" type="file" accept=".csv,.txt,.tsv" hidden>
    <textarea id="fgData" rows="6" spellcheck="false" aria-label="作图数据" placeholder="从 Excel 复制粘贴，首列 X，其余列 Y，可含一行表头"></textarea>
    <div class="fig-row"><small>首列为 X，其余为 Y。首行可写系列名称。</small><button id="fgHeaders">用表头命名轴</button></div>
   </div>
  </div>
  <div id="fgSettings" class="fg-card">
    <div class="fig-row fg-jump"><button id="fgCanvas">画布</button><button id="fgText">字体</button><button id="fgLine">线宽</button><button id="fgAxis">坐标轴</button><button id="fgReset">重置样式</button></div>
   <div class="fg-section">
    <div class="fig-row"><b>画布尺寸 · cm</b><button id="fgFit">取当前层尺寸</button></div>
    <div class="fg-2">${num('width','宽度',2,60,.1)}${num('height','高度',2,60,.1)}</div>
    <div class="fg-2">${field('x','X 轴标题')}${field('y','Y 轴标题')}</div>
    ${field('title','图标题','可留空')}
   </div>
   <div class="fg-section">
    <b>字体与字号 · pt</b>
    <div class="fg-2">${select('font','默认字体',fonts)}${select('fontCN','中文字体',fonts.slice(-5))}</div>
    ${[['tick','刻度'],['label','轴标题'],['legend','图例']].map(([key,t])=>`<div class="fg-font"><span>${t}</span>${select(key+'Font','',[['','跟随默认'],...fonts])}${num(key+'Size','')}</div>`).join('')}
    <div class="fg-2">${num('titleSize','图标题字号')}<div class="fg-check">${check('bold','文字加粗')}</div></div>
   </div>
   <div class="fg-section">
    <b>线条与数据点 · pt</b>
    <div class="fg-3">${num('lineWidth','曲线线宽',.1,10,.05)}${num('axisWidth','坐标轴线宽',.1,10,.05)}${num('markerSize','点大小',.5,20,.5)}</div>
    <div id="fgColors"></div>
   </div>
   <div class="fg-section">
    <b>坐标轴与图例</b>
    <div class="fg-2">${select('legend','图例位置',[['tl','左上'],['tr','右上'],['bl','左下'],['br','右下'],['none','不显示']])}${select('ticks','刻度方向',[['in','朝内'],['out','朝外']])}</div>
    <div class="fg-check">${check('frame','四周边框')}${check('grid','网格线')}</div>
    <details><summary>设置坐标范围</summary><div class="fg-2">${axisInputs()}</div></details>
   </div>
  </div>
 </div>`;
 const pt=72/2.54;
 const msg=e=>String(e?.message||e).replace(/^Error invoking remote method '[^']+': (Error: )?/,'');
 async function install(root,layout,bind){
   const $=id=>root.getElementById(id),field=k=>$('fg-'+k);
   const wrap=root.querySelector('.wrap'),head=wrap.querySelector('h1');
   const link=document.createElement('link');link.rel='stylesheet';link.href='css/figure-studio.css';root.append(link);
   const top=document.createElement('header');top.id='figHead';
   top.innerHTML=`<div><h1>Origin 组图</h1><small>2024</small></div><nav><button id="fgStyleTab">修改子图</button><button id="fgGroupTab">自由组图</button><button id="fgSingleTab">数据作图</button></nav><button id="fgBin">回收站</button>`;
   head.replaceWith(top);
   const group=document.createElement('div');group.id='fgGroup';
   while(top.nextSibling)group.append(top.nextSibling);
   const studio=document.createElement('div');studio.id='singleStudio';studio.hidden=true;studio.innerHTML=panel;
   const stylePanel=document.createElement('div');stylePanel.id='originStylePanel';stylePanel.hidden=true;
   wrap.append(group,studio,stylePanel);
   const styles=await window.OriginStyleUI.install(root,layout);
   $('fgStyleTab').onclick=()=>switchTab('style');
   $('tools').insertAdjacentHTML('afterbegin','<button id="fgToStyle">修改选中层样式</button>');
   $('fgToStyle').onclick=()=>{
     const info=layout();
     if(!info.valid)return notify('请先检查组图排版参数。','error');
     styles.useLayers(info.selection);switchTab('style');
   };
   $('stage').insertAdjacentHTML('beforebegin',`<div class="fig-row" id="fgBar"><button class="fg-main" id="fgDraw">为本层作图</button><select id="fgSaved" aria-label="已保存的单图"></select><button id="fgPut">放入本层</button><button id="fgUnlink">移出图层</button>${exportOptions('fgGroup')}<button id="fgDownload">导出组图</button></div><div id="fgMissing" role="status"></div>`);
   $('stage').insertAdjacentHTML('afterend','<p id="fgHelp">双击图层可编辑单图。导出组图时，层框代表整张单图，按框的实际尺寸重新绘制，字号和线宽保持不变。LabTalk 排版命令只调整已有 Origin 图层。</p>');
   for(const [k,t] of [['tick','刻度'],['label','轴标题'],['legend','图例']])for(const [part,label] of [['Size','字号'],['Font','字体']])field(k+part).setAttribute('aria-label',t+label);
   const store=window.api.store,domain='figurePlots';
   let plots=[],current=null,kind='both',palette=colors.slice(),stored='',delayed,writing=false,valid=null,dirty=false;
   const byId=id=>plots.find(p=>p.id===id);
   const notify=(s,type='info')=>App.toast(s,type,type==='ok'?1800:5200);
   for(const [i,id] of ['fgCanvas','fgText','fgLine','fgAxis'].entries()){
     $(id).onclick=()=>{
       const box=$('fgSettings'),target=box.querySelectorAll('.fg-section')[i];
       if(box.scrollHeight>box.clientHeight)box.scrollTop+=target.getBoundingClientRect().top-box.getBoundingClientRect().top-box.querySelector('.fg-jump').offsetHeight-8;
       else target.scrollIntoView({block:'nearest'});
       target.querySelector('input,select')?.focus({preventScroll:true});
     };
   }
   const safe=fn=>async e=>{try{await fn(e)}catch(err){notify(msg(err),'error');}};
   function switchTab(which){
     const single=which===true,modify=which==='style';
     group.hidden=single||modify;studio.hidden=!single;stylePanel.hidden=!modify;
     $('fgStyleTab').setAttribute('aria-pressed',String(modify));
     $('fgSingleTab').setAttribute('aria-pressed',String(single));$('fgGroupTab').setAttribute('aria-pressed',String(!single&&!modify));
     if(modify)styles.sync();else if(single)preview();else paint();
     const main=document.querySelector('main.main');if(main)main.scrollTop=0;
   }
   const confirmDraft=()=>!dirty||confirm('当前单图尚未保存，确定放弃这些编辑？');
   function options(){
     const o={kind,colors:palette.slice()};
     for(const k of Object.keys(defaults)){
       if(k==='kind')continue;
       const f=field(k);
       if(f.type==='number'&&(f.validity.badInput||f.value===''&&f.required||f.value!==''&&(!Number.isFinite(f.valueAsNumber)||f.validity.rangeOverflow||f.validity.rangeUnderflow))){
         const name=f.getAttribute('aria-label')||f.parentElement.textContent.trim();
         throw Error(name+(f.min?'请填写 '+f.min+' 至 '+f.max+' 之间的数字':'请输入有效数字'));
       }
       o[k]=f.type==='checkbox'?f.checked:f.type==='number'&&f.value!==''?f.valueAsNumber:f.value.trim();
     }
     return o;
   }
   function setInputs(opts){
     for(const [k,v] of Object.entries(defaults)){
       if(k==='kind'){kind=opts[k]||v;continue;}
       const f=field(k);
       if(f.type==='checkbox')f.checked=opts[k]??v;
       else {f.value=opts[k]??v;if(f.tagName==='SELECT'&&!f.value)f.value=v;}
     }
     palette=colors.map((c,i)=>/^#[0-9a-f]{6}$/i.test(opts.colors?.[i])?opts.colors[i]:c);
   }
   function colorInputs(data){
     const names=data.names.slice(1),id=JSON.stringify(names);
     if($('fgColors').dataset.series!==id){
       $('fgColors').dataset.series=id;
       $('fgColors').replaceChildren(...names.map((name,i)=>{
         const l=document.createElement('label'),s=document.createElement('span'),input=document.createElement('input');
         s.textContent=name;s.title=name;input.type='color';input.setAttribute('aria-label',name+'颜色');
         input.oninput=()=>{palette[i]=input.value;};l.append(input,s);return l;
       }));
     }
     $('fgColors').querySelectorAll('input').forEach((f,i)=>{if(f.value!==palette[i])f.value=palette[i];});
   }
   function preview(){
     clearTimeout(delayed);valid=null;
     $('fgPreview').replaceChildren();$('fgScale').textContent='';$('fgCount').textContent='';
     for(const b of root.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',String(b.dataset.kind===kind));
     field('markerSize').disabled=!['scatter','both'].includes(kind);
     field('lineWidth').disabled=!['line','both'].includes(kind);

     try{
       const data=FigureEngine.parse($('fgData').value);colorInputs(data);
       const o=options(),result=FigureEngine.render(data,o);
       $('fgCount').textContent=data.rows.length+' 行 · '+(data.names.length-1)+' 组';
       $('fgScale').textContent=o.width+' × '+o.height+' cm';
       $('fgPreview').style.setProperty('--ratio',o.width/o.height);
       $('fgPreview').innerHTML=result.svg;
       $('fgWarn').textContent=result.warning||'';
       valid={...result,opts:o,data};
     }catch(e){$('fgWarn').textContent=msg(e);$('fgPreview').textContent='请检查下方数据或图形设置';}
     $('fgTrash').disabled=!current;$('fgCopy').disabled=!current||!valid;
     for(const key of ['fgSave','fgExport','fgOrigin','fgPlace'])$(key).disabled=!valid;
     const l=layout();
     $('fgPlace').textContent='保存并放入第 '+(l.index+1)+' 层';
     $('fgPlace').disabled=!valid||!l.valid;
     $('fgSave').textContent=current?(dirty?'保存修改':'已保存'):'保存单图';
   }
   function touch(){
     dirty=true;clearTimeout(delayed);
     delayed=setTimeout(preview,100);
   }
   function load(record,blank=false){
     current=record||null;
     setInputs(record?.opts||{...defaults,...(blank?{x:'',y:''}:{})});
     $('fgData').value=record?.text??(blank?'':demo);
     $('fgName').value=record?.name||'';
     $('fgLibrary').value=record?.id||'';
     dirty=false;preview();
   }
   function menus(){
     const picks=plots.map(r=>new Option(r.name,r.id));
     $('fgLibrary').replaceChildren(new Option('我的单图 · '+plots.length,''),...picks);
     $('fgLibrary').value=current?.id||'';
     stored=Symbol('reset');
     $('fgSaved').replaceChildren(new Option(plots.length?'选择已存单图':'暂无已存单图',''),...plots.map(r=>new Option(r.name,r.id)));
   }
   async function refresh(){
     plots=(await store.list(domain)).sort((a,b)=>String(b.updatedAt||b.createdAt).localeCompare(String(a.updatedAt||a.createdAt)));
     if(current&&!byId(current.id)){
       if(dirty){current=null;notify('原图已移入回收站，编辑内容可另存为新图。');}
       else load(null,true);
     }
     menus();paint();if(!studio.hidden)preview();
   }
   async function save(copy=false,place=false){
     if(writing)return;
     preview();
     if(!valid)throw Error($('fgWarn').textContent);
     const l=layout(),old=byId(l.ids[l.index]);
     if(place){
       checkLayer(valid.data,valid.opts,l.boxes[l.index]);
       if(old&&old.id!==current?.id&&!confirm('要替换当前层的“'+old.name+'”吗？已保存的原图仍保留在单图库中。'))return;
     }
     if(!copy&&current&&dirty&&l.ids.filter(id=>id===current.id).length>1){
       if(place)copy=true;
       else if(!confirm('这张单图在多个图层里使用。保存修改将同步更新这些图层。若只改当前层，请取消并点击“保存并放入”。'))return;
     }
     const edit=!copy&&current;
     let name=$('fgName').value.trim()||valid.opts.title||valid.data.names[1]+' · '+['折线','散点','点线','柱形'][['line','scatter','both','bar'].indexOf(kind)]+'图';
     if(!edit&&plots.some(p=>p.name===name)){
       let i=2;while(plots.some(p=>p.name===name+' ('+i+')'))i++;
       name+=' ('+i+')';
     }
     if(edit&&plots.some(p=>p.id!==current.id&&p.name===name))throw Error('单图名称已存在，请换个名称。');
     const body={name,opts:valid.opts,text:$('fgData').value};
     writing=true;studio.inert=true;
     try{
       const item=edit?await store.update(domain,current.id,body,{updatedAt:current.updatedAt??null}):await store.create(domain,body);
       if(!item)throw Error('原图已移除，请另存副本。');
       current=item;dirty=false;$('fgName').value=name;
       await refresh();
       if(place){bind(l.index,item.id);switchTab(false);}
       notify(place?'单图已保存并放入第 '+(l.index+1)+' 层':'单图已保存','ok');
     }finally{writing=false;studio.inert=false;}
   }
   function checkLayer(data,opts,box){
     if(!box)throw Error('请先选择有效图层。');
     try{return FigureEngine.render(data,{...opts,width:box[2],height:box[3]});}
     catch(e){throw Error('此图层无法容纳单图，请放大图层或减小字号。'+msg(e));}
   }
   function selection(){
     const l=layout(),id=l.ids[l.index],item=byId(id);
     $('fgDraw').textContent=item?'编辑本层单图':'为本层作图';
     $('fgUnlink').disabled=!id;
     $('fgPut').disabled=!plots.length;
     if($('fgSaved').dataset.index!==String(l.index)||stored!==id){
       $('fgSaved').value=item?.id||'';stored=id;$('fgSaved').dataset.index=l.index;
     }
   }
   function paint(){
     selection();
     const l=layout(),missing=[],issues=[];
     let present=0;
     for(const [i,box] of l.boxes.entries()){
       const node=$('paper').children[i],id=l.ids[i],plot=byId(id);
       if(!node)continue;
       node.querySelector('.fg-thumb')?.remove();node.classList.remove('fg-filled');
       node.dataset.tag=l.numbering?l.tags[i]:'';
       node.title=plot?.name||'双击为本层作图';
       if(!plot){if(id)missing.push(i+1);continue;}
       try{
         const result=checkLayer(FigureEngine.parse(plot.text),plot.opts,box);
         const thumb=document.createElement('span');thumb.className='fg-thumb';thumb.innerHTML=result.svg;
         node.append(thumb);node.classList.add('fg-filled');present++;
         if(result.warning)issues.push('第 '+(i+1)+' 层　'+result.warning);
       }catch(e){issues.push('第 '+(i+1)+' 层　'+msg(e));}
     }
     if(missing.length)issues.unshift('第 '+missing.join('、')+' 层的单图已移除，可从回收站恢复。');
     $('fgMissing').textContent=issues.slice(0,3).join('　');
     $('fgDownload').disabled=!present||!l.valid;
     $('fgDownload').textContent=present?'导出组图 ('+present+'/'+l.boxes.length+')':'导出组图';
   }
   function combined(l){
     if(!l.valid)throw Error('请先检查排版参数。');
     const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
     svg.setAttribute('width',l.cw+'cm');svg.setAttribute('height',l.ch+'cm');svg.setAttribute('viewBox',`0 0 ${l.cw*pt} ${l.ch*pt}`);
     svg.innerHTML='<rect width="100%" height="100%" fill="#ffffff"/>';
     let count=0;
     for(const [i,box] of l.boxes.entries()){
       const plot=byId(l.ids[i]);
       if(!plot){if(l.ids[i])throw Error('请先恢复第 '+(i+1)+' 层的单图或移出图层。');continue;}
       const result=checkLayer(FigureEngine.parse(plot.text),plot.opts,box);
       const sheet=new DOMParser().parseFromString(result.svg,'image/svg+xml').documentElement;
       if(sheet.localName!=='svg')throw Error('请检查第 '+(i+1)+' 层的单图。');
       for(const [j,attr] of ['x','y','width','height'].entries())sheet.setAttribute(attr,String(box[j]*pt));
       svg.append(sheet);count++;
       if(l.numbering){
         const tag=document.createElementNS(svg.namespaceURI,'text');tag.textContent=l.tags[i];
         const size=l.labelSize;
         tag.setAttribute('font-family','Arial, Microsoft YaHei, sans-serif');tag.setAttribute('font-weight','bold');
         tag.setAttribute('font-size',size);tag.setAttribute('x',Math.max(0,box[0]*pt-size*1.5));
         tag.setAttribute('y',Math.max(size,box[1]*pt+size*.35));svg.append(tag);
       }
     }
     if(!count)throw Error('请先放入单图。');
     if(count<l.boxes.length&&!confirm('只放入了 '+count+' 张单图。未放入的图层会留白，仍要导出吗？'))return;
     return new XMLSerializer().serializeToString(svg);
   }
   async function download(multi){
     const l=layout(),btn=$(multi?'fgDownload':'fgExport');
     if(!multi)preview();
     if(!multi&&!valid)return;
     const svg=multi?combined(l):valid.svg;
     if(!svg)return;
     const format=$(multi?'fgGroupFormat':'fgFormat').value;
     btn.disabled=true;
     try{
       const name=multi?$('name').value.trim()||'组图':$('fgName').value.trim()||'单图';
       const done=await FigureExport.save(svg,name,format==='svg'?'svg':'png',multi?l.cw:valid.opts.width,multi?l.ch:valid.opts.height,Number(format)||300);
       if(done)notify('已导出'+(multi?'组图':'单图'),'ok');
     }finally{btn.disabled=false;}
   }
   function openSlot(){
     const l=layout(),plot=byId(l.ids[l.index]);
     if(plot&&plot.id!==current?.id){if(!confirmDraft())return;load(plot);}
     else if(!plot&&current&&!dirty)load(null);
     switchTab(true);
   }
   $('fgDraw').onclick=openSlot;
   $('paper').addEventListener('dblclick',e=>{if(e.target.closest('[data-layer]'))openSlot();});
   $('fgGroupTab').onclick=()=>switchTab(false);
   $('fgSingleTab').onclick=()=>switchTab(true);
   $('fgBin').onclick=()=>window.RecycleBin.open('figurePlots');
   $('fgPut').onclick=safe(()=>{
     const l=layout(),entry=byId($('fgSaved').value);
     if(!entry)throw Error('请先选择已保存的单图。');
     checkLayer(FigureEngine.parse(entry.text),entry.opts,l.boxes[l.index]);
     bind(l.index,entry.id);
   });
   $('fgUnlink').onclick=safe(()=>{bind(layout().index,null);notify('已移出图层，单图仍在图库中。');});
   $('fgDownload').onclick=safe(()=>download(true));$('fgExport').onclick=safe(()=>download(false));
   $('fgLibrary').onchange=()=>{if(confirmDraft())load(byId($('fgLibrary').value),true);else $('fgLibrary').value=current?.id||'';};
   $('fgNew').onclick=()=>{if(confirmDraft()){load(null,true);$('fgData').focus();}};
   $('fgSave').onclick=safe(()=>save());$('fgCopy').onclick=safe(()=>save(true));$('fgPlace').onclick=safe(()=>save(false,true));
   $('fgTrash').onclick=safe(async()=>{
     if(!current||!confirmDraft()||!confirm('将“'+current.name+'”移入回收站？组图会保留图层位置，恢复后重新显示。'))return;
     await store.remove(domain,current.id,{updatedAt:current.updatedAt??null});dirty=false;await refresh();notify('单图已移入回收站','ok');
   });
   studio.addEventListener('input',e=>{
     if(e.target===$('fgData')&&!current&&field('x').value===defaults.x&&field('y').value===defaults.y&&e.target.value!==demo){
       field('x').value=field('y').value='';
       try{const d=FigureEngine.parse(e.target.value);field('x').value=d.names[0];field('y').value=d.names.length===2?d.names[1]:'';}catch{}
     }
     if(e.target.matches('#fgData,#fgName,#fgSettings input,#fgSettings select'))touch();
   });
   for(const b of root.querySelectorAll('[data-kind]'))b.onclick=()=>{kind=b.dataset.kind;dirty=true;preview();};
   $('fgReset').onclick=()=>{
     const keep=Object.fromEntries(['x','y','title','width','height'].map(k=>[k,field(k).value]));
     setInputs({...defaults,...keep,kind});dirty=true;preview();
   };
   $('fgFit').onclick=safe(()=>{
     const l=layout(),box=l.boxes[l.index];
     if(!l.valid||!box)throw Error('请先检查组图参数。');
     field('width').value=box[2];field('height').value=box[3];dirty=true;preview();
   });
   $('fgHeaders').onclick=safe(()=>{
     const data=FigureEngine.parse($('fgData').value);
     field('x').value=data.names[0];field('y').value=data.names.length===2?data.names[1]:'';dirty=true;preview();
   });
   $('fgDemo').onclick=()=>{if(confirmDraft())load(null);};
   $('fgClear').onclick=()=>{if(!$('fgData').value||confirm('清空编辑区数据？已保存的单图不会改变。')){$('fgData').value='';dirty=true;preview();$('fgData').focus();}};
   $('fgImport').onclick=()=>$('fgFile').click();
   $('fgFile').onchange=safe(async()=>{
     const f=$('fgFile').files[0];$('fgFile').value='';if(!f)return;
     if(f.size>12*1024*1024)throw Error('文件较大，请截取需要的行列后导入。');
     const buffer=await f.arrayBuffer();
     let text;
     try{text=new TextDecoder('utf-8',{fatal:true}).decode(buffer);}catch{text=new TextDecoder('gb18030').decode(buffer);}
     const data=FigureEngine.parse(text);
     if(dirty&&$('fgData').value&&!confirm('导入文件将替换编辑区数据，继续吗？'))return;
     current=null;$('fgLibrary').value='';$('fgName').value=f.name.replace(/\.[^.]+$/,'').slice(0,64);
     $('fgData').value=text;field('x').value=data.names[0];field('y').value=data.names.length===2?data.names[1]:'';
     dirty=true;preview();
   });
   $('fgOrigin').onclick=safe(()=>{
     preview();if(!valid)return;
     styles.usePlot(valid.opts);
     switchTab('style');
   });
   load(null);switchTab('style');await refresh();
   return {refresh:async()=>{await refresh();await styles.refresh();},paint,selection};
 }
 window.FigureStudio={install};
})();
