(()=>{window.OriginLayout={render(){const host=document.getElementById('page-originLayout');if(host.shadowRoot)return;const root=host.attachShadow({mode:'open'});root.innerHTML="<style>.wrap{max-width:820px;margin:4vh auto;padding:16px;background:#f4f7fa;color:#193449;font:16px/1.7 \"Microsoft Yahei\",sans-serif}section{background:white;padding:22px;border-radius:16px;margin:16px 0}#fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:14px}input,textarea,button{box-sizing:border-box;padding:9px;border:1px solid #becfd7;border-radius:7px;width:100%;font-size:16px}button{background:#076967;color:white;width:auto;cursor:pointer}#paper{position:relative;background:white;box-shadow:0 2px 14px #18344930;margin:24px auto}#paper div{position:absolute;background:#e3f4f0;border:1px solid teal;box-sizing:border-box;display:grid;place-items:center;overflow:hidden}textarea{font:13px monospace}b,h2{color:#076967}table{width:100%;text-align:center}summary{cursor:pointer}select{width:100%;padding:9px;border:1px solid #becfd7;border-radius:7px}button:hover{background:#125452}#notice{color:#075b58}label{display:block}#fields{gap:12px}.actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}#remove{background:#8b4545}button:disabled{opacity:.5}h1{font-size:24px;margin:0 0 10px}.wrap{margin:0 auto;color-scheme:light}*{box-sizing:border-box}</style><div class=\"wrap\">\n<h1>Origin 2024 · 组图排版</h1>\n<section><b>我的排版方案</b> · 有效参数自动保存在本机\n<select id=\"list\" aria-label=\"已保存的方案\"></select>\n<label>方案名称<input maxlength=\"60\" id=\"name\" placeholder=\"例如  论文三列两行\"></label>\n<div class=\"actions\"><button id=\"save\">保存方案</button><button id=\"reset\">恢复默认参数</button><button id=\"remove\">删除所选方案</button></div>\n<div id=\"notice\" role=\"status\"></div></section>仅用于每格一个独立二维图层的合并图。按图层编号从左到右、从上到下排列。双 Y、插图、联动图层请勿直接运行。\n<section>脚本直接调整图层。运行前请确认预览层数与合并图一致。不确定时，在 Origin 脚本窗口执行 <code>page.nlayers=;</code> 查询。</section><section><b>尺寸单位为 cm　｜　间距按坐标轴框边缘计算</b><p id=\"fields\"></p>\n<label>实际图层数（留空表示铺满，按编号连续排列）<input id=\"count\" type=\"number\" min=\"1\" step=\"1\" placeholder=\"自动\"></label><h2 id=\"size\"></h2><div id=\"paper\"></div><details><summary>查看每层位置（cm）</summary><table id=\"coords\"></table></details></section>\n<section><b>在 Origin 中应用</b>\n<ol><li>复制合并图窗口，在副本上操作。双击页面空白处，选左侧最上方的页面，进入 Print/Dimensions（打印/尺寸），单位选 cm，按上方画布宽高设置。若宽高联动，先解除锁定。</li>\n<li>激活副本，打开窗口 → 脚本窗口（Window → Script Window）。复制下方命令，粘贴后全选命令并按 Enter。脚本将图层单位设为页面百分比。</li>\n<li>核对图层顺序、刻度、图例和字号。文字重叠时加大对应间距，重新设置画布并运行新命令。导出时保留整个页面。</li></ol>\n<button id=\"copy\">复制 LabTalk 命令</button> <span id=\"msg\"></span><p><textarea id=\"lt\" readonly rows=\"7\"></textarea></p>若脚本未生效，可按位置表在各层 Size/Speed 中选 cm 手动填写。预览不含文字占位。</section>\n</div>";
const el=id=>root.getElementById(id);
el('fields').innerHTML='列数 行数 单图宽 单图高 水平间距 垂直间距 左边距 右边距 上边距 下边距'.split(' ').map((s,i)=>'<label>'+s+'<input type=number required min="'+(i<2?1:i<4?.01:0)+'" step="'+(i<2?1:.01)+'" value="'+[3,2,4.5,3.5,1.5,1.5,1.2,.3,.5,1][i]+'"></label>').join('');
function layout(c,r,w,h,x,y,l,a,t,b){
const W=l+a+c*w+(c-1)*x,H=t+b+r*h+(r-1)*y;
return [W,H,Array.from({length:c*r},(_,i)=>[l+i%c*(w+x),t+Math.floor(i/c)*(h+y),w,h])]}
el('size').insertAdjacentHTML('beforebegin','<section><b>子图题号</b>　<select id="fmt" style="font:inherit;padding:4px"><option>1</option><option>(1)</option><option>(a)</option><option>(A)</option><option>a</option><option>A</option></select>　起始序号 <input id="start" type="number" min="1" max="9999" required value="1" style="width:95px"><br>自定义题号（按图层顺序，用逗号隔开，留空自动编号）<input id="custom" placeholder="例如 (a), (b), (c1), (c2)">仅用于预览和位置表，LabTalk 仍按原图层号排版。</section>');
function render(){
let inputs=[...root.querySelectorAll('#fields input')],v=inputs.map(o=>o.valueAsNumber);
el('msg').textContent=el('lt').value=el('paper').innerHTML=el('coords').innerHTML='';
el('paper').style.height='0';
if(inputs.some(o=>!o.checkValidity())||v[0]*v[1]>100){el('size').textContent='请检查输入，最多预览 100 层';return}
let [W,H,rows]=layout(...v),p=el('paper');
let n=el('count').value===''?rows.length:el('count').valueAsNumber;if(!el('count').checkValidity()||n>rows.length){el('size').textContent='请增加行列数或检查实际图层数';return}rows.length=n;el('size').textContent=n+' 层 · 画布宽 '+W.toFixed(2)+' × 高 '+H.toFixed(2)+' cm';
p.style.width=Math.min(100,60*W/H)+'%';p.style.height='auto';p.style.aspectRatio=W+'/'+H;
if(!el('start').checkValidity()){el('size').textContent='起始序号请填写 1 至 9999 的整数';return}
const custom=el('custom').value.split(/[,，]/),fmt=el('fmt').value;
let code='',table='<tr><th>层</th><th>题号</th><th>左</th><th>上</th><th>宽</th><th>高</th></tr>';
rows.forEach((row,i)=>{
let k=el('start').valueAsNumber+i,letters='';
for(let j=k;j;j=Math.floor((j-1)/26))letters=String.fromCharCode(97+(j-1)%26)+letters;
const tag=document.createElement('span');
tag.textContent=custom[i]?.trim()||fmt.replace(/[1aA]/,m=>m==='1'?String(k):m==='a'?letters:letters.toUpperCase());
let vals=row.map((n,j)=>(100*n/(j%2?H:W)).toFixed(8));
let names=['left','top','width','height'];
p.innerHTML+='<div style="'+names.map((s,j)=>s+':'+vals[j]+'%').join(';')+'">'+tag.innerHTML+'</div>';
table+='<tr><td>'+(i+1)+'</td><td>'+tag.innerHTML+'</td>'+row.map(n=>'<td>'+n.toFixed(2)+'</td>').join('')+'</tr>';
code+='page.active='+(i+1)+';\nlayer.unit=1;\n'+[2,3,0,1].map(j=>'layer.'+names[j]+'='+Number(Number(vals[j]).toFixed(4))+';').join('\n')+'\n\n';
});
el('coords').innerHTML=table;el('lt').value=code+'page.active=1;';
}

el('copy').onclick=async()=>{let o=el('lt');if(!o.value)return;o.select();try{await navigator.clipboard.writeText(o.value);el('msg').textContent='已复制'}catch{el('msg').textContent='请按 Ctrl+C 复制'}};

const key='rw.origin.layout.v1',fields=[...root.querySelectorAll('#fields input'),el('count'),el('fmt'),el('start'),el('custom')],list=el('list'),name=el('name'),note=t=>el('notice').textContent=t;
const values=()=>fields.map(f=>f.value),defaults=values();
let db={items:[],draft:defaults},armed='',ready=true;
try{const saved=JSON.parse(localStorage.getItem(key));if(saved){if(!Array.isArray(saved.items)||!Array.isArray(saved.draft)||![11,14].includes(saved.draft.length))throw Error();db=saved}}catch{ready=false;note('无法读取本地方案，已暂停保存')}
function write(next,msg){
if(ready)try{localStorage.setItem(key,JSON.stringify(next));db=next;note(msg);return true}catch{}
note('本地保存失败，请检查存储空间和权限');return false}
function menu(selected=''){
list.replaceChildren(new Option('选择方案即可加载', ''));
for(const i of db.items)list.add(new Option(i.name,i.name));
list.value=selected;el('remove').disabled=!selected}
function apply(v){fields.forEach((f,i)=>f.value=v[i]??defaults[i]);render()}
function change(){armed='';render();if(el('lt').value)write({...db,draft:values()},'已自动记住当前参数');else note('参数无效，未保存')}
for(const f of fields)f.oninput=change;
name.oninput=()=>{armed='';note('')};
list.onchange=()=>{let item=db.items.find(x=>x.name===list.value);name.value=list.value;el('remove').disabled=!item;armed='';if(item){apply(item.v);change()}else note('')};
el('reset').onclick=()=>{menu();name.value='';apply(defaults);change()};
el('save').onclick=()=>{
const n=name.value.trim();if(!n||!el('lt').value)return note('请填写方案名称和有效参数');
if(db.items.some(i=>i.name===n)&&armed!=='s'+n){armed='s'+n;return note('再次点击保存方案，将覆盖「'+n+'」')}
armed='';if(write({items:[{name:n,v:values()},...db.items.filter(i=>i.name!==n)],draft:values()},'已保存「'+n+'」'))menu(n)};
el('remove').onclick=()=>{const n=list.value;if(!n)return;if(armed!=='d'+n){armed='d'+n;return note('再次点击删除，确认移除「'+n+'」')}
armed='';if(write({...db,items:db.items.filter(i=>i.name!==n)},'已删除方案，当前参数仍保留')){menu();name.value=''}};
menu();apply(db.draft);
}}})();