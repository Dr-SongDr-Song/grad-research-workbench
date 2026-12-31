'use strict'
function makeBand(root,groups,items,cols,open){
 const node=(tag,cls,text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n}
 const views=[]
 root.replaceChildren()
 for(const {index,w} of cols){
  const col=node('div','bandCol')
  col.style.width=w+'px';root.append(col)
  for(const row of groups[index]){
   const el=node('div','bandRow')
   col.append(el)
   if(!row.length)continue
   if(row.length>1)el.classList.add('multi')
   for(const id of row){
    const item=items[id],label=item.label
    const btn=node('button','')
    btn.type='button'
    if(!open){btn.tabIndex=-1;btn.style.cursor='default'}
    else btn.onclick=()=>open(id)
    if(label)btn.append(node('span','key',label))
    const box=node('span','val'),num=node('b','')
    box.append(num);btn.append(box);el.append(btn)
    views.push({id,item,btn,box,num})
   }
  }
 }
 return data=>{
  for(const {id,item,btn,num} of views){
   const v=data[id]||{},raw=v.value??'—'
   num.textContent=raw
   btn.classList.toggle('warn',!!v.alert)
   btn.classList.toggle('muted',raw==='—')
   btn.title=[item.name,raw==='—'?'暂无读数':raw,v.note,open?'单击打开模块，右键调整排列':''].filter(Boolean).join('  ·  ')
   btn.setAttribute('aria-label',btn.title)
  }
  const scales=views.map(({box,num})=>Math.min(1,box.clientWidth/Math.max(1,num.offsetWidth)))
  views.forEach(({num},i)=>{num.style.transform='scaleX('+scales[i]+')'})
 }
}
