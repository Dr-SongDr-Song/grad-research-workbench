'use strict';
window.ResourceMeter=(()=>{
 const root=document.getElementById('page-resources'),api=window.api?.resources;
 const keys=[
  ['CPU','%','#1b61c7',1],['内存','%','#6655ad',2],
  ['网络上行','Mbps','#057a69',3],['网络下行','Mbps','#187698',4],
  ['磁盘读取','MB/s','#a25e08',5],['磁盘写入','MB/s','#b34c35',6]
 ];
 const known={syncapp:'阿里云盘同步',gameviewerserver:'网易 UU 远程服务',gameviewer:'网易 UU 远程',downloadserver:'PikPak 传输',researchworkbench:'科研工作台',resourcemeter:'资源采集器',awesun:'向日葵',dwm:'桌面窗口管理器',explorer:'资源管理器',msedge:'Microsoft Edge',msedgewebview2:'Edge WebView2',svchost:'Windows 服务主机',officeclicktorun:'Microsoft Office 服务',system:'Windows 系统',quark:'夸克',weixin:'微信'};
 const time=t=>new Date(t).toTimeString().slice(0,8),hm=t=>time(t).slice(0,5);
 const fmt=(v,n=2)=>v==null?'—':v>0&&v<.01?'<0.01':Number(v).toFixed(n);
 const esc=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
 const q=s=>root.querySelector(s);
 let metric=2,range=60,day='',live=true,stat=null,points=[],detail=null,pos=-1,timer=0,seq=0,observer;
 const icon=d=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
 const pause=icon('M8 6v12M16 6v12'),play=icon('M7 4l12 8-12 8Z');
 function frame(){
  root.innerHTML=`<div class="rm-wrap">
   <div class="rm-top">
    <div class="rm-title"><h1>资源监控</h1><span id="rm-state" role="status">正在读取</span></div>
    <div class="rm-actions">
     <button data-rm="folder">${icon('M3 6h7l2 2h9v12H3ZM3 6V4h7l2 2h8v2')}记录目录</button>
     <button data-rm="pause" disabled>暂停采集</button>
    </div>
   </div>
   <div class="rm-caption" id="rm-caption"></div>
   <div id="rm-warning" role="status" hidden></div>
   <div class="rm-tiles" aria-label="选择资源查看走势及应用排行">${keys.map(([k,u,c],i)=>`<button style="--tint:${c}" data-key="${i}" aria-pressed="false"><span><i></i>${k}</span><div><b>—</b> <small>${u}</small></div><em></em></button>`).join('')}</div>
   <section class="rm-chart rm-panel">
    <div class="rm-tools"><h2 id="rm-metric"></h2>
     <div class="rm-zoom" aria-label="趋势范围"><button data-span="15">15 分钟</button><button data-span="60">1 小时</button><button data-span="0">全天</button></div>
     <div class="rm-pick"><select aria-label="记录日期" id="rm-day"></select><input type="time" step="1" id="rm-clock" aria-label="跳转到最近的采样点"><button data-rm="live">回到最新</button></div>
    </div>
    <div class="rm-plot"><canvas role="img" id="rm-graph"></canvas><output hidden></output></div>
    <div class="rm-steps"><button data-rm="prev" aria-label="上一条">${icon('M15 6l-6 6 6 6')}</button><input id="rm-seek" type="range" min="0" value="0" max="0" aria-label="选择采样时间"><button data-rm="next" aria-label="下一条">${icon('M9 6l6 6-6 6')}</button><span id="rm-count"></span></div>
   </section>
   <section class="rm-panel rm-ranking"><div id="rm-rank"></div></section>
   <details class="rm-notes"><summary>统计方式和本地存储</summary><p>每 30 秒采样。CPU 为整机占比，内存为采样时的物理内存使用率。应用按同名程序合并，内存榜统计专用工作集，短时间内已退出的进程可能未计入。</p>
   <p>整机网络为当前默认联网网卡的区间均值。Windows 按应用统计网络用量时每分钟更新一次，上下行榜显示最近完整分钟，可能包含已退出的应用。上行是本机发送，下行是本机接收。</p>
   <p>整机磁盘为物理磁盘合计。应用读写 I/O 还可能包含缓存、网络和设备操作，与整机磁盘读写量口径不同。应用榜仅列出有用量的前 10 名，每项独立排名。</p>
   <p>工作台在托盘运行时开启采集，完全退出后停止。记录只在本机保存 7 个自然日，启动及跨天采样时清理过期记录。暂停后保留已有数据。采集器不记录文件路径、窗口标题或键鼠内容。</p></details>
   </div>`;
  root.addEventListener('click',e=>{
   const b=e.target.closest('button');if(!b||b.disabled)return;
   if(b.dataset.key!=null){metric=Number(b.dataset.key);paint();return;}
   if(b.dataset.span!=null){range=Number(b.dataset.span);draw();return;}
   switch(b.dataset.rm){
    case 'prev': choose(pos-1);break;
    case 'next': choose(pos+1);break;
    case 'live': live=true;refresh(true);break;
    case 'folder': api.folder().then(s=>{if(s)warn(s);}).catch(()=>warn('记录目录暂时无法打开'));break;
    case 'pause': b.disabled=true; api.enabled(!stat.enabled).then(()=>refresh(true)).catch(()=>{warn('无法修改采集状态，请检查目录权限');b.disabled=false;});break;
   }
  });
  q('#rm-day').onchange=e=>{day=e.target.value;live=false;detail=null;points=[];refresh(true);};
  q('#rm-clock').onchange=e=>{
   const t=Date.parse(day+'T'+e.target.value);
   if(Number.isFinite(t)&&points.length)choose(nearest(t));
  };
  q('#rm-seek').oninput=e=>choose(Number(e.target.value));
  const canvas=q('canvas');
  canvas.onclick=e=>{const i=fromChart(e);if(i>=0)choose(i);};
  canvas.onmousemove=e=>{
   const i=fromChart(e), o=q('output'); if(i<0){o.hidden=true;return;}
   const point=points[i],k=keys[metric];
   o.textContent=time(point[0])+'   '+fmt(point[k[3]],metric<2?1:2)+' '+k[1];
   o.hidden=false;o.style.left=Math.max(1,Math.min(e.offsetX+8,canvas.clientWidth-o.offsetWidth-2))+'px';
  };
  canvas.onmouseleave=()=>{q('output').hidden=true;};
  observer=new ResizeObserver(()=>{if(root.classList.contains('active'))draw();});observer.observe(canvas);
 }
 function warn(message){
  const box=q('#rm-warning');box.textContent=message||'';box.hidden=!message;
 }
 function nearest(t){
  let a=0,b=points.length-1;
  while(a<b){let mid=(a+b)>>1;if(points[mid][0]<t)a=mid+1;else b=mid;}
  return a>0&&t-points[a-1][0]<points[a][0]-t?a-1:a;
 }
 let left=0,right=1;
 function fromChart(e){
  if(!points.length)return -1;
  const x=Math.max(0,Math.min(1,(e.offsetX-49)/Math.max(1,e.target.clientWidth-70)));
  return nearest(left+x*(right-left));
 }
 function draw(){
  const [title,unit,ink,col]=keys[metric];
  q('#rm-metric').textContent=title+'趋势';
  root.querySelectorAll('[data-span]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.span)===range));
  const cv=q('canvas'),w=cv.clientWidth,h=cv.clientHeight;
  if(!w||!h)return;
  const scale=Math.min(2,window.devicePixelRatio||1);
  cv.width=w*scale;cv.height=h*scale;
  const ctx=cv.getContext('2d');ctx.scale(scale,scale);
  ctx.font='12px "Microsoft YaHei UI",sans-serif';ctx.fillStyle='#637993';ctx.textAlign='center';
  if(!points.length){ctx.fillText(stat?.enabled?'等待第一条采样…':'当天还没有记录',w/2,h/2);return;}
  const latest=points.at(-1)[0],picked=points[pos]?.[0]||latest;
  const midnight=Date.parse(day+'T00:00:00');
  if(range){
    right=Math.min(Math.max(midnight+range*60000,latest),picked+range*30000);
    if(live||picked>=latest-range*30000)right=latest+3000;
    left=Math.max(midnight,right-range*60000,Math.min(points[0][0]-2500,right-60000));
  }else{left=midnight;right=left+86400000-1000;}
  if(right-left<60000)right=left+60000;
  const view=points.filter(p=>p[0]>=left&&p[0]<=right);
  const high=Math.max(.01,...view.map(p=>p[col]||0));
  const unitStep=Math.pow(10,Math.floor(Math.log10(high)));
  const max=metric<2?100:Math.ceil(high*1.04/unitStep*2)*unitStep/2;
  const x=t=>49+(w-70)*(t-left)/(right-left),y=n=>h-24-(h-40)*n/max;
  ctx.lineWidth=1;ctx.textAlign='right';
  for(let i=0;i<=4;i++){
   const v=max*i/4;ctx.fillStyle='#64788c';ctx.fillText(String(Number(v.toFixed(max<1?3:1))),40,y(v)+4);
   ctx.strokeStyle='#e5ebf2';ctx.beginPath();ctx.moveTo(49,y(v));ctx.lineTo(w-21,y(v));ctx.stroke();
  }
  const short=right-left<300000;
  const divisions=w>960&&!short?8:4;
  for(let i=0;i<=divisions;i++){
   ctx.textAlign=i===0?'left':i===divisions?'right':'center';
   const t=left+(right-left)*i/divisions;ctx.fillText(short?time(t):hm(t),x(t),h-3);
  }
  let group=[];
  function renderGroup(){
   if(!group.length)return;
   const line=new Path2D();
   group.forEach((p,i)=>line[i?'lineTo':'moveTo'](x(p[0]),y(p[col])));
   ctx.strokeStyle=ink;ctx.lineWidth=1.8;ctx.lineJoin='round';ctx.stroke(line);
   if(group.length>1){
    line.lineTo(x(group.at(-1)[0]),y(0));line.lineTo(x(group[0][0]),y(0));line.closePath();
    const grad=ctx.createLinearGradient(0,14,0,y(0));grad.addColorStop(0,ink+'38');grad.addColorStop(1,ink+'05');ctx.fillStyle=grad;ctx.fill(line);
   }
   if(group.length<=36){ctx.fillStyle=ink;for(const p of group){ctx.beginPath();ctx.arc(x(p[0]),y(p[col]),2.6,0,Math.PI*2);ctx.fill();}}
   group=[];
  }
  for(const p of view){
    if(p[col]==null||(group.length&&p[0]-group.at(-1)[0]>50000))renderGroup();
    if(p[col]!=null)group.push(p);
  }
  renderGroup();
  const pt=points[pos];
  if(pt&&pt[col]!=null){
   const cx=x(pt[0]);ctx.strokeStyle=ink;ctx.lineWidth=1;ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(cx,12);ctx.lineTo(cx,y(0));ctx.stroke();ctx.setLineDash([]);
   ctx.beginPath();ctx.arc(cx,y(pt[col]),4.6,0,Math.PI*2);ctx.fillStyle=ink;ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.stroke();
   cv.setAttribute('aria-label',title+' '+time(pt[0])+' '+fmt(pt[col])+' '+unit);
  }
 }

 function ranking(r){
  const net=metric===2||metric===3;
  const index=[1,2,1,2,3,4][metric];
  const source=net?r.net:r.apps;
  const rows=(source||[]).filter(a=>a[index]>0).sort((a,b)=>b[index]-a[index]||a[0].localeCompare(b[0])).slice(0,10);
  const label=['CPU 占用','专用内存','网络上行','网络下行','读取 I/O','写入 I/O'][metric];
  const windowText=net?(r.netAt>0?hm(r.netAt)+' – '+hm(r.netAt+60000)+' · 分钟均值':'暂无应用网络统计'):
   metric===1?time(r.at)+' · 专用工作集':time(r.at-r.seconds*1000)+' – '+time(r.at)+' · 区间均值';
  const other=[2,1,2,1,4,3][metric];
  const second=['内存','CPU','下行','上行','写入 I/O','读取 I/O'][metric];
  const format=(a,i)=>{
   if(!net&&i===2)return a[i]>1024?fmt(a[i]/1024)+' GiB':fmt(a[i],1)+' MiB';
   if(!net&&i===1)return fmt(a[i])+'%';
   return a[i]>0&&a[i]<.1?fmt(a[i]*1000,1)+(net?' Kbps':' KB/s'):fmt(a[i])+(net?' Mbps':' MB/s');
  };
  const body=rows.map((a,i)=>{
   const raw=a[0],friendly=known[raw.toLowerCase()];
   return `<tr><td>${String(i+1).padStart(2,'0')}</td><td><div class="rm-name"><b title="${esc(raw)}">${esc(friendly||raw)}</b>${friendly?`<small>${esc(raw)}</small>`:''}${!net&&a[5]>1?`<em>× ${a[5]}</em>`:''}</div></td>
    <td><span class="rm-meter"><i style="width:${Math.max(.5,100*a[index]/rows[0][index])}%"></i></span></td>
    <td><strong>${esc(format(a,index))}</strong></td><td>${esc(format(a,other))}</td></tr>`;
  }).join('');
  q('#rm-rank').innerHTML=`<div class="rm-tools"><h2>${label} <span>前 10 名</span></h2><span class="rm-window">${windowText}</span></div>
   ${(net||metric>=4)?`<p class="rm-hint">${net?'应用流量按上一完整分钟统计，顶部网卡速率按采样间隔计算。':'上方为物理磁盘速率。应用 I/O 还可能包含缓存、网络和设备读写。'}</p>`:''}
   ${rows.length?`<table aria-label="${label}前十名"><thead><tr><th>排名</th><th>应用</th><th>相对最高值</th><th>${label}</th><th>${second}</th></tr></thead><tbody>${body}</tbody></table>`:`<div class="rm-empty">${source?'本次没有可排名的用量':'Windows 暂未提供此分钟的应用流量，请稍后再看。'}</div>`}`;
 }
 function paint(){
  if(!stat)return;
  q('output').hidden=true;
  const r=detail,ks=keys[metric];
  root.style.setProperty('--rm-color',ks[2]);
  const glowing=stat.enabled&&stat.ready&&!stat.note;
  q('#rm-state').className=glowing?'running':'';
  q('#rm-state').textContent=stat.note?'采集异常':!stat.enabled?'已暂停':glowing?'采集中':'正在启动';
  q('[data-rm=pause]').disabled=false;
  q('[data-rm=pause]').innerHTML=stat.enabled?pause+'暂停采集':play+'开启采集';
  q('[data-rm=live]').disabled=live;
  q('[data-rm=prev]').disabled=pos<=0;q('[data-rm=next]').disabled=pos<0||pos>=points.length-1;
  q('#rm-day').innerHTML=[...new Set([stat.today,...stat.days])].map(d=>`<option value="${d}" ${d===day?'selected':''}>${d===stat.today?'今天 · '+d.slice(5):d}</option>`).join('');
  q('#rm-caption').textContent='每 30 秒采集 · 本机保留 7 天'+(r?'　/　'+(live?'最近采样':'正在回看')+'  '+time(r.at)+'　·　'+r.procs+' 个进程'+(r.seconds<10?'　·　启动采样 '+r.seconds.toFixed(1)+' 秒':''):'');
  q('#rm-count').textContent=points.length?`${pos+1} / ${points.length}`:'0 / 0';
  if(document.activeElement!==q('#rm-clock'))q('#rm-clock').value=r?time(r.at):'';
  q('#rm-clock').disabled=!r;
  const seek=q('#rm-seek');seek.max=Math.max(0,points.length-1);seek.disabled=points.length<2;seek.value=Math.max(0,pos);
  const values=r?[r.cpu,100*r.mem/r.total,r.up,r.down,r.read,r.write]:[];
  root.querySelectorAll('[data-key]').forEach((tile,i)=>{
    tile.setAttribute('aria-pressed',i===metric);
    tile.querySelector('b').textContent=fmt(values[i],i<2?1:2);
    const sub=tile.querySelector('em');
    sub.textContent=!r?'':i===1?fmt(r.mem/1024,1)+' / '+fmt(r.total/1024,1)+' GiB':i===0?r.cores+' 个逻辑处理器':i===2?'本机发送':i===3?'本机接收':'物理磁盘合计';
  });
  if(r)ranking(r);
  else q('#rm-rank').innerHTML=`<div class="rm-empty">${stat.enabled?'首条记录将在采集器启动后显示。':'已暂停采集，选择有记录的日期或开启采集。'}</div>`;
  draw();
 }
 async function choose(i){
   if(i<0||i>=points.length)return;
   const id=++seq;
   live=false;
   const p=points[i];
   try{
     const r=await api.detail(day,p[0]);
     if(id!==seq)return;
     pos=i;detail=r;paint();
   }catch{warn('暂时无法读取这条记录。');}
 }
 async function refresh(force=false){
   const id=++seq;
   try{
    const next=await api.status();
    if(id!==seq)return;
    if(!force && next.revision===stat?.revision && next.today===stat.today && next.ready===stat.ready && next.note===stat.note)return;
    const nextDay=live||!day||![next.today,...next.days].includes(day)?next.today:day;
    const history=await api.history(nextDay);
    if(id!==seq)return;
    let selected=history.length-1;
    if(!live&&detail&&nextDay===day){
     const found=history.findIndex(p=>p[0]===detail.at);
     if(found>=0)selected=found;
    }
    const current=selected>=0?await api.detail(nextDay,history[selected][0]):null;
    if(id!==seq)return;
    stat=next;day=nextDay;points=history;pos=selected;detail=current;warn(stat.note);paint();
   }catch(e){if(id===seq){warn('监控服务暂不可用。首次更新后请从托盘重启科研工作台。');stat=null;q('[data-rm=pause]').disabled=true;}}
 }
 function stop(){clearInterval(timer);timer=0;seq++;}
 document.addEventListener('workbench:page',e=>{if(e.detail.page!=='resources')stop();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&root.classList.contains('active')&&api)refresh(true);});
 async function render(){
   if(!api){root.innerHTML='<div class="rm-wrap rm-panel rm-empty">资源监控需要 Windows 桌面版。首次更新后请从托盘重启科研工作台。</div>';return;}
   stop(); if(!q('.rm-wrap'))frame();
   timer=setInterval(()=>{if(!document.hidden && root.classList.contains('active'))refresh();},5000);
   await refresh(true);
 }
 return {render};
})();
