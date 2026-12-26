(()=>{window.OriginLayout={async render(){const host=document.getElementById('page-originLayout');if(host.shadowRoot)return host.refreshFigures?.();const root=host.attachShadow({mode:'open'});root.innerHTML="<style>.wrap{max-width:820px;margin:4vh auto;padding:16px;background:#f4f7fa;color:#193449;font:16px/1.7 \"Microsoft Yahei\",sans-serif}section{background:white;padding:22px;border-radius:16px;margin:16px 0}#fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:14px}input,textarea,button{box-sizing:border-box;padding:9px;border:1px solid #becfd7;border-radius:7px;width:100%;font-size:16px}button{background:#076967;color:white;width:auto;cursor:pointer}#paper{position:relative;background:white;box-shadow:0 2px 14px #18344930;margin:24px auto}#paper div{position:absolute;background:#e3f4f0;border:1px solid teal;box-sizing:border-box;display:grid;place-items:center;overflow:hidden}textarea{font:13px monospace}b,h2{color:#076967}table{width:100%;text-align:center}summary{cursor:pointer}select{width:100%;padding:9px;border:1px solid #becfd7;border-radius:7px}button:hover{background:#125452}#notice{color:#075b58}label{display:block}#fields{gap:12px}.actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}#remove{background:#8b4545}button:disabled{opacity:.5}h1{font-size:24px;margin:0 0 10px}.wrap{margin:0 auto;color-scheme:light}*{box-sizing:border-box}</style><div class=\"wrap\">\n<h1>Origin 2024 · 自由组图</h1>\n<section><b>我的排版方案</b> · 有效参数自动保存在本机\n<select id=\"list\" aria-label=\"已保存的方案\"></select>\n<label>方案名称<input maxlength=\"60\" id=\"name\" placeholder=\"例如  论文三列两行\"></label>\n<div class=\"actions\"><button id=\"save\">保存方案</button><button id=\"reset\">恢复默认参数</button><button id=\"remove\">删除所选方案</button></div>\n<div id=\"notice\" role=\"status\"></div></section>仅用于每格一个独立二维图层的合并图。按图层编号逐行从左到右排列。双 Y、插图、联动图层请勿直接运行。\n<section>脚本直接调整图层。运行前请确认预览层数与合并图一致。不确定时，在 Origin 脚本窗口执行 <code>page.nlayers=;</code> 查询。</section><section><b>尺寸单位为 cm　｜　间距按坐标轴框边缘计算</b><p id=\"fields\"></p>\n<label>实际图层数（留空表示铺满，按编号连续排列）<input id=\"count\" type=\"number\" min=\"1\" step=\"1\" placeholder=\"自动\"></label><h2 id=\"size\"></h2><div id=\"paper\"></div><details><summary>查看每层位置（cm）</summary><table id=\"coords\"></table></details></section>\n<section><b>在 Origin 中应用</b>\n<ol><li>复制合并图窗口，在副本上操作。双击页面空白处，选左侧最上方的页面，进入 Print/Dimensions（打印/尺寸），单位选 cm，按上方画布宽高设置。若宽高联动，先解除锁定。</li>\n<li>激活副本，打开窗口 → 脚本窗口（Window → Script Window）。复制下方命令，粘贴后全选命令并按 Enter。脚本将图层单位设为页面百分比。</li>\n<li>核对图层顺序、刻度、图例和字号。文字重叠时加大对应间距，重新设置画布并运行新命令。导出时保留整个页面。</li></ol>\n<button id=\"copy\">复制 LabTalk 命令</button> <span id=\"msg\"></span><p><textarea id=\"lt\" readonly rows=\"7\"></textarea></p>若脚本未生效，可按位置表在各层 Size/Speed 中选 cm 手动填写。预览不含文字占位。</section>\n</div>";
const el=id=>root.getElementById(id);
let studio;
const binding=document.createElement('input');binding.type='hidden';binding.value='[]';
const refs=()=>{try{const a=JSON.parse(binding.value);if(Array.isArray(a))return a;}catch{}return [];};
el('fields').innerHTML='列数 行数 单图宽 单图高 水平间距 垂直间距 左边距 右边距 上边距 下边距'.split(' ').map((s,i)=>'<label>'+s+'<input type=number required min="'+(i<2?1:i<4?.01:0)+'" step="'+(i<2?1:.01)+'" value="'+[3,2,4.5,3.5,1.5,1.5,1.2,.3,.5,1][i]+'"></label>').join('');
el('count').parentElement.insertAdjacentHTML('afterend','<section><b>异形排列</b><label>每行图数（从上到下）<input id="pattern" placeholder="例如 3,3,1，留空恢复规则排列"></label><div class="actions"><button data-pattern="3,3,1">3 + 3 + 1</button><button data-pattern="2,2,1">2 + 2 + 1</button><button data-pattern="3,2">3 + 2</button><button data-pattern="">恢复规则排列</button></div><label>未排满的行<select id="align"><option value="center">居中，保持单图宽度</option><option value="wide">拉宽铺满整行</option><option value="left">靠左</option><option value="right">靠右</option></select></label>填写后自动计算行列数和总图层数。居中按最宽一行的中心对齐。</section>');
for(const btn of root.querySelectorAll('[data-pattern]'))btn.onclick=()=>{el('pattern').value=btn.dataset.pattern;reflow()};
function layout(counts,c,r,w,h,x,y,l,a,t,b){
const width=c*w+(c-1)*x;
return [l+a+width,t+b+r*h+(r-1)*y,counts.flatMap((n,j)=>{
const mode=el('pattern').value.trim()?el('align').value:'left';
const dx=(c-n)*(w+x)*(mode==='center'?0.5:mode==='right'?1:0);
const size=mode==='wide'?(width-(n-1)*x)/n:w;
return Array.from({length:n},(_,i)=>[l+dx+i*(size+x),t+j*(h+y),size,h])
})]}
el('size').insertAdjacentHTML('beforebegin','<section><b>子图题号</b>　<select id="fmt" style="font:inherit;padding:4px"><option>(a)</option><option>(1)</option><option>1</option><option>(A)</option><option>a</option><option>A</option></select>　起始序号 <input id="start" type="number" min="1" max="9999" required value="1" style="width:95px"><label>题号字号（pt）<input id="fontPt" type="number" min="1" step="any" placeholder="留空保留原字号"></label>自定义题号（按图层顺序，用逗号隔开，留空自动编号）<input id="custom" placeholder="例如 (a), (b), (c1), (c2)"><select id="mode"><option>修改已有题号 plabel（字号可选）</option><option>仅排版，不修改题号</option></select><button id="only">仅复制原题号修改命令</button> <span id="status"></span> 仅修改已有 plabel 的文字和指定字号，不创建题号。</section>');
const paper=el('paper'),size=el('size'),board=document.createElement('section');
board.id='editor';
board.innerHTML=`<style>
.wrap{max-width:1120px;margin:0 auto;padding:18px;background:#f1f5f8}#editor{padding:18px}#editor h2{font-size:16px;margin:0}#editor button{font-size:14px;background:#e7f3f2;color:#075b58;padding:7px 11px;border:1px solid #c4dfdc}#editor button:hover{background:#d0e9e7}#editor #quick{background:#066963;color:white;margin-left:auto}#tools,#dims{display:flex;align-items:center;gap:7px;flex-wrap:wrap}#dims{font-size:14px;margin:10px 0}#dims label{display:flex;align-items:center;gap:5px}#dims input,#dims select{width:85px;font-size:14px;padding:6px}#stage{background:#edf2f6;border-radius:12px;padding:16px}#paper{margin:0 auto;touch-action:none;user-select:none;outline:none}#paper div{cursor:grab;border:1.5px solid #32968f;border-radius:3px}#paper div.sel{border:2px solid #006964;background:#bee9e3;z-index:1}#paper i{position:absolute;bottom:0;right:0;width:16px;height:16px;cursor:nwse-resize;background:linear-gradient(135deg,transparent 45%,#076967 46%)}#hint{color:#995110;font-size:14px}#editor small{color:#466276}#editor #dims input[type=checkbox]{width:auto}#rules:disabled{opacity:.55}fieldset{border:0;margin:0;padding:0;min-width:0}
</style><div id="tools"><button id="rulesLink">设置行列与间距 ↓</button><button id="del" style="color:#a32c25;background:#fff2ed">删除选中</button><button id="undo">撤销</button><button id="redo">重做</button><button id="auto">恢复自动排列</button><button id="quick">复制 LabTalk 命令</button></div>
<div id="dims"><select id="pick" aria-label="选择图层"></select><span id="selected"></span>
${['左','上','宽','高'].map((x,i)=>'<label>'+x+'<input type="number" step="0.01" id="d'+i+'"></label>').join('')} cm
<label><input type="checkbox" id="snap" checked>吸附</label><button id="mid">水平居中</button><button id="topAlign">顶端对齐</button><button id="same">同尺寸</button></div>
<div id="stage"></div><small>Delete 删除选中框，剩余层重新编号，不删除 Origin 数据。拖动任意图层，拉右下角缩放。Shift + 单击多选，方向键微调 0.01 cm。按住 Alt 暂停吸附。对齐和同尺寸以首选层为准。</small><div id="hint" role="status"></div><input id="free" type="hidden">`;
root.querySelector('h1').after(board);board.prepend(size);el('stage').append(paper);paper.tabIndex=0;
const rules=document.createElement('fieldset');rules.id='rules';
const grid=el('fields'),countLabel=el('count').parentElement,patternBox=el('pattern').closest('section');
grid.before(rules);rules.append(grid,countLabel,patternBox);
// Values are in cm. Preserve the actual 178 mm template width, including the repeating third.
grid.querySelectorAll('input')[2].step='any';
size.insertAdjacentHTML('afterend','<div class="actions" id="paperLayouts" style="margin:8px 0;display:flex;gap:8px;align-items:center"><b>常用排版</b><button type="button" data-paper="2" title="宽 178 mm，高 120 mm">3 × 2</button><button type="button" data-paper="3" title="宽 178 mm，高 170 mm">3 × 3</button></div>');

rules.insertAdjacentHTML('beforebegin','<div style="color:#975118">修改下方参数会按规则重新排版，可在画布上方撤销。删除仅移除布局框，剩余图层连续编号。</div>');
el('rulesLink').onclick=()=>rules.scrollIntoView({behavior:'smooth',block:'center'});
el('quick').onclick=async()=>{await el('copy').onclick();el('hint').textContent=el('msg').textContent};
let boxes=[],cw,ch,sel=[0],past=[],future=[],drag;
const free=el('free'),round=n=>Math.round(n*10000)/10000,clip=(v,l,h)=>Math.min(h,Math.max(l,v));
function paint(){
 studio?.selection();
 [...paper.children].forEach((node,i)=>{
 node.classList.toggle('sel',sel.includes(i));
 const r=boxes[i];['left','top','width','height'].forEach((k,j)=>node.style[k]=100*r[j]/(j%2?ch:cw)+'%')
 });
 el('pick').value=sel[0];el('selected').textContent=sel.length>1?'已选 '+sel.length+' 层':'';
 boxes[sel[0]].forEach((v,i)=>el('d'+i).value=round(v));
 el('topAlign').disabled=el('same').disabled=sel.length<2;
 el('undo').disabled=!past.length;el('redo').disabled=!future.length;
 el('del').disabled=sel.length>=boxes.length;el('auto').disabled=!free.value;
 let overlap=boxes.some(([x,y,w,h],i)=>boxes.slice(i+1).some(([a,b,c,d])=>Math.min(x+w,a+c)-Math.max(x,a)>1e-6&&Math.min(y+h,b+d)-Math.max(y,b)>1e-6));
 el('hint').textContent=(overlap?'有图层重叠，请检查。 ':'')+(free.value?'自由排列中。改行列或间距将重新排版，可撤销。':'');
}
const ruleFields=[...rules.querySelectorAll('input,select')];
const snapshot=()=>JSON.stringify([free.value,binding.value,...ruleFields.map(f=>f.value)]);
let last=snapshot();
function remember(){past.push(last);if(past.length>60)past.shift();future=[]}
function reflow(){if(el('lt').value)remember();free.value='';change()}
for(const button of root.querySelectorAll('[data-paper]'))button.onclick=()=>{
 const n=Number(button.dataset.paper);
 if(refs().slice(n*3).some(Boolean)){
   el('hint').textContent='后面的图层已关联单图，请先移出这些图层再切换排版。';return;
 }
 const template=[3,n,5.3333,n===2?5.25:5,.4,.5,.5,.5,.5,.5];
 grid.querySelectorAll('input').forEach((field,i)=>field.value=template[i]);
 el('count').value=n*3;el('pattern').value='';sel=[0];reflow();
};

function removeBoxes(){
 if(drag||!el('lt').value||sel.length>=boxes.length)return;
 const next=boxes.filter((_,i)=>!sel.includes(i));
 const links=refs(),kept=boxes.map((_,i)=>links[i]||null).filter((_,i)=>!sel.includes(i));
 sel=[Math.min(...sel,next.length-1)];commit(JSON.stringify(next),kept);paper.focus({preventScroll:true})
}
el('del').onclick=removeBoxes;
root.addEventListener('keydown',e=>{
 if(!el('fgGroup')?.hidden&&e.key==='Delete'&&!e.repeat&&!e.target.matches('input,textarea,select,[contenteditable]')){e.preventDefault();removeBoxes()}
});
function commit(value=JSON.stringify(boxes),links){
 if(value===free.value)return;
 remember();free.value=value;if(links)binding.value=JSON.stringify(links);change()
}
function historyMove(from,to){if(from.length){to.push(last);const [v,links,...args]=JSON.parse(from.pop());free.value=v;binding.value=links;ruleFields.forEach((f,i)=>f.value=args[i]);change()}}
el('undo').onclick=()=>historyMove(past,future);el('redo').onclick=()=>historyMove(future,past);
el('auto').onclick=()=>commit('');
el('pick').onchange=e=>{sel=[+e.target.value];paint();paper.focus({preventScroll:true})};
function move(base,x,y){
 for(const [j,delta,max] of [[0,x,cw],[1,y,ch]]){
 const d=clip(delta,Math.max(...sel.map(i=>-base[i][j])),Math.min(...sel.map(i=>max-base[i][j]-base[i][j+2])));
 for(const i of sel)boxes[i][j]=round(base[i][j]+d)
 }}
function resize(i,w,h){let r=boxes[i];r[2]=round(clip(w,.01,cw-r[0]));r[3]=round(clip(h,.01,ch-r[1]))}
for(let j=0;j<4;j++)el('d'+j).onchange=e=>{
 let v=e.target.valueAsNumber;if(!Number.isFinite(v)||!boxes.length)return;
 let r=boxes[sel[0]];
 if(j<2)move(structuredClone(boxes),j?0:v-r[0],j?v-r[1]:0);
 else for(let i of sel)resize(i,j===2?v:boxes[i][2],j===3?v:boxes[i][3]);
 commit()
};
el('mid').onclick=()=>{let x=Math.min(...sel.map(i=>boxes[i][0])),end=Math.max(...sel.map(i=>boxes[i][0]+boxes[i][2]));move(structuredClone(boxes),(cw-x-end)/2,0);commit()};
el('topAlign').onclick=()=>{for(let i of sel)boxes[i][1]=Math.min(boxes[sel[0]][1],ch-boxes[i][3]);commit()};
el('same').onclick=()=>{let [,,w,h]=boxes[sel[0]];for(let i of sel){let r=boxes[i];r[0]=Math.min(r[0],cw-w);r[1]=Math.min(r[1],ch-h);resize(i,w,h)}commit()};
paper.onpointerdown=e=>{
 const node=e.target.closest('[data-layer]');if(!node||e.button)return;
 let i=+node.dataset.layer;
 if(e.shiftKey){if(sel.includes(i)){if(sel.length>1)sel=sel.filter(k=>k!==i)}else sel.push(i);paint();return}
 if(!sel.includes(i)||e.target.tagName==='I')sel=[i];
 paint();paper.focus({preventScroll:true});paper.setPointerCapture(e.pointerId);
 drag={i,x:e.clientX,y:e.clientY,base:structuredClone(boxes),resize:e.target.tagName==='I'}
};
paper.onpointermove=e=>{
 if(!drag)return;
 let {i,x,y,base,resize:rs}=drag,r=base[i],rect=paper.getBoundingClientRect();
 if(!drag.moved&&Math.hypot(e.clientX-x,e.clientY-y)<3)return;
 drag.moved=true;
 function adjust(j,d,unit){
 if(e.altKey||!el('snap').checked)return d;
 let best=5*unit,result=d;
 const anchors=(a,b)=>[a,a+b/2,a+b];
 let targets=anchors(0,j?ch:cw);
 base.forEach((b,k)=>{if(!sel.includes(k))targets.push(...anchors(b[j],b[j+2]))});
 for(let a of rs?[r[j]+r[j+2]]:anchors(r[j],r[j+2]))for(let t of targets)if(Math.abs(t-a-d)<best){best=Math.abs(t-a-d);result=t-a}
 return result}
 let dx=adjust(0,(e.clientX-x)*cw/rect.width,cw/rect.width),dy=adjust(1,(e.clientY-y)*ch/rect.height,ch/rect.height);
 if(rs)resize(i,r[2]+dx,r[3]+dy);else move(base,dx,dy);paint()
};
paper.onpointerup=()=>{let d=drag;drag=null;if(d?.moved)commit()};
paper.onpointercancel=()=>{if(drag){boxes=drag.base;drag=null;paint()}};
paper.onkeydown=e=>{
 if(e.ctrlKey&&e.key==='z'){e.preventDefault();el('undo').click();return}
 let d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
 if(d){e.preventDefault();move(structuredClone(boxes),...d.map(x=>x*(e.shiftKey?.1:.01)));commit()}
};

let labels='';
el('only').onclick=async()=>{try{await navigator.clipboard.writeText(labels);el('status').textContent='已复制题号命令'}catch{el('status').textContent='复制失败，请使用下方完整命令'}};
function render(){
el('quick').disabled=true;el('dims').inert=true;labels='';el('del').disabled=true;el('undo').disabled=!past.length;el('redo').disabled=!future.length;el('only').disabled=true;el('status').textContent='';
let inputs=[...root.querySelectorAll('#fields input')],v=inputs.map(o=>o.valueAsNumber);
el('msg').textContent=el('lt').value=el('paper').innerHTML=el('coords').innerHTML='';
el('paper').style.height='0';
const raw=el('pattern').value.trim(),count=el('count');
for(const f of [inputs[0],inputs[1],count])f.parentElement.hidden=!!raw,f.parentElement.style.display=raw?'none':'block';
el('align').disabled=!raw;
let counts;
if(raw){
const parts=raw.split(/\s*[,，+＋、;；]\s*|\s+/);
if(parts.some(x=>!/^\d+$/.test(x)||+x<1)||parts.reduce((a,x)=>a+Number(x),0)>100){el('size').textContent='每行请填正整数，如 3,3,1，合计最多 100 张';return}
counts=parts.map(Number);v[0]=Math.max(...counts);v[1]=counts.length;
}
if(inputs.slice(raw?2:0).some(o=>!o.checkValidity())||(!raw&&v[0]*v[1]>100)){el('size').textContent='请检查输入，最多预览 100 层';return}
let [W,H,rows]=layout(counts||Array(v[1]).fill(v[0]),...v),p=el('paper');
let n=raw||count.value===''?rows.length:count.valueAsNumber;
if(!raw&&(!count.checkValidity()||n>rows.length)){el('size').textContent='请增加行列数或检查实际图层数';return}rows.length=n;
if(free.value){rows=JSON.parse(free.value);n=rows.length;}
cw=W;ch=H;boxes=rows;sel=sel.filter(i=>i<n);if(!sel.length)sel=[0];
el('pick').replaceChildren(...rows.map((_,i)=>new Option('层 '+(i+1),i)));
el('size').textContent=n+' 层 · 画布宽 '+W.toFixed(2)+' × 高 '+H.toFixed(2)+' cm';
p.style.width='min(100%, '+(57*W/H)+'vh)';p.style.height='auto';p.style.aspectRatio=W+'/'+H;
const pt=el('fontPt');
if(!el('mode').selectedIndex&&!pt.checkValidity()){el('size').textContent='字号请填写至少 1 pt 的数字，或留空';return}
if(!el('start').checkValidity()){el('size').textContent='起始序号请填写 1 至 9999 的整数';return}
const custom=el('custom').value.split(/[,，]/),fmt=el('fmt').value;
let invalid=false,code='',table='<tr><th>层</th><th>题号</th><th>左</th><th>上</th><th>宽</th><th>高</th></tr>';
rows.forEach((row,i)=>{
let k=el('start').valueAsNumber+i,letters='';
for(let j=k;j;j=Math.floor((j-1)/26))letters=String.fromCharCode(97+(j-1)%26)+letters;
const tag=document.createElement('span');
tag.textContent=custom[i]?.trim()||fmt.replace(/[1aA]/,m=>m==='1'?String(k):m==='a'?letters:letters.toUpperCase());
if(!/^[\p{L}\p{N} ().,，（）_+–-]{1,32}$/u.test(tag.textContent))invalid=true;
const cmd='plabel.text$="'+tag.textContent+'";\n'+(pt.value?'plabel.fsize='+pt.valueAsNumber+';\n':'');
labels+='page.active='+(i+1)+';\n'+cmd;
let vals=row.map((n,j)=>(100*n/(j%2?H:W)).toFixed(8));
let names=['left','top','width','height'];
p.innerHTML+='<div data-layer="'+i+'" style="'+names.map((s,j)=>s+':'+vals[j]+'%').join(';')+'">'+tag.innerHTML+'<i></i></div>';
table+='<tr><td>'+(i+1)+'</td><td>'+tag.innerHTML+'</td>'+row.map(n=>'<td>'+n.toFixed(2)+'</td>').join('')+'</tr>';
code+='page.active='+(i+1)+';\nlayer.unit=1;\n'+[2,3,0,1].map(j=>'layer.'+names[j]+'='+Number(Number(vals[j]).toFixed(4))+';').join('\n')+'\n\n';
if(!el('mode').selectedIndex)code+=cmd;
});
paint();if(invalid&&!el('mode').selectedIndex){el('status').textContent='请使用字母、数字、中文、括号或短横线，最多32字符';return}
labels+='page.active=1;';
el('only').disabled=invalid||!!el('mode').selectedIndex;
last=snapshot();el('quick').disabled=false;el('dims').inert=false;el('coords').innerHTML=table;el('lt').value=code+'page.active=1;';studio?.paint();
}

el('copy').onclick=async()=>{let o=el('lt');if(!o.value)return;try{await navigator.clipboard.writeText(o.value);el('msg').textContent='已复制'}catch{o.select();el('msg').textContent='请按 Ctrl+C 复制'}};

const key='rw.origin.layout.v1',fields=[...root.querySelectorAll('#fields input'),el('count'),el('fmt'),el('start'),el('custom'),el('mode'),el('fontPt'),el('pattern'),el('align'),free,binding],list=el('list'),name=el('name'),note=t=>el('notice').textContent=t;
const values=()=>fields.map(f=>f.value),defaults=values();
let db={items:[],draft:defaults},armed='',ready=true,migrated=false;
try{const saved=JSON.parse(localStorage.getItem(key));if(saved){if(!Array.isArray(saved.items)||!Array.isArray(saved.draft)||![11,14,15,16,18,19,20].includes(saved.draft.length))throw Error();db=saved}}catch{ready=false;note('无法读取本地方案，已暂停保存')}
function write(next,msg){
if(ready)try{localStorage.setItem(key,JSON.stringify({draft:next.draft,items:migrated?[]:next.items}));db=next;note(msg);window.DataCare?.flush().catch(()=>note('当前参数已在本机保存，备份同步失败'));return true}catch{}
note('本地保存失败，请检查存储空间和权限');return false}
function menu(selected=''){
list.replaceChildren(new Option('选择方案即可加载', ''));
for(const i of db.items)list.add(new Option(i.name,i.name));
list.value=selected;el('remove').disabled=!selected}
function apply(v){past=[];future=[];sel=[0];fields.forEach((f,i)=>f.value=v[i]??defaults[i]);render()}
function change(){armed='';render();if(el('lt').value)write({...db,draft:values()},'已自动记住当前参数');else note('参数无效，未保存')}
for(const f of fields)f.oninput=()=>{if(rules.contains(f))reflow();else change()};
name.oninput=()=>{armed='';note('')};
list.onchange=()=>{let item=db.items.find(x=>x.name===list.value);name.value=list.value;el('remove').disabled=!item;armed='';if(item){apply(item.v);change()}else note('')};
el('reset').onclick=()=>{menu();name.value='';apply(defaults);change()};
el('save').onclick=async()=>{
const n=name.value.trim();if(!n||!el('lt').value)return note('请填写方案名称和有效参数');
if(db.items.some(i=>i.name===n)&&armed!=='s'+n){armed='s'+n;return note('再次点击保存方案，将覆盖「'+n+'」')}
armed='';
if(!ready||!migrated)return note('方案读取失败，已暂停覆盖。');
el('save').disabled=true;
try{
 const before=db.items.find(i=>i.name===n),body={name:n,v:values()};
 const item=before?await api.store.update('figureLayouts',before.id,body,{updatedAt:before.updatedAt??null}):await api.store.create('figureLayouts',body);
 if(!item)throw Error('该方案已被移除，请重新打开组图。');
 db.items=[item,...db.items.filter(i=>i.name!==n)];
 write({...db,draft:body.v},'已保存「'+n+'」');menu(n);
}catch(e){note(e.message)}finally{el('save').disabled=false}
};
el('remove').onclick=async()=>{
 const n=list.value,item=db.items.find(x=>x.name===n);if(!ready||!migrated||!item||!confirm('将组图方案「'+n+'」移入回收站？已保存的单图和当前参数会保留。'))return;
 try{
  if(!await api.store.remove('figureLayouts',item.id,{updatedAt:item.updatedAt??null}))throw Error('方案已发生变化。');
  db.items=db.items.filter(x=>x.id!==item.id);menu();name.value='';note('组图方案已移入回收站，当前参数仍保留');
 }catch(e){note(e.message)}
};
async function reloadLayouts(){
 const records=await api.store.list('figureLayouts');
 if(ready&&!migrated){
   for(const item of db.items){
    if(!item?.name||!Array.isArray(item.v))throw Error('本地方案格式异常，原始数据已保留。');
    if(records.some(r=>r.name===item.name&&JSON.stringify(r.v)===JSON.stringify(item.v)))continue;
    let title=item.name;
    while(records.some(r=>r.name===title))title+=' (副本)';
    records.unshift(await api.store.create('figureLayouts',{name:title,v:item.v}));
   }
   migrated=true;
   if(db.items.length)write({items:records,draft:db.draft},'已将原有排版方案纳入备份');
 }
 db.items=records;menu(list.value);
}
try{await reloadLayouts()}catch(e){note(e.message)}
apply(db.draft);
studio=await window.FigureStudio.install(root,()=>{
 const tags=[...paper.children].map(node=>node.firstChild?.textContent||'');
 return {cw,ch,boxes,ids:refs(),selection:[...sel],index:sel[0],valid:!!el('lt').value,tags,labelSize:el('fontPt').valueAsNumber||9,numbering:!el('mode').selectedIndex};
},(i,id)=>{
 if(!el('lt').value||!boxes[i])throw Error('请先检查组图尺寸和层数。');
 const ids=refs();
 if(ids[i]===id)return;
 remember();ids[i]=id;binding.value=JSON.stringify(ids);change();
});
host.refreshFigures=async()=>{await reloadLayouts();await studio.refresh()};
}}})();
