'use strict'
const $=id=>document.getElementById(id)
const dom=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
const btn=(s,title,f)=>{const e=dom('button','',s);e.title=title;e.setAttribute('aria-label',title);e.onclick=f;return e}
const copy=x=>JSON.parse(JSON.stringify(x))
let base,items,groups,values,category=0,selected=null,source=null,drag=null,paint
const undoStack=[]
const state=()=>({groups:copy(groups),compact:$('compact').checked})
const ids=()=>groups.flat(2)
function message(text,bad=false){$('message').className=bad?'error':'';$('message').textContent=text}
function title(id){return items[id].label}
function updateReadings(){
 if(!items)return
 for(const n of $('choices').querySelectorAll('label')){
  const id=n.dataset.id,v=values[id],text=v?.value??'—',missing=text==='—'
  const output=n.querySelector('strong')
  output.textContent=missing?'暂无':text
  output.className=missing?'na':''
  n.title=[items[id].name,v?.note||'',missing?'尚无有效读数':''].filter(Boolean).join(' · ')
 }
 const n=Object.keys(items).filter(id=>values[id]&&values[id].value!=='—').length
 $('stats').textContent='当前有 '+n+' / '+Object.keys(items).length+' 项数据'
 paint?.(values)
}
function library(){
 const selectedSet=new Set(ids()),query=$('search').value.trim().toLowerCase()
 const cats=$('cats'),choices=$('choices')
 cats.replaceChildren();choices.replaceChildren()
 const nav=[['全部',base.categories.flatMap(c=>c[1])],...base.categories]
 nav.forEach(([name,list],i)=>{
  const short=name
  const b=btn(short,name,()=>{category=i;$('search').value='';choices.scrollTop=0;library()})
  b.classList.toggle('on',i===category)
  const n=list.filter(id=>selectedSet.has(id)).length
  if(n)b.append(dom('i','',n))
  cats.append(b)
 })
 for(const id of nav[query?0:category][1]){
  const {name,label}=items[id],on=selectedSet.has(id)
  if($('only').checked&&!on)continue
  if(query&&!(name+' '+label+' '+id).toLowerCase().includes(query))continue
  const row=dom('label','choice'),check=dom('input')
  row.dataset.id=id;check.type='checkbox';check.checked=on
  const parts=name.split(' · ')
  const text=dom('span','name',parts.shift())
  if(parts.length)text.append(dom('small','',parts.join(' · ')))
  const output=dom('strong')
  check.onchange=()=>toggle(id,check.checked)
  row.append(check,text,output)
  row.draggable=true
  row.ondragstart=e=>begin(e,{id})
  choices.append(row)
 }
 if(!choices.children.length)choices.append(dom('p','empty','没有匹配的指标'))
 updateReadings()
}
function place(){
 const row=$('slots')
 const top=row.scrollTop
 row.replaceChildren()
 const order=(i,j)=>{if(j<0||j>=groups.length||i===j)return;commit(()=>{const p=groups.splice(i,1)[0];groups.splice(j,0,p);selected=[j,0]})}
 groups.forEach((pair,i)=>{
  const box=dom('div','pair'),handle=dom('button','handle',String(i+1).padStart(2,'0'))
  handle.title='拖动整列调整顺序';handle.draggable=true;handle.ondragstart=e=>begin(e,{column:i})
  const ops=dom('div','ops')
  const up=btn('↑','向左移动一列',()=>order(i,i-1)),down=btn('↓','向右移动一列',()=>order(i,i+1))
  up.disabled=i===0;down.disabled=i===groups.length-1
  const flip=btn('⇅','上下两行对调',()=>commit(()=>{pair.reverse();selected=[i,0]}))
  const remove=btn('×','移除空列',()=>commit(()=>{groups.splice(i,1);selected=null}))
  ops.append(up,down,pair.flat().length?flip:remove)
  box.append(handle)
  box.ondragover=e=>{if(drag&&drag.column!=null){e.preventDefault();box.classList.add('over')}}
  box.ondragleave=e=>{if(!box.contains(e.relatedTarget))box.classList.remove('over')}
  box.ondrop=e=>{if(drag?.column!=null){e.preventDefault();box.classList.remove('over');order(drag.column,i);drag=null}}
  pair.forEach((list,j)=>{
   const cell=dom('div','cell'+(list.length?' filled':''))
   cell.dataset.i=i;cell.dataset.j=j
   cell.setAttribute('role','group');cell.tabIndex=0
   cell.setAttribute('aria-label','第 '+(i+1)+' 列'+(j?'下行':'上行'))
   cell.classList.toggle('selected',selected?.[0]===i&&selected[1]===j)
   if(!list.length)cell.append(dom('span','empty','＋ 放置指标'))
   list.forEach((id,k)=>{
    const chip=dom('span','chip',title(id))
    chip.dataset.id=id;chip.title=items[id].name+' · 拖动换位或点选后再点目标格'
    chip.draggable=true;chip.tabIndex=0
    chip.classList.toggle('pickedItem',source===id)
    chip.ondragstart=e=>begin(e,{id})
    const pick=e=>{
     e.stopPropagation()
     if(source&&source!==id){move(source,i,j,k);return}
     source=source===id?null:id;selected=[i,j];place()
     message(source?'已选 '+title(id)+'，点目标格移动，点另一项交换，Esc 取消。':'已取消移动。')
    }
    chip.onclick=pick
    chip.onkeydown=e=>{if(e.target===chip&&['Enter',' '].includes(e.key)){e.preventDefault();pick(e)}}
    chip.append(btn('×','移除'+items[id].name,e=>{e.stopPropagation();toggle(id,false)}))
    cell.append(chip)
   })
   cell.onclick=()=>{if(source){move(source,i,j);return}selected=[i,j];place();message('在左侧勾选指标即可加入所选格。')}
   cell.onkeydown=e=>{if(e.target===cell&&['Enter',' '].includes(e.key)){e.preventDefault();cell.click()}}
   cell.ondragover=e=>{if(drag?.id){e.preventDefault();cell.classList.add('over')}}
   cell.ondragleave=e=>{if(!cell.contains(e.relatedTarget))cell.classList.remove('over')}
   cell.ondrop=e=>{
    if(!drag?.id)return
    e.preventDefault();e.stopPropagation();cell.classList.remove('over')
    const k=list.indexOf(e.target.closest('.chip')?.dataset.id)
    move(drag.id,i,j,k<0?undefined:k);drag=null
   }
   box.append(cell)
  })
  box.append(ops);row.append(box)
 })
 row.scrollTop=top
 $('target').textContent=selected?'第 '+(selected[0]+1)+' 列 · '+(selected[1]?'下行':'上行'):'自动填入空格'
}
function begin(e,info){
 drag=info;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',info.id||'column')
}
function find(id){
 for(let i=0;i<groups.length;i++)for(let j=0;j<2;j++){
  const k=groups[i][j].indexOf(id)
  if(k>=0)return [i,j,k]
 }
}
function move(id,i,j,k){
 const pos=find(id),row=groups[i][j]
 if(row[k]===id){source=null;place();return}
 if(!pos&&row.length>=3){message('该格已满，请选另一格。',true);library();return}
 if(pos&&k===undefined&&row.length>=3&&!(pos[0]===i&&pos[1]===j)){message('该格已有 3 项，可拖到其中一项上交换。',true);return}
 commit(()=>{
  if(pos){
   const old=groups[pos[0]][pos[1]]
   if(k!==undefined){old[pos[2]]=row[k];row[k]=id}
   else{old.splice(pos[2],1);row.push(id)}
  }else row.splice(k??row.length,0,id)
  selected=[i,j]
 })
}
function toggle(id,on){
 const pos=find(id)
 if(!on){
  if(pos)commit(()=>{groups[pos[0]][pos[1]].splice(pos[2],1);selected=[pos[0],pos[1]]})
  return
 }
 if(pos)return
 if(selected&&groups[selected[0]]?.[selected[1]]?.length<3){move(id,...selected);return}
 commit(()=>{
  let target
  for(const pair of groups){target=pair.find(r=>!r.length);if(target)break}
  if(target)target.push(id)
  else groups.push([[id],[]])
  selected=null
 })
}
function render(){
 place()
 const cols=[]
 groups.forEach((pair,index)=>{
  if(!pair.flat().length)return
  const width=pair.map(row=>{
   if(!row.length)return 0
   return row.reduce((sum,id)=>sum+items[id].width,0)
  })
  cols.push({index,w:Math.round(Math.max(64,...width)*($('compact').checked?.87:1))})
 })
 const live=$('live')
 live.classList.toggle('compact',$('compact').checked)
 paint=makeBand(live,groups,items,cols)
 $('summary').textContent=ids().length+' 项 · '+cols.length+' 列'
 $('undo').disabled=!undoStack.length
 $('apply').disabled=!ids().length
 library()
}
function commit(fn,previous=state()){
 undoStack.push(previous);if(undoStack.length>50)undoStack.shift()
 fn();source=null;render()
 message('已更新预览，点击“保存并应用”更新排列。')
}
function load(s){
 groups=copy(s.groups);$('compact').checked=s.compact
 selected=null;source=null;render()
}
async function init(){
 base=await window.studio.init()
 items=base.items;values=base.values
 window.studio.values(v=>{values=v;updateReadings()})
 for(const [i,p] of base.presets.entries())$('preset').add(new Option(p.name,i))
 $('preset').onchange=e=>{
  const p=base.presets[e.target.value]
  if(p)commit(()=>{selected=null;groups=copy(p.groups)})
  e.target.value=''
 }
 $('compact').onchange=()=>commit(()=>{},{...state(),compact:!$('compact').checked})
 $('add').onclick=()=>{
  if(groups.length>=Object.keys(items).length)return
  commit(()=>{groups.push([[],[]]);selected=[groups.length-1,0]})
  $('slots').scrollTop=$('slots').scrollHeight
 }
 $('undo').onclick=()=>{if(undoStack.length){load(undoStack.pop());message('已撤销上一步。')}}
 $('reset').onclick=()=>{undoStack.push(state());load(base);message('已还原到上次保存的排列。')}
 $('search').oninput=()=>{library();$('choices').scrollTop=0}
 $('only').onchange=library
 $('cancel').onclick=()=>window.studio.close()
 $('apply').onclick=async()=>{
  $('apply').disabled=true
  try{
   const saved=state()
   saved.groups=saved.groups.filter(pair=>pair.flat().length)
   const r=await window.studio.save({...saved,revision:base.revision})
   if(!r||r.error){message(r?.error||'写入失败，请重试。',true);return}
   Object.assign(base,saved,{revision:r.revision});undoStack.length=0;load(base)
   message(r.pages?'已保存并应用。'+(r.pages>1?'共 '+r.pages+' 页，可用滚轮切换。':''):r.on?'已保存，任务栏有可用空间时会自动显示。':'已保存，可在设置中开启任务栏常驻条。')
  }catch{message('保存未完成，请重新打开设置。',true)}
  finally{$('apply').disabled=!ids().length}
 }
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){selected=null;source=null;place();message('已取消选择。')}
  if(e.ctrlKey&&e.key.toLowerCase()==='z'&&e.target!==$('search'))$('undo').click()
 })
 document.addEventListener('dragend',()=>{drag=null;document.querySelectorAll('.over').forEach(n=>n.classList.remove('over'))})
 load(base)
}
init().catch(e=>{message('无法加载排列，请重新打开。',true);console.error(e)})
