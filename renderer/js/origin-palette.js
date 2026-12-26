'use strict';
// A small common palette and a name-to-swatch mapping, shared by both Origin entry points.
(() => {
  const key='rw.origin.colors.v1';
  const quick=[{"id": "T075", "code": "P075", "name": "Nature Elegant", "type": "分组对比", "chart": "折线图", "colors": ["#E64B35", "#4DBBD5", "#00A087", "#3C5488", "#F39B7F"]}, {"id": "T001", "code": "P001", "name": "Okabe-Ito Core", "type": "分组对比", "chart": "折线图", "colors": ["#0072B2", "#E69F00", "#009E73", "#D55E00", "#CC79A7"]}, {"id": "T072", "code": "P072", "name": "JAMA Clean", "type": "分组对比", "chart": "折线图", "colors": ["#374E55", "#DF8F44", "#00A1D5", "#B24745", "#79AF97"]}, {"id": "T014", "code": "P014", "name": "Earth Science", "type": "分组对比", "chart": "折线图", "colors": ["#2F4858", "#33658A", "#86BBD8", "#F6AE2D", "#F26419"]}, {"id": "T077", "code": "P077", "name": "Science Soft", "type": "分组对比", "chart": "折线图", "colors": ["#00A1D5", "#B24745", "#79AF97", "#6A6599", "#DF8F44"]}, {"id": "T012", "code": "P012", "name": "Muted Jewel", "type": "分组对比", "chart": "折线图", "colors": ["#355C7D", "#6C5B7B", "#C06C84", "#F67280", "#F8B195"]}, {"id": "T031", "code": "P031", "name": "Viridis", "type": "连续色阶", "chart": "热图", "colors": ["#472A7A", "#355F8D", "#228B8D", "#32B67A", "#95D840"]}, {"id": "T057", "code": "P057", "name": "RdBu", "type": "双向色阶", "chart": "热图", "colors": ["#A21328", "#EE9677", "#F6F7F7", "#81BAD8", "#1B5A9C"]}];
  let locked=false;
  const valid=c=>typeof c==='string' && /^#[A-Fa-f0-9]{6}(,#[A-Fa-f0-9]{6}){1,11}$/.test(c);
  const pref=()=>{
    try{
      const d=JSON.parse(localStorage.getItem(key));
      if(d && valid(d.value))return {name:String(d.name||'所选配色').slice(0,90),value:d.value,match:d.match!==false,pairs:Array.isArray(d.pairs)?d.pairs.filter(v=>Array.isArray(v)&&typeof v[0]==='string'&&v[0].length<=96&&Number.isInteger(v[1])&&v[1]>=0&&v[1]<12).slice(0,64):[]};
    }catch{}
    return {name:quick[0].name,value:quick[0].colors.join(','),match:true,pairs:[]};
  };
  function save(d){
    try{localStorage.setItem(key,JSON.stringify(d));window.DataCare?.flush()?.catch(()=>{});}
    catch{App.toast('未能记住本次配色，下次需要重新选择。','error');}
  }
  function remember(name,value,match=pref().match,reset=false){
    if(!valid(value))throw Error('请选择有效配色。');
    const d=pref();
    save({name:String(name||'所选配色').slice(0,90),value,match,pairs:reset||d.value!==value?[]:d.pairs});
  }
  function info(target){
    return target.source+' · 第 '+target.layer+' 层 · '+target.plots.length+' 个系列';
  }
  function plan(target,value,match,orderedByValue=false){
    if(!valid(value))throw Error('请重新选择配色。');
    const colors=value.split(','),n=target.plots.length;
    if(!n)throw Error('当前图层没有可换色的系列。');
    if(n>12)throw Error('当前图层超过 12 个系列，请拆分图层后配色。');
    if(n>colors.length)throw Error('图中有 '+n+' 个系列，当前只有 '+colors.length+' 色。请增加颜色或选择系列更少的图层。');
    const names=target.plots.map(p=>p.name.trim().normalize('NFC'));
    const d=pref();
    const canMatch=match && names.every(s=>s&&s!=='--') && new Set(names).size===n;
    const memo=new Map(!orderedByValue&&canMatch&&d.value===value?d.pairs:[]);
    const taken=new Set();
    const slots=names.map(name=>{
      const j=memo.get(name);
      if(j==null||j>=colors.length||taken.has(j))return -1;
      taken.add(j);return j;
    });
    const hits=taken.size;
    const reserved=new Set(memo.values());
    for(let i=0;i<n;i++)if(slots[i]<0){
      let j=colors.findIndex((_,k)=>!taken.has(k)&&!reserved.has(k));
      if(j<0)j=colors.findIndex((_,k)=>!taken.has(k));
      slots[i]=j;taken.add(j);
    }
    const note=orderedByValue?(n===1?'使用首色':'按数值对应颜色'):canMatch?(hits?hits+' 个同名样品':'按图中顺序'):(match?'名称不全或重复，按顺序':'按图中顺序');
    const ordered=slots.map(j=>colors[j]);
    const mapped=colors.filter((_,j)=>!taken.has(j));
    return {palette:ordered.concat(mapped).join(','),names,ordered,note,pairs:canMatch?names.map((s,i)=>[s,slots[i]]):[]};
  }
  async function inspect(){
    const bridge=window.api?.originStyle;
    if(!bridge?.inspectPalette)throw Error('请使用更新后的 Windows 工作台，若已打开请先退出并重启。');
    const reply=await bridge.inspectPalette();
    if(!reply?.ok)throw Error(reply?.error||'没有检测到 Origin 当前图窗。');
    return reply;
  }
  async function apply(settings,{name,expected,match=pref().match}={}){
    if(locked)throw Error('正在处理上一张图，请稍候。');
    locked=true;
    try{
      const target=await inspect();
      if(expected && expected.stamp!==target.stamp)throw Error('目标已变化。请刷新当前图窗，核对后再应用。');
      const p=plan(target,settings.palette,match,expected?.orderedPalette===settings.palette);
      const r=await window.api.originStyle.apply({...settings,palette:p.palette},target.stamp);
      if(!r?.ok)throw Error(r?.error||'未收到 Origin 的执行结果，请先核对图窗。');
      if(!r.partialColor && r.colored===target.plots.length){
        const value=settings.palette, old=pref();
        const prev=old.value===value?old.pairs:[];
        const entries=new Map([...p.pairs,...prev.filter(([s,j])=>!p.pairs.some(([t,k])=>t===s||k===j))]);
        save({name:String(name||quick.find(q=>q.colors.join(',')===value)?.name||'所选配色').slice(0,90),value,match,pairs:[...entries]});
      }
      return {...r,original:target,order:p.note};
    }finally{locked=false}
  }
  function only(palette,duplicate=false){
    return {palette,duplicate,scope:'active',fixed:false,lines:false,plots:false,text:false,usePage:false,useBox:false};
  }
  async function style(name,value,expected=null){
    remember(name,value);
    const ok=await App.navigate('originLayout');
    if(!ok||App.state.activePage!=='originLayout')return;
    const root=document.getElementById('page-originLayout').shadowRoot;
    root.getElementById('fgStyleTab').click();
    root.getElementById('osPalette').dispatchEvent(new CustomEvent('chosen',{detail:{name,value,expected}}));
  }
  window.OriginPalette={quick,pref,valid,inspect,apply,only,style,plan,info,remember};
})();
