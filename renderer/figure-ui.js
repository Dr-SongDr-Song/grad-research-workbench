;(()=>{
const dialog=document.createElement('dialog')
dialog.style.cssText='width:420px;padding:24px;border:none;border-radius:16px;color:#17374a;background:white;box-shadow:0 16px 60px #1234'
dialog.innerHTML=`<button class="btn" style="float:right">关闭</button><h2 style="margin:0 0 20px">论文图片导出</h2>
<button type="button" style="cursor:pointer;width:100%;padding:32px 8px;border:2px dashed #67a8ab;border-radius:12px;background:#eff9f8;color:#116863;font:inherit">拖入或点击选择 PPT、PPTX、PDF</button>
<input type="file" accept=".ppt,.pptx,.pdf" hidden>
<p>每页导出一张 600 dpi PNG，自动裁白边。</p>
<div style="font-size:13px;line-height:1.7;overflow-wrap:anywhere" role="status">图片保存在源文件旁的「文件名_高清图片」文件夹，完成后自动打开。</div>`
document.body.append(dialog)
const [close,drop]=dialog.querySelectorAll('button'),input=dialog.querySelector('input'),status=dialog.querySelector('div')
document.getElementById('figure-export').onclick=()=>dialog.showModal()
close.onclick=()=>dialog.close()
drop.onclick=()=>input.click()
input.onchange=()=>{run(input.files[0]);input.value=''}
dialog.ondragover=e=>e.preventDefault()
dialog.ondrop=e=>{e.preventDefault();e.stopPropagation();if(e.dataTransfer.files.length===1)run(e.dataTransfer.files[0]);else if(!drop.disabled)status.textContent='请每次拖入一个文件。'}
async function run(file){
 if(!file||drop.disabled)return
 drop.disabled=true
 status.textContent='正在导出 '+file.name+'，请稍候…'
 try{
 const r=await window.figureExport(file)
 status.textContent=r.error?'导出失败，'+r.error:'已导出 '+r.count+' 张图片至 '+r.folder
 }catch(e){status.textContent='导出失败，'+e.message}
 finally{drop.disabled=false}
}
})()
