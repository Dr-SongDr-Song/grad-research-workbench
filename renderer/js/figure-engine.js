'use strict';

// Standalone SVG renderer. Layout, strokes, text and marker diameters use pt.
(function (build) {
  const engine = build();
  if (typeof module === 'object' && module.exports) module.exports = engine;
  else window.FigureEngine = engine;
})(function () {
  const PT = 72 / 2.54;
  const MAX_ROWS = 20000;
  const MAX_COLS = 13;
  const palette = ['#195fb3','#c63d36','#008872','#754c99','#df7e08','#397b96',
    '#925446','#bb4895','#5b7c25','#494d9d','#a17622','#51555b'];
  const idPrefix = 'figClip'+Math.random().toString(36).slice(2)+'_';
  let serial = 0;
  const numberPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  const cleanNumber = v => String(v).trim().replace(/−/g,'-');
  const empty = v => v==null || String(v).trim()==='';
  const finite = n => typeof n==='number' && Number.isFinite(n);
  const round = n => Math.round(n * 10000) / 10000;
  const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
  function fail(message) { throw new Error(message); }
  function numeric(v, name) {
    const input=cleanNumber(v);
    if (!input) fail(name+'为空，请补充数值。');
    if (!numberPattern.test(input)) fail(name+'不是有效数字，请使用小数或科学计数法。');
    const n=Number(input);
    if (!finite(n) || (n===0 && /[1-9]/.test(input.split(/[eE]/)[0]))) fail(name+'超出可表示的数值范围。');
    return n;
  }

  // Preserve empty cells for tabular data. CSV uses doubled quotes to escape a quote.
  function split(line,sep,lineNo) {
    const out=[];
    const delimiter = c => sep==='tab' ? c==='\t' : sep==='comma' ? c===',' || c==='，' : /\s/.test(c);
    const source = sep==='space' ? line.trim() : line;
    let cell='', inQuote=false, quoted=false;
    const push = () => {
      out.push(cell.trim());
      if (out.length>MAX_COLS) fail(`第 ${lineNo} 行超过 13 列，最多支持 1 列 X 和 12 列 Y。`);
      cell=''; quoted=false;
    };
    for (let i=0;i<source.length;i++) {
      const c=source[i];
      if (inQuote) {
        if (c!=='"') cell+=c;
        else if (source[i+1]==='"') { cell+='"'; i++; }
        else inQuote=false;
      } else if (delimiter(c)) {
        push();
        if (sep==='space') while (i+1<source.length && delimiter(source[i+1])) i++;
      } else if (c==='"' && !cell.trim() && !quoted) {
        cell=''; inQuote=true; quoted=true;
      } else {
        if (quoted && !/\s/.test(c)) fail(`第 ${lineNo} 行第 ${out.length+1} 列引号后有多余字符。`);
        cell+=c;
      }
    }
    if (inQuote) fail(`第 ${lineNo} 行第 ${out.length+1} 列的双引号没有闭合。`);
    push();
    return out;
  }
  function parse(text) {
    if (typeof text!=='string') fail('请粘贴两列以上的表格数据。');
    const lines=text.replace(/^\uFEFF/,'').split(/\r\n?|\n/);
    const rows=[];
    let names, columns, sep;
    for (let i=0;i<lines.length;i++) {
      const line=lines[i], lineNo=i+1;
      if (!line.trim()) continue;
      if (!sep) sep=line.includes('\t')?'tab':/[,，]/.test(line.replace(/"[^"]*"/g,''))?'comma':'space';
      const fields=split(line,sep,lineNo);
      if (columns===undefined) {
        columns=fields.length;
        if (columns<2) fail(`第 ${lineNo} 行只有一列。第一列为 X，后面应有 1 至 12 列 Y。`);
        const isHeader = fields.some(Boolean) && fields.every(v=>{
          const token=cleanNumber(v);
          return !numberPattern.test(token) && !/^(?:[+-]?(?:infinity|inf|nan|∞)|[+-]?[\d.]+[eE][+-]?|#(?:N\/A|DIV\/0!|VALUE!|REF!))$/i.test(token);
        });
        if (isHeader) {
          names=fields.map((s,k)=>s || defaultName(k,columns));
          continue;
        }
        names=fields.map((_,k)=>defaultName(k,columns));
      }
      if (fields.length!==columns) fail(`第 ${lineNo} 行有 ${fields.length} 列，应为 ${columns} 列。请检查第 ${Math.min(columns,fields.length)+1} 列和分隔符。`);
      if (rows.length>=MAX_ROWS) fail(`第 ${lineNo} 行超出限制，最多支持 20,000 行数值。`);
      rows.push(fields.map((s,j)=>numeric(s,`第 ${lineNo} 行第 ${j+1} 列`)));
    }
    if (rows.length<2) fail('请提供至少 2 行数值，首行可以填写各列名称。');
    return {names,rows};
  }
  function defaultName(index,count) { return index===0?'X':count===2?'Y':'Y'+index; }

  const plain = v => String(v??'').replace(/[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069\uD800-\uDFFF\uFFFE\uFFFF]/gu,' ').trim();
  const escape = s => plain(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const ink='#1b2028';
  function render(data,options={}) {
    const opts=options || {};
    const rows=data?.rows, names=data?.names;
    if (!Array.isArray(rows) || rows.length<2 || rows.length>MAX_ROWS) fail('请提供 2 至 20,000 行数值。');
    if (!Array.isArray(names) || names.length<2 || names.length>MAX_COLS) fail('请提供 2 至 13 列数据，首列为 X。');
    const n=names.length-1;
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
    for (let i=0;i<rows.length;i++) {
      const row=rows[i];
      if (!Array.isArray(row) || row.length!==n+1) fail(`第 ${i+1} 行列数不正确，应为 ${n+1} 列。`);
      for (let j=0;j<=n;j++) {
        const value=row[j];
        if (!finite(value)) fail(`第 ${i+1} 行第 ${j+1} 列不是有效数字。`);
        if (j===0) { x0=Math.min(x0,value); x1=Math.max(x1,value); }
        else { y0=Math.min(y0,value); y1=Math.max(y1,value); }
      }
    }
    const warnings=new Set();
    const warn=s=>warnings.add(s);
    const scalar=(key,def,name)=>{
      const v=empty(opts[key])?def:numeric(opts[key],name);
      if (!(v>0) || v>10000) fail(name+'需要填写合理的正数。');
      return v;
    };
    const width=scalar('width',8.5,'画布宽度'), height=scalar('height',6,'画布高度');
    const W=width*PT,H=height*PT;
    const lineWidth=scalar('lineWidth',1.2,'线宽'), axisWidth=scalar('axisWidth',0.75,'轴线宽度');
    const markerSize=scalar('markerSize',4,'点大小'), tickSize=scalar('tickSize',8,'刻度字号');
    const labelSize=scalar('labelSize',9,'轴标题字号'),titleSize=scalar('titleSize',10,'图标题字号');
    const legendSize=scalar('legendSize',8,'图例字号');
    const font = v => {
      if (empty(v)) return '';
      const value=String(v).trim();
      if (/^[A-Za-z\u3400-\u9fff ]{1,80}$/.test(value)) return value;
      warn('字体名只能含英文、汉字和空格，已回退到默认字体。');
      return '';
    };
    const latin=font(opts.font)||'Arial', cjk=font(opts.fontCN)||'宋体';
    const family = v => [...new Set([font(v),latin,cjk].filter(Boolean))].map(f=>"'"+f+"'").join(',')+',sans-serif';
    const tickFont=family(opts.tickFont),labelFont=family(opts.labelFont),legendFont=family(opts.legendFont);
    const kind=opts.kind||'line';
    if (!['line','both','scatter','bar'].includes(kind)) fail('不支持这种图表类型。');
    const bars=kind==='bar',dots=kind==='scatter'||kind==='both',lines=kind==='line'||kind==='both';
    const frame=opts.frame!==false,out=opts.ticks==='out';
    const legend=['tr','tl','br','bl','none'].includes(opts.legend)?opts.legend:'tr';
    const colors=Array.from({length:n},(_,i)=>{
      const candidate=Array.isArray(opts.colors) ? opts.colors[i] : '';
      if (typeof candidate==='string' && /^#(?:[a-f\d]{3}|[a-f\d]{6})$/i.test(candidate)) return candidate;
      if (candidate) warn('无效颜色已替换为默认配色。');
      return palette[i];
    });
    const xLabel=plain(opts.x),yLabel=plain(opts.y),title=plain(opts.title);
    const series=Array.from({length:n},(_,i)=>plain(names[i+1])||defaultName(i+1,n+1));
    if (new Set(series).size!==n) warn('存在同名数据列，请检查图例。');
    const measure=(s,size)=>{
      let units=0;
      for (const ch of s) units+=ch.codePointAt(0)>255 ? 1.05 : /[ilI. ,:;'|!]/.test(ch) ? .34 : /[MW@%]/.test(ch) ? .98 : /[A-Z]/.test(ch) ? .79 : .64;
      return units*size*(opts.bold?1.06:1);
    };
    function fit(s,size,space,what) {
      if (measure(s,size)<=space) return s;
      warn(what+'过长，已省略部分文字。请增大画布或减小字号。');
      let value='',left=space-measure('…',size);
      for (const ch of s) {
        left-=measure(ch,size);
        if (left<0) break;
        value+=ch;
      }
      return value+'…';
    }
    let barSpacing=0;
    if (bars) {
      const values=[...new Set(rows.map(r=>r[0]))].sort((a,b)=>a-b);
      if (values.length<rows.length) warn('相同 X 值的柱形会重叠。');
      let spacing=Infinity;
      for(let i=1;i<values.length;i++) spacing=Math.min(spacing,values[i]-values[i-1]);
      barSpacing=finite(spacing)?spacing:Math.abs(x0)*.1||1;
      y0=Math.min(0,y0); y1=Math.max(0,y1);
    }
    if (lines && rows.some((r,i)=>i && r[0]>rows[i-1][0]) && rows.some((r,i)=>i && r[0]<rows[i-1][0])) warn('折线按输入顺序连接，X 值前后变化会导致折返。');
    const X=axis('x',x0,x1,opts,barSpacing,false);
    const Y=axis('y',y0,y1,opts,0,bars);
    if (X.cropped || Y.cropped) warn('部分数据超出手动设置的坐标范围，已裁切。');
    const tickLen=Math.min(5,Math.max(2,tickSize*.38));
    const gap=(out?tickLen:0)+Math.max(tickSize*.68,axisWidth/2+2);
    const margin=Math.max(3,axisWidth/2+1.8);
    const heading=title?titleSize*1.3+2:0;
    const labelGap=labelSize*1.26+2;
    function layout() {
      for (let pass=0;pass<5;pass++) {
        const ts=tickSize*Math.pow(.84,pass);
        if (pass && ts<4) break;
        const top=margin+heading+ts*.58+(out&&frame?tickLen:0);
        const bottom=H-margin-(xLabel?labelGap:0)-gap-ts*1.18;
        const ph=bottom-top;
        if (ph<22) continue;
        for(let ny=Math.min(8,Math.max(2,Math.floor(ph/(ts*2.05))+1));ny>=2;ny--){
          const yt=ticks(Y,ny);
          if (yt.some((v,i)=>i && (v.p-yt[i-1].p)*ph<ts*1.48)) continue;
          const yWidth=Math.max(...yt.map(t=>measure(t.s,ts)));
          const axisLeft=margin+(yLabel?labelGap:0)+gap+yWidth;
          for(let nx=Math.min(10,Math.max(2,Math.floor(W/(ts*2.45))));nx>=2;nx--){
            const xt=ticks(X,nx);
            const widths=xt.map(t=>measure(t.s,ts));
            const left=Math.max(axisLeft,margin+widths[0]/2);
            const right=W-margin-Math.max(widths[widths.length-1]/2,out&&frame?tickLen:0);
            const pw=right-left;
            if (pw<30 || xt.some((v,i)=>i && (v.p-xt[i-1].p)*pw<(widths[i-1]+widths[i])/2+Math.max(2,ts*.56))) continue;
            if(pass) warn('画布较小，已缩小刻度字号以避免重叠。');
            return {left,right,top,bottom,pw,ph,xt,yt,ts};
          }
        }
      }
      fail('画布太小，无法完整显示坐标刻度。请增大宽高、减少小数位或调小字号。');
    }
    const {left,right,top,bottom,pw,ph,xt,yt,ts}=layout();
    const x=v=>left+X.frac(v)*pw;
    const y=v=>bottom-Y.frac(v)*ph;
    if (dots && rows.length*n*markerSize*markerSize>pw*ph*1.8) warn('数据点较密，部分点可能重叠。建议减小点大小或改用折线。');
    if (rows.length*n>6000 || rows.length>pw*8) warn('数据量较大，已按原始行绘制，矢量文件可能较大。');
    const clipId=idPrefix+(++serial);
    const svg=[`<svg xmlns="http://www.w3.org/2000/svg" width="${width}cm" height="${height}cm" viewBox="0 0 ${round(W)} ${round(H)}" font-family="${family()}" font-weight="${opts.bold?'700':'400'}" fill="${ink}">`,
      `<rect width="100%" height="100%" fill="#fff"/>`,
      `<defs><clipPath id="${clipId}"><rect x="${round(left)}" y="${round(top)}" width="${round(pw)}" height="${round(ph)}"/></clipPath></defs>`];
    function textAt(s,cx,cy,size,type,anchor='middle',rotate=false) {
      const transform=rotate?` transform="rotate(-90 ${round(cx)} ${round(cy)})"`:'';
      svg.push(`<text x="${round(cx)}" y="${round(cy+size*.34)}" font-family="${type}" font-size="${round(size)}" text-anchor="${anchor}"${transform}>${escape(s)}</text>`);
    }
    const point=(a,b)=>round(a)+' '+round(b);
    const segment=(x1,y1,x2,y2)=>'M'+point(x1,y1)+'L'+point(x2,y2);
    const stroke=(path,color,weight)=>{if(path)svg.push(`<path d="${path}" fill="none" stroke="${color}" stroke-width="${round(weight)}" stroke-linejoin="round"/>`);};
    const marker=(a,b,index,d)=>{
      const r=d/2;
      switch(index%6){
        case 0:return `M${point(a-r,b)}a${point(r,r)} 0 1 0 ${round(d)} 0a${point(r,r)} 0 1 0 -${round(d)} 0Z`;
        case 1:return `M${point(a-r,b-r)}h${round(d)}v${round(d)}h-${round(d)}Z`;
        case 2:return `M${point(a,b-r)}L${point(a+r,b+r)} ${point(a-r,b+r)}Z`;
        case 3:return `M${point(a,b-r)}L${point(a+r,b)} ${point(a,b+r)} ${point(a-r,b)}Z`;
        case 4:return segment(a-r,b,a+r,b)+segment(a,b-r,a,b+r);
        default:return segment(a-r,b-r,a+r,b+r)+segment(a-r,b+r,a+r,b-r);
      }
    };
    const renderMarks=(d,i,size)=>{
      if(!d)return;
      if(i%6>=4) stroke(d,colors[i],Math.max(.4,size*.23));
      else svg.push(`<path d="${d}" fill="${colors[i]}"/>`);
    };
    const box=(a,b,w,h,color)=>`<rect x="${round(a)}" y="${round(b)}" width="${round(w)}" height="${round(h)}" fill="${color}"/>`;
    const xPos=t=>left+t.p*pw,yPos=t=>bottom-t.p*ph;
    svg.push(`<g clip-path="url(#${clipId})">`);
    if(opts.grid) stroke(xt.map(t=>segment(xPos(t),top,xPos(t),bottom)).join('')+
      yt.map(t=>segment(left,yPos(t),right,yPos(t))).join(''),'#d7dce2',Math.max(.25,axisWidth*.48));
    const groupWidth=bars?Math.min(pw,(barSpacing/X.factor)/X.span*pw*.78):0;
    const barWidth=groupWidth/n;
    if (bars && barWidth<.65) warn('柱形较密，建议减少数据或加宽画布。');
    const zero=clamp(y(0),top,bottom);
    for (let i=0;i<n;i++) {
      const color=colors[i], curve=[],marks=[];
      for (const row of rows) {
        const cx=x(row[0]),cy=y(row[i+1]);
        if (bars) {
          const a=cx-groupWidth/2+i*barWidth;
          if(a+barWidth<left || a>right)continue;
          const b=clamp(cy,top,bottom);
          if (b!==zero) marks.push(`M${point(a,zero)}v${round(b-zero)}h${round(barWidth)}v${round(zero-b)}Z`);
        } else {
          if(lines)curve.push(point(cx,cy));
          if(dots && cx>=left-1e-6 && cx<=right+1e-6 && cy>=top-1e-6 && cy<=bottom+1e-6) marks.push(marker(cx,cy,i,markerSize));
        }
      }
      if (lines) stroke('M'+curve.join('L'),color,lineWidth);
      if (bars) svg.push(`<path fill="${color}" d="${marks.join('')}"/>`);
      else if(dots)renderMarks(marks.join(''),i,markerSize);
    }
    if (bars && zero>top+.1 && zero<bottom-.1) stroke(segment(left,zero,right,zero),ink,axisWidth);
    svg.push('</g>');
    const axes=[segment(left,top,left,bottom),segment(left,bottom,right,bottom)];
    if(frame)axes.push(segment(right,bottom,right,top),segment(right,top,left,top));
    const direction=(out?1:-1)*tickLen;
    for (const t of xt){
      const cx=xPos(t);
      axes.push(segment(cx,bottom,cx,bottom+direction));
      if(frame)axes.push(segment(cx,top,cx,top-direction));
      textAt(t.s,cx,bottom+gap+ts*.57,ts,tickFont);
    }
    for (const t of yt){
      const cy=yPos(t);
      axes.push(segment(left,cy,left-direction,cy));
      if(frame)axes.push(segment(right,cy,right+direction,cy));
      textAt(t.s,left-gap,cy,ts,tickFont,'end');
    }
    stroke(axes.join(''),ink,axisWidth);
    if(title) textAt(fit(title,titleSize,W-2*margin,'图标题'),W/2,margin+titleSize*.59,titleSize,labelFont);
    if(xLabel) textAt(fit(xLabel,labelSize,Math.min(left+right,2*W-left-right)-2*margin,'X 轴标题'),(left+right)/2,H-margin-labelSize*.59,labelSize,labelFont);
    if(yLabel) textAt(fit(yLabel,labelSize,ph+ts,'Y 轴标题'),margin+labelSize*.58,(top+bottom)/2,labelSize,labelFont,'middle',true);

    function drawLegend(){
      let chosen=null;
      // Keep samples and labels together. Use another column before shrinking.
      for(let pass=0; pass<5 && !chosen;pass++){
        const size=legendSize*Math.pow(.86,pass);
        if(pass && size<4)break;
        const sample=Math.max(10,size*1.65,dots?markerSize+3:0),pad=Math.max(2.3,size*.42);
        const lineHeight=Math.max(size*1.36,dots?markerSize+1.7:lineWidth+2);
        const desired=Math.max(...series.map(s=>measure(s,size)));
        for(let cols=1;cols<=n;cols++){
          const perCol=Math.ceil(n/cols),height=perCol*lineHeight+pad*2;
          if(height>ph-4)continue;
          const slot=(pw-5-pad*2)/cols;
          const room=slot-sample-pad*1.75;
          if(room<Math.min(desired,size*2.45))continue;
          const maxLabel=Math.min(desired,room);
          const step=sample+pad*1.75+maxLabel;
          chosen={size,sample,pad,lineHeight,perCol,maxLabel,step,w:cols*step+pad*2,h:height};
          break;
        }
      }
      if(!chosen){warn('图例无法放入绘图区，已隐藏。请加宽画布或减小图例字号。');return;}
      const {size,sample,pad,lineHeight,perCol,maxLabel,step,w,h}=chosen;
      if(size<legendSize)warn('为容纳全部系列，已缩小图例字号。');
      if(w*h>pw*ph*.4)warn('图例占用较大，请检查是否遮挡数据，可增大画布或隐藏图例。');
      const x0=legend.endsWith('l')?left+2.5:right-w-2.5;
      const y0=legend.startsWith('t')?top+2:bottom-h-2;
      svg.push(`<g fill-opacity=".92">${box(x0,y0,w,h,'#fff')}</g>`);
      for(let i=0;i<n;i++){
        const a=x0+pad+Math.floor(i/perCol)*step,b=y0+pad+(i%perCol+.5)*lineHeight;
        if(bars)svg.push(box(a,b-size*.38,sample,size*.76,colors[i]));
        if(lines)stroke(segment(a,b,a+sample,b),colors[i],lineWidth);
        if(dots)renderMarks(marker(a+sample/2,b,i,markerSize),i,markerSize);
        textAt(fit(series[i],size,maxLabel,'图例'),a+sample+pad,b,size,legendFont,'start');
      }
    }
    if(legend!=='none')drawLegend();
    svg.push('</svg>');
    return {svg:svg.join(''),warning:[...warnings].join('')};
  }

  // Work in a scaled coordinate system to keep very small and very large
  // measured quantities finite, even when the span crosses zero.
  function axis(key,dataMin,dataMax,opts,barSpacing,zeroBase) {
    const title=key.toUpperCase()+' 轴';
    const min=opts[key+'min'],max=opts[key+'max'];
    const manualMin=!empty(min), manualMax=!empty(max);
    const a=manualMin?numeric(min,title+'最小值'):dataMin;
    const b=manualMax?numeric(max,title+'最大值'):dataMax;
    if(a>b || (a===b && manualMin && manualMax)) fail(title+'最小值必须小于最大值。');
    const mag=Math.max(Math.abs(a),Math.abs(b));
    const exp=mag?Math.floor(Math.log10(mag)):0;
    const factor=Math.abs(exp)>=5?Math.pow(10,clamp(exp,-323,308)):1;
    let lo=a/factor,hi=b/factor;
    const pad=barSpacing?Math.min((hi-lo||1)*.55,barSpacing/factor*.55):
      hi===lo?(Math.abs(lo)*.075||1):(hi-lo)*(key==='x' ? .045 : .07);
    if(!manualMin && (!zeroBase || a!==0 || a===b))lo=Math.max(-Number.MAX_VALUE/factor,lo-pad);
    if(!manualMax && (!zeroBase || b!==0 || a===b))hi=Math.min(Number.MAX_VALUE/factor,hi+pad);
    if(!(hi>lo))fail(title+'范围过窄，请调整上下限。');
    const span=hi-lo;
    return {lo,hi,span,factor,cropped:dataMin<a||dataMax>b,frac:v=>clamp((v/factor-lo)/span,-100000,100000)};
  }

  function ticks(axis,count) {
    const {lo,hi,span,factor}=axis;
    const ideal=span/(count-1);
    const dec=Math.pow(10,Math.floor(Math.log10(ideal)));
    const step=([1,2,2.5,5,10].find(n=>n*dec>=ideal*.999999999)||10)*dec;
    const first=Math.ceil(lo/step-1e-10);
    let values=[];
    for(let i=0;i<=count+1;i++){
      const v=(first+i)*step;
      if(v>hi+step*1e-9)break;
      if(v>=lo-step*1e-9 && v!==values[values.length-1])values.push(v);
    }
    if(values.length<2)values=[lo,hi];
    let result=[];
    for(const precision of [7,10,13,16,17]){
      result=values.map(v=>{
        const value=clamp(v*factor,-Number.MAX_VALUE,Number.MAX_VALUE);
        const clean=Number(value.toPrecision(precision));
        const num=finite(clean)?clean:value;
        const abs=Math.abs(num);
        const s=(abs!==0&&(abs<.001||abs>=1e5))?num.toExponential().replace('e+','e'):String(num);
        return {s,p:clamp((v-lo)/span,0,1)};
      });
      if(new Set(result.map(r=>r.s)).size===result.length)break;
    }
    return result;
  }
  return Object.freeze({parse,render});
});
