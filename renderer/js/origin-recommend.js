'use strict';
// Local only. A recommendation is a view of the palette library, never a stored palette.
(function(){
  const clean=s=>String(s??'').trim().normalize('NFKC').replace(/\s+/g,' ').replace(/[−–]/g,'-');
  const generic=/^(?:--|[XY]\d*|col(?:umn)?[ _-]*[a-z0-9]+|(?:intensity|signal|counts|absorbance|强度|吸光度)(?:\s*[\[(].*[\])])?|(?:series|系列|plot|曲线|数据)[ _-]*\d+)$/i;
  // Require a physical unit or an explicit pH label. Never rank sample IDs or formula subscripts.
  function quantities(s){
    const list=[];
    const rx=/(?:\bpH\s*[:=]?\s*([+-]?\d+(?:\.\d+)?)|([+-]?\d+(?:\.\d+)?)\s*(wt\.?\s*%|at\.?\s*%|mol\s*%|vol\s*%|%|(?:°\s*C|K|摄氏度|mg\s*\/\s*[lL]|g\s*\/\s*[lL]|mmol\s*\/\s*[lL]|mol\s*\/\s*[lL]|mM|μM|M|ppm|分钟|小时|min|mins|h|hr|hrs|秒|s)(?![a-zA-Z])))/gi;
    for(const m of s.matchAll(rx)){
      let raw=m[1]||m[2];
      let prefix=s.slice(0,m.index);
      if(m[3]&&/^[SHKM]$/.test(m[3])&&/[a-zA-Z]$/.test(prefix))continue;
      if(m[2]&&raw.startsWith('-')&&/[\p{L}\d)]$/u.test(prefix)){prefix+='-';raw=raw.slice(1);}
      const unit=(m[3]||'pH').replace(/[.\s]/g,'').replace(/^摄氏度$/,'°C').replace(/^分钟$|^mins$/,'min').replace(/^小时$|^hrs?$/,'h').replace(/^秒$/,'s');
      const type=unit==='pH'?'pH':/^(°C|K)$/i.test(unit)?'温度':/^(h|min|s)$/i.test(unit)?'时间':unit.endsWith('%')?'含量':'浓度';
      list.push({number:Number(raw),unit,type,stem:clean(prefix+'◊'+s.slice(m.index+m[0].length)).replace(/\s/g,'')});
    }
    return list;
  }
  function detectOrder(names){
    if(names.length<2)return null;
    const found=names.map(quantities);
    for(const item of found[0]){
      const items=found.map(row=>row.find(v=>v.unit===item.unit&&v.stem===item.stem));
      if(items.some(v=>!v||!Number.isFinite(v.number)))continue;
      const values=items.map(v=>v.number);
      if(new Set(values).size!==names.length)continue;
      const sorted=values.slice().sort((a,b)=>a-b);
      return {type:item.type,unit:item.unit,values,ranks:values.map(v=>sorted.indexOf(v)),low:sorted[0],high:sorted.at(-1)};
    }
    return null;
  }
  const rgb=h=>h.slice(1).match(/../g).map(c=>parseInt(c,16));
  const toHex=a=>'#'+a.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('').toUpperCase();
  const paint=(list,t)=>{
    const i=Math.min(1,Math.max(0,t))*(list.length-1),j=Math.floor(i),next=rgb(list[Math.min(j+1,list.length-1)]);
    return toHex(rgb(list[j]).map((c,k)=>c+(next[k]-c)*(i-j)));
  };
  // Approximate visible separation in OKLab, after sRGB linearization.
  function features(c){
    const [r,g,b]=rgb(c).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
    const l=Math.cbrt(.41222147*r+.53633254*g+.05144599*b);
    const m=Math.cbrt(.2119035*r+.68069955*g+.10739696*b);
    const s=Math.cbrt(.08830246*r+.28171884*g+.6299787*b);
    return {lab:[.210454*l+.793618*m-.004072*s,1.977998*l-2.428592*m+.450594*s,.025904*l+.782772*m-.808676*s],
            contrast:1.05/(.05+.2126*r+.7152*g+.0722*b)};
  }
  const distance=([l,a,b],[m,x,y])=>Math.hypot(l-m,a-x,b-y);
  function recommend(target,library){
    const plots=target.plots,n=plots.length;
    if(!n)throw Error('当前图层没有可识别的系列。');
    const names=plots.map(p=>clean(p.name)).map(s=>s==='--'?'':s);
    const good=names.filter(s=>s&&!generic.test(s));
    const different=new Set(good).size,known=different===n;
    const count=known?n+' 个样品':n+' 个系列';
    const unresolved=names.filter(s=>!s||generic.test(s)).length;
    const notes=[];
    if(unresolved)notes.push(unresolved===n?'可在 Origin 的 Y 列长名称中填写样品名':unresolved+' 个系列缺少明确样品名');
    if(good.length>different)notes.push(different+' 个不同名称，有重名，按系列区分');
    if(target.totalPlots>n)notes.push('略过 '+(target.totalPlots-n)+' 个不支持的系列');
    const kinds=plots.map(p=>p.type===201?'散点图':[203,215].includes(p.type)?'柱状图':'折线图');
    const chart=kinds[0],mixed=new Set(kinds).size>1;
    if(mixed)notes.push('混合图按首个系列预览');
    const unitOrder=known?detectOrder(names):null;
    const mode=n===1?'single':unitOrder?'series':n===2?'pair':'samples';
    const reason=mode==='series'?unitOrder.type+'从低到高配色，保留图中顺序':
      mode==='single'?'单个系列，推荐 3 种单色':
      mode==='pair'?'两组对比，优先选容易区分的双色':
      n>5?'多组对比，扩展到 '+n+' 色':known?'不同样品对比，每个样品一种颜色':'按图中顺序，每个系列一种颜色';
    const result={count,n,known,notes,reason,chart,mode,order:unitOrder,items:[]};
    if(n>12){result.reason='当前图层有 '+n+' 个可换色系列，最多支持 12 个。请分层后重新识别。';return result;}
    const byId=new Map(library.map(p=>[p.id,p]));
    const palette=id=>byId.get(id);
    const info=new Map();
    function feat(c){if(!info.has(c))info.set(c,features(c));return info.get(c)}
    function add(base,colors,caption,extended=false){
      result.items.push({id:'R'+result.items.length,name:base.name+(extended?' · 扩展':''),type:'Origin 推荐',
        code:base.code||'',chart,colors,caption,originPick:true});
    }
    if(mode==='single'){
      for(const [id,caption] of [['T001','深蓝'],['T075','朱红'],['P04','松绿']]){
        const base=palette(id);add(base,base.colors.slice(0,2),caption);
      }
    }else if(mode==='series'){
      const ramps=chart==='柱状图'?[['T031','蓝绿'],['T044','橙红'],['T037','蓝色']]:[['T031','蓝绿'],['T033','紫橙'],['P17','蓝色']];
      for(const [id,caption] of ramps){
        const base=palette(id),c=base.colors;
        let left=0,right=1;
        const threshold=chart==='柱状图'?1.38:2.05;
        while(left<.42&&feat(paint(c,left)).contrast<threshold)left+=.025;
        while(right>.58&&feat(paint(c,right)).contrast<threshold)right-=.025;
        // Map sorted levels back to the original plot indices without moving data.
        add(base,unitOrder.ranks.map(r=>paint(c,left+(right-left)*r/(n-1))),caption,n>c.length);
      }
    }else{
      const families=n===2?
        [['T001','蓝橙'],['T071','蓝红'],['T008','绿橙']]:
        chart==='柱状图'?[['T075','冷暖'],['T003','柔和'],['T001','鲜明']]:
        [['T001','鲜明'],['T073','沉稳'],['T075','冷暖']];
      for(const [id,caption] of families){
        const base=palette(id),extended=n>base.colors.length;
        const sources=[id,...(id==='T001'?['P16','T100','T013','P01']:id==='T075'?['T077','P06','T011','T012']:['T072','T003','T028','P07'])];
        const pool=extended?[...new Set(sources.flatMap(k=>palette(k).colors))]:base.colors;
        const colors=base.colors.slice(0,Math.min(n,2));
        // Prefer the original scheme, supplement long lists with distinct colors from the library.
        const threshold=chart==='柱状图'?1.55:2.3;
        while(colors.length<n){
          let best=null,score=-1;
          for(const c of pool){
            if(colors.includes(c))continue;
            const {lab,contrast}=feat(c);
            const nearest=Math.min(...colors.map(k=>distance(lab,feat(k).lab)));
            const rank=nearest*Math.min(1,contrast/threshold)+(base.colors.includes(c) ? .095 : 0);
            if(rank>score){best=c;score=rank}
          }
          if(!best)throw Error('可选颜色不足，请减少当前图层的系列数。');
          colors.push(best);
        }
        if(!extended)colors.sort((a,b)=>base.colors.indexOf(a)-base.colors.indexOf(b));
        add(base,colors,caption,extended);
      }
    }
    return result;
  }
  if(typeof module!=='undefined'&&module.exports)module.exports={recommend,detectOrder};
  else window.OriginRecommend={recommend,detectOrder};
})();
