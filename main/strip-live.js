'use strict'
const grip=document.querySelector('aside'),surface=document.getElementById('live')
let state,data={},page=0,paint
function show(){
 if(!state)return
 const {pages,free,docked,theme,compact,groups,items}=state
 document.body.className='strip '+(docked?'docked ':'panel ')+(free?'free ':'')+theme
 const alpha=Math.max(0,Math.min(1,(100-(Number.isFinite(state.transparency)?state.transparency:100))/100))
 document.body.style.setProperty('--strip-alpha',String(alpha))
 surface.className='band '+theme+(compact?' compact':'')
 grip.className=pages.length>1?'paged':''
 grip.textContent=free?'⠿':pages.length>1?String(page+1):''
 grip.title=free?'拖动调整位置':pages.length>1?'第 '+(page+1)+' / '+pages.length+' 页 · 单击切换，悬停暂停':'右键打开监控与排列'
 paint=makeBand(surface,groups,items,pages[page],window.band.open)
 paint(data)
}
function rotate(delta){
 if(state?.pages.length>1){page=(page+state.pages.length+delta)%state.pages.length;show()}
}
grip.onclick=()=>rotate(1)
document.addEventListener('wheel',e=>rotate(e.deltaY>0?1:-1))
window.addEventListener('resize',()=>paint?.(data))
setInterval(()=>{if(!document.body.matches(':hover')&&!document.querySelector('button:focus-visible'))rotate(1)},6000)
window.band.onStyle(next=>{if(JSON.stringify(state?.groups)!==JSON.stringify(next.groups)||page>=next.pages.length)page=0;state=next;show()})
window.band.onData(v=>{data=v;paint?.(data)})
