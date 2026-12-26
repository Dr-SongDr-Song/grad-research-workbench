;(function(){
const anchor=document.querySelector('#figure-export'),btn=anchor.cloneNode(false)
btn.id='origin-launch';btn.title='Origin 绘图';btn.setAttribute('aria-label',btn.title);btn.innerHTML='↗ <span>Origin 绘图</span>';btn.style.cssText='margin:4px 10px;padding:9px;border:0;border-radius:8px;background:#146962;color:white;cursor:pointer;flex:none;-webkit-app-region:no-drag'
anchor.before(btn)
const box=document.createElement('dialog')
box.id='ogplot'
box.innerHTML=`<style>
#ogplot{width:min(890px,92vw);padding:24px;border:none;border-radius:18px;background:white;color:#163a44;font:14px/1.6 "Microsoft YaHei";box-shadow:0 20px 90px #1235}#ogplot::backdrop{background:#102b4066}
#ogplot :is(button,input,select,textarea){font:inherit;border:1px solid #cededd;border-radius:8px;background:white;padding:7px 10px;color:inherit;box-sizing:border-box;max-width:100%}
#ogplot button{cursor:pointer}#ogplot button:hover{border-color:teal}#ogplot button:disabled{opacity:.5}
#ogplot .go{background:#106c63;color:white}#ogplot main{display:grid;grid-template-columns:220px 1fr;gap:20px;margin:16px 0}
#ogplot section{min-width:0}#ogplot aside{background:#f1f7f6;padding:14px;border-radius:12px}
#ogplot aside>*{width:100%;margin-bottom:8px}#ogplot textarea{width:100%;font:14px/2 Consolas,monospace;white-space:pre;tab-size:12;margin:10px 0;resize:vertical}
#ogplot small{color:#57747b}#ogplot footer{overflow-wrap:anywhere}#ogplot input[type=color]{padding:2px;width:35px;height:26px;vertical-align:middle}
</style><button style="float:right" id="close">关闭</button><strong style="font-size:21px">Origin 绘图</strong>　<small>本地生成 · 可编辑工程 + PNG</small>
<main><aside>模板库<select id="preset"></select>绘图类型<select id="kind"><option value="202">点线图</option><option value="200">折线图</option><option value="201">散点图</option><option value="203">柱状图</option></select>
X 轴标题<input id="x">Y 轴标题<input id="y">字号<select id="size"><option>14</option><option>16</option><option selected>18</option><option>20</option><option>22</option></select>线宽档位<select id="width"><option>1</option><option>1.5</option><option selected>2</option><option>3</option></select>
<button id="native">导入可信 .otpu</button><small id="tpl"></small><button id="clear">恢复内置样式</button></aside>
<section><button id="demo">填入示例</button> <button id="load">导入 CSV / TXT</button><input hidden type="file" id="file" accept=".csv,.txt,.tsv">
<p>从 Excel 粘贴含表头的数据，首列 X，其余每列一个样品。</p>
<textarea rows="7" placeholder="Temperature    SampleA    SampleB&#10;200             12      18"></textarea>
<div id="summary"></div><div id="colors"></div><p><small>折线和点线图沿用同名样品已选颜色，分组柱图使用 Origin 默认填色。原生模板优先使用文件中的样式和轴标题，请匹配图种。仅支持共用数值 X 的完整数据表。</small></p>
<input id="name" placeholder="我的模板名称"> <button id="save">另存模板</button> <button id="del">删除自定义</button>
<p><button class="go" id="run">生成 Origin 工程和图片</button></p><footer></footer></section></main>`
document.body.append(box)
const q=s=>box.querySelector(s),el=id=>q('#'+id),say=t=>q('footer').textContent=t,area=q('textarea'),sel=el('preset')
btn.onclick=()=>box.showModal();el('close').onclick=()=>box.close()
const built=[['转化率',202,'Temperature (°C)','Conversion (%)'],['选择性',203,'Sample index','Selectivity (%)'],['稳定性',202,'Time (h)','Conversion (%)'],['XRD · 叠加',200,'2θ (°)','Intensity (a.u.)'],['Raman',200,'Raman shift (cm⁻¹)','Intensity (a.u.)'],['H₂-TPR',200,'Temperature (°C)','Signal (a.u.)'],['UV-vis',200,'Wavelength (nm)','Absorbance (a.u.)'],['BET',202,'Relative pressure','Volume (cm³/g)'],['数据散点',201,'X','Y']].map(([name,kind,x,y])=>({name,kind,x,y,size:18,width:2}))
let saved=JSON.parse(localStorage.ogPresets||'[]'),palette=new Map(JSON.parse(localStorage.ogColors||'[]')),native=null
function apply(){const t=built.concat(saved)[sel.selectedIndex];for(const k of ['kind','x','y','size','width'])el(k).value=t[k];native=t.native;el('tpl').textContent=native?.name||'';el('name').value=sel.selectedIndex<built.length?'':t.name;el('del').disabled=sel.selectedIndex<built.length;say('')}
function refresh(i){sel.replaceChildren(...built.concat(saved).map(t=>new Option(t.name)));sel.selectedIndex=i;apply()}
sel.onchange=apply;refresh(0)
const config=()=>({kind:+el('kind').value,x:el('x').value.trim(),y:el('y').value.trim(),size:+el('size').value,width:+el('width').value,native})
el('save').onclick=()=>{const name=el('name').value.trim();if(!name||built.concat(saved).some(t=>t.name===name))return say('请填写新的模板名称');saved.push({name,...config()});localStorage.ogPresets=JSON.stringify(saved);refresh(built.length+saved.length-1);say('已保存模板，未保存实验数据。')}
el('del').onclick=()=>{if(sel.selectedIndex>=built.length&&confirm('删除所选模板？')){saved.splice(sel.selectedIndex-built.length,1);localStorage.ogPresets=JSON.stringify(saved);refresh(0)}}
el('native').onclick=async()=>{try{const t=await window.ogBridge.template();if(t){native=t;el('tpl').textContent=t.name;el('name').value=t.name}}catch(e){say(e.message)}}
el('clear').onclick=()=>{native=null;el('tpl').textContent=''}
const parse=()=>{const lines=area.value.trim().split(/\r?\n/),sep=lines[0].includes('\t')?'\t':lines[0].includes(',')?',':/\s+/
const names=lines.shift().split(sep).map(v=>v.trim())
if(names.length<2||names.some(v=>!v)||new Set(names).size!==names.length||!lines.length)throw Error('需要表头和数据，各列名称不可重复')
const rows=lines.map((l,i)=>{const cells=l.split(sep);if(cells.length!==names.length||cells.some(v=>!v.trim()||!Number.isFinite(+v)))throw Error('第 '+(i+2)+' 行有空值、非数字或列数不一致');return cells.map(Number)})
return {names,rows}}
function update(){el('colors').replaceChildren();say('');try{const {names,rows}=parse();el('summary').textContent=rows.length+' 行 · '+(names.length-1)+' 组数据'
names.slice(1,64).forEach((s,i)=>{const a=document.createElement('input');a.type='color';a.value=palette.get(s)||['#3668ad','#d55448','#239586','#df9735','#8560ae','#52616b'][i%6];a.onchange=()=>{palette.set(s,a.value);localStorage.ogColors=JSON.stringify([...palette])};el('colors').append(a,' '+s+'　')})}catch(e){el('summary').textContent=e.message}}
area.oninput=update;el('demo').onclick=()=>{if(area.value&&!confirm('用模拟数据替换当前输入？'))return;area.value='Temperature\tSampleA\tSampleB\n200\t12\t18\n250\t28\t42\n300\t57\t74\n350\t76\t90';update()}
el('load').onclick=()=>el('file').click();el('file').onchange=async e=>{if(e.target.files[0]){area.value=await e.target.files[0].text();update();e.target.value=''}}
el('run').onclick=async()=>{try{const data=parse(),colors=[...el('colors').children].map(a=>a.value.slice(1).match(/../g).map(h=>parseInt(h,16)).join(','));el('run').disabled=true;say('Origin 正在绘制，请稍候…');say('已保存至 '+await window.ogBridge.plot({...config(),...data,colors,custom:native?.id}))}catch(e){say(e.message)}finally{el('run').disabled=false}}
})()

