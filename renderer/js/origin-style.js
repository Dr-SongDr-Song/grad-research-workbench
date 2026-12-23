'use strict';
// Pure LabTalk generator. Every parameter is an enum, a bounded number or a validated layer index.
(function(factory){
  const lib=factory();
  if(typeof module!=='undefined'&&module.exports)module.exports=lib;else window.OriginStyle=lib;
})(function(){
  const fonts=['Arial','Times New Roman','Calibri','Cambria','Georgia','Verdana','Tahoma','Segoe UI','Consolas','宋体','微软雅黑','黑体','楷体','仿宋'];
  const initial={
    scope:'active',layers:'1',duplicate:true,fixed:true,
    usePage:false,pageW:8.5,pageH:6,useBox:false,boxW:'',boxH:'',boxL:'',boxT:'',
    axes:'xy',text:true,font:'Arial',tickFont:'',tickSize:8,labelFont:'',labelSize:9,legendFont:'',legendSize:8,tagFont:'',tagSize:10,axisBold:'',
    lines:true,axisWidth:.8,tickWidth:.8,minorWidth:.5,tickLength:'',minorLength:'',direction:'',gridWidth:'',minorGrid:'',
    plots:true,lineWidth:1.2,symbolSize:'',symbolEdge:'',errorWidth:'',errorCap:'',independent:false
  };
  const limits={
    pageW:['画布宽',.1,200],pageH:['画布高',.1,200],boxW:['图层宽',.01,200],boxH:['图层高',.01,200],boxL:['左边距',0,200],boxT:['上边距',0,200],
    tickSize:['刻度字号',1,200],labelSize:['轴标题字号',1,200],legendSize:['图例字号',1,200],tagSize:['子图题号字号',1,200],
    axisWidth:['坐标轴线宽',.05,40],tickWidth:['主刻度线宽',.05,40],minorWidth:['次刻度线宽',.05,40],
    tickLength:['主刻度长度',.1,80],minorLength:['次刻度长度',.1,80],gridWidth:['主网格线宽',.05,40],minorGrid:['次网格线宽',.05,40],
    lineWidth:['曲线线宽',.01,40],symbolSize:['符号大小',.1,120],symbolEdge:['符号边宽',1,100],errorWidth:['误差棒线宽',.1,40],errorCap:['端帽宽度',.1,80]
  };
  const enable={usePage:'pageW pageH',useBox:'boxL boxT boxW boxH',text:'tickSize labelSize legendSize tagSize',lines:'axisWidth tickWidth minorWidth tickLength minorLength gridWidth minorGrid',plots:'lineWidth symbolSize symbolEdge errorWidth errorCap'};
  const axes={xy:['x','y'],all:['x','y','x2','y2'],x:['x'],y:['y'],opposite:['x2','y2'],x2:['x2'],y2:['y2']};
  const axisNames={x:'xb',y:'yl',x2:'xt',y2:'yr'};
  const bad=s=>{throw Error(s)};
  function parseLayers(raw){
    const parts=String(raw).trim().replace(/[，、；;]/g,',').replace(/\s*[-~–—至]\s*/g,'-').split(/\s*,\s*|\s+/);
    const n=new Set();
    for(const v of parts){
      if(!/^\d{1,3}(-\d{1,3})?$/.test(v))bad('图层编号请填写正整数，支持 1,3-5 这样的范围。');
      const [a,b=a]=v.split('-').map(Number);
      if(a<1||a>b||b>100)bad('图层编号须在 1 到 100 内，范围请按从小到大填写。');
      for(let i=a;i<=b;i++)n.add(i);
    }
    return [...n].sort((a,b)=>a-b);
  }
  function checked(input){
    const o={...initial};
    for(const k of Object.keys(initial))if(Object.hasOwn(input,k))o[k]=input[k];
    for(const k of Object.keys(initial))if(typeof initial[k]==='boolean'&&typeof o[k]!=='boolean')bad('开关选项无效，请重新选择。');
    if(!['active','all','pick'].includes(o.scope)||!Object.hasOwn(axes,o.axes))bad('请选择目标图层和坐标轴。');
    const layers=o.scope==='pick'?parseLayers(o.layers):[];
    if(layers.length)o.layers=layers.join(',');
    for(const [flag,fields] of Object.entries(enable))for(const k of fields.split(' ')){
      if(!o[flag])continue;
      const [title,min,max]=limits[k],val=String(o[k]).trim();
      if(!val){o[k]='';continue;}
      if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(val)||Number(val)<min||Number(val)>max)bad(title+'应在 '+min+' 至 '+max+' 之间。');
      if(k==='symbolEdge'&&!Number.isInteger(Number(val)))bad('符号边宽比例应为整数。');
      o[k]=Number(Number(val).toFixed(4));
    }
    if(o.usePage&&(!o.pageW||!o.pageH))bad('请填齐画布宽度和高度，或关闭画布尺寸。');
    if(o.useBox){
      if(o.scope==='all'||layers.length>1)bad('请只选一个图层后再调整图层框，以免多个子图重叠。');
      if(['boxL','boxT','boxW','boxH'].every(k=>o[k]===''))bad('请填写至少一项图层框尺寸或位置。');
      if(o.usePage&&(Number(o.boxL)+Number(o.boxW)>o.pageW+.0001||Number(o.boxT)+Number(o.boxH)>o.pageH+.0001))bad('图层框超出了画布，请减小尺寸或边距。');
    }
    if(!['','0','1'].includes(o.axisBold)||!['','0','5','10','15'].includes(o.direction))bad('刻度选项无效。');
    for(const k of ['font','tickFont','labelFont','legendFont','tagFont'])if(o[k]!==''&&!(k!=='font'&&o[k]==='keep')&&!fonts.includes(o[k]))bad('请从列表里选择字体。');
    return {o,layers};
  }
  function build(input={},receipt=''){
    if(receipt!==''&&(typeof receipt!=='string'||!/^rw[a-f0-9]{16}$/.test(receipt)))bad('应用标识无效。');
    const {o,layers}=checked(input),targets=axes[o.axes];
    const code=[],notes=[],summary=[];
    let depth=0;
    const put=s=>code.push('  '.repeat(depth)+s);
    const block=(head,body)=>{put(head+' {');depth++;body();depth--;put('};');};
    const assign=(target,v)=>{if(v!=='')put(target+'='+v+';');};
    const fontFor=k=>o[k]==='keep'?'':o[k]||o.font;
    const font=(target,k)=>{const f=fontFor(k);if(f)put(target+'.font=font('+f+');');};
    const text=(name,k,size)=>{
      if(!fontFor(k)&&o[size]==='')return;
      block('if (exist('+name+',16)==16)',()=>{font(name,k);assign(name+'.fsize',o[size]);});
    };
    const hasText=o.text&&(['tickFont','labelFont','legendFont','tagFont'].some(k=>fontFor(k))||[o.tickSize,o.labelSize,o.legendSize,o.tagSize,o.axisBold].some(v=>v!==''));
    const hasLines=o.lines&&[o.axisWidth,o.tickWidth,o.minorWidth,o.tickLength,o.minorLength,o.direction,o.gridWidth,o.minorGrid].some(v=>v!=='');
    const hasPlot=o.plots&&[o.lineWidth,o.symbolSize,o.symbolEdge,o.errorWidth,o.errorCap].some(v=>v!=='');
    const scope=o.scope==='active'?'当前图层':o.scope==='all'?'全部二维图层':'第 '+layers.join('、')+' 层';
    if(o.usePage){
      summary.push(o.pageW+' × '+o.pageH+' cm');
      notes.push('画布尺寸作用于当前整张图页，所有子图都随页面变化。');
    }
    if(o.useBox){summary.push('图层框');notes.push('图层框按坐标轴边界计算，联动层和等比例坐标层跳过位置与尺寸调整。');}
    if(hasText)summary.push('文字');
    if(hasLines)summary.push('轴与刻度');
    if(hasPlot)summary.push('数据线条');
    if(hasPlot&&o.lineWidth!==''&&!Number.isInteger(o.lineWidth*10))notes.push('Origin 2024 可能把曲线线宽取整到 0.1 pt，建议使用一位小数。');
    if(!summary.length)bad('请至少选择一项尺寸、文字或线条设置。');
    if(hasPlot&&o.independent)notes.push('独立编辑会取消曲线组的样式递增。请先在副本核对配色与符号。');
    if(hasPlot&&!o.independent&&(o.symbolSize!==''||o.symbolEdge!==''))notes.push('组内符号可能按原规则递增。需要逐条统一时可勾选“组内独立编辑”。');
    if(!o.duplicate)notes.push('当前将直接修改原图，请先保留工程副本。');
    if(!o.fixed)notes.push('保留原图层缩放因子，最终显示字号可能随图层缩放。');
    function layerLoop(body){
      block('for (wbsI=1; wbsI<=wbsN; wbsI++)',()=>{
        if(o.scope==='pick'){
          put('wbsPick=0;');
          for(const n of layers)put('if (wbsI=='+n+') { wbsPick=1; };');
        }
        const run=()=>{
          put('page.active=wbsI;');
          block('if (layer.is3D==0 && layer.is3DGL==0)',body);
        };
        if(o.scope==='all')run();else block(o.scope==='active'?'if (wbsI==wbsCur)':'if (wbsPick==1)',run);
      });
    }
    function graphs(){
      put('layer -c;');put('int wbsCount=count;');put('int wbsJ;');
      block('for (wbsJ=1; wbsJ<=wbsCount; wbsJ++)',()=>{
        put('int wbsType=layer.plot$(wbsJ).pid;');
        const lines=o.lineWidth!=='',dots=o.symbolSize!==''||o.symbolEdge!=='';
        if(o.independent&&(lines||dots)){
          const types=[...(lines?[200]:[]),...(dots?[201]:[]),202];
          block('if ('+types.map(t=>'wbsType=='+t).join(' || ')+')',()=>{
            put('range wbsGroup=!$(wbsJ);');put('set wbsGroup -gm 1;');
          });
        }
        // In dependent Origin 2024 plot groups, set -w may only reach the group head.
        // The numbered object accepts points directly, also for the other group members.
        if(lines)block('if (wbsType==200 || wbsType==202)',()=>{
          put('layer.plot$(wbsJ).line.width='+o.lineWidth+';');
        });
        if(dots)block('if (wbsType==201 || wbsType==202)',()=>{
          put('range wbsSymbol=!$(wbsJ);');
          if(o.symbolSize!=='')put('set wbsSymbol -z '+o.symbolSize+';');
          if(o.symbolEdge!=='')put('set wbsSymbol -kh '+o.symbolEdge+';');
        });
        if(o.errorWidth!==''||o.errorCap!=='')block('if (wbsType==231 || wbsType==233)',()=>{
          put('range wbsErr=!$(wbsJ);');
          if(o.errorWidth!=='')put('set wbsErr -erw '+o.errorWidth+';');
          if(o.errorCap!=='')put('set wbsErr -erwc '+o.errorCap+';');
        });
      });
    }
    function style(){
      if(o.useBox)block('if (layer.link==0 && layer.isIsometric==0)',()=>{
        put('layer.unit=3;');
        for(const [k,p] of [['boxW','width'],['boxH','height'],['boxL','left'],['boxT','top']])assign('layer.'+p,o[k]);
        if(receipt)put('wbsFrame=1;');
      });
      for(const ax of targets){
        const a='layer.'+ax+'.';
        if(hasText){
          font(a+'label','tickFont');assign(a+'label.pt',o.tickSize);assign(a+'label.bold',o.axisBold);
          text(axisNames[ax],'labelFont','labelSize');
        }
        if(hasLines)for(const [k,attr] of Object.entries({axisWidth:'thickness',tickWidth:'tickthickness',minorWidth:'mtickthickness',tickLength:'ticklength',minorLength:'mticklength',direction:'ticks',gridWidth:'grid.majorWidth',minorGrid:'grid.minorWidth'}))assign(a+attr,o[k]);
      }
      if(hasText){text('legend','legendFont','legendSize');text('plabel','tagFont','tagSize');}
      if(hasPlot)graphs();
    }
    const pageOnly=!(o.useBox||hasText||hasLines||hasPlot);
    function apply(){
      if(receipt){put('int wbsDone=0;');if(o.useBox)put('int wbsFrame=0;');}
      put('int wbsI;');if(o.scope==='pick')put('int wbsPick;');
      if(o.fixed&&o.usePage)layerLoop(()=>{put('layer.fixed=1;');put('layer.factor=1;');});
      if(o.usePage){
        put('int wbsKar=page.kar;');put('page.kar=0;');put('page.unit=2;');
        put('page.width=floor('+o.pageW+'*page.resX/2.54+0.5);');put('page.height=floor('+o.pageH+'*page.resY/2.54+0.5);');
        put('page.kar=wbsKar;');
      }
      if(!pageOnly)layerLoop(()=>{
        if(o.fixed&&!o.usePage){put('layer.fixed=1;');put('layer.factor=1;');}
        style();
        if(receipt)put('wbsDone++;');
      });
      put('page.active=wbsCur;');
      // Written only when the guarded operation reaches its end. A negative
      // receipt records that a linked/isometric frame could not be resized.
      if(receipt){
        put(receipt+'=1+wbsDone;');
        if(o.useBox)put('if (wbsFrame==0) { '+receipt+'=0-'+receipt+'; };');
      }
    }
    block('if (exist(%H)==3)',()=>{
      put('int wbsCur=page.active;');put('int wbsN=page.nlayers;');
      block('if (wbsN>='+(layers.at(-1)||1)+' && layer.is3D==0 && layer.is3DGL==0)',()=>{
        if(o.duplicate){
          put('string wbsOrig$="%H";');
          put('win -d;');
          block('if ("%H"!="%(wbsOrig$)")',()=>block('if (exist(%H)==3 && page.nlayers==wbsN)',apply));
        }else apply();
      });
    });
    return {code:code.join('\n'),scope,summary,notes,settings:o,pageOnly};
  }
  return {fonts,initial,limits,parseLayers,build};
});
