'use strict'

// TrayBand sends physical pixels. Use the shell's current DPI even during a
// display transition when Electron still reports the previous logical screen.
module.exports = function placement(cfg,m) {
 if (!cfg.on || m.length<10 || (cfg.auto!==false && m[4])) return null
 const [edge,top,sw,sh,,,,bottom,left,dpi]=m
 if (!(dpi>0 && sw>0 && sh>0)) return null
 const dip=px=>Math.round(px*96/dpi)
 const W=dip(sw), H=dip(sh)
 const free=!!cfg.free, docked=!free&&!cfg.above
 const trayOK=edge>0 && edge<=sw && top>=0 && bottom<=sh && bottom>top
 // Wait out shell restarts and auto-hide animations. A guessed location can
 // cover the notification buttons or leave a detached strip on the desktop.
 if (!free && !trayOK) return null
 const right=trayOK?Math.floor(edge*96/dpi)-6:W-6
 const height=docked?Math.min(40,Math.floor((bottom-top)*96/dpi)-3):40
 if (height<30 || (docked && (left<0||left>=edge))) return null
 const leftPx=Number.isFinite(left)&&left>0&&left<edge?left:0
 const budget=(docked?Math.min(1600,right-Math.ceil(leftPx*96/dpi)-6):W)-16
 if(budget<76)return null
 const requested=cfg.widths
 const total=requested.reduce((n,w)=>n+w,0)
 const compact=!!cfg.compact||total>budget
 const factor=compact?.87:1
 const pages=[]
 let page=[],sum=0,max=0
 for(let i=0;i<requested.length;i++){
  const w=Math.min(budget,Math.round(requested[i]*factor))
  if(w<Math.round(requested[i]*.68))return null
  if(sum+w>budget&&page.length){pages.push(page);page=[];sum=0}
  page.push({index:i,w})
  sum+=w;max=Math.max(max,sum)
 }
 if(page.length)pages.push(page)
 if(!pages.length)return null
 const width=16+max
 const x=free&&Number.isInteger(cfg.x)?cfg.x:right-width
 const y=free&&Number.isInteger(cfg.y)?cfg.y:
   docked?Math.round((top+bottom)*48/dpi-height/2):dip(top)-height-4
 return {
  bounds:{x:Math.max(0,Math.min(W-width,x)),y:Math.max(0,Math.min(H-height,y)),width,height},
  style:{pages,compact,free,docked,theme:cfg.theme||'auto',transparency:Number.isFinite(cfg.transparency)?cfg.transparency:100}
 }
}
