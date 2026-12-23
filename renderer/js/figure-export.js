'use strict';

// Keep the source SVG untouched. Only the raster copy gets a pixel-sized viewport.
(() => {
  const MAX_PIXELS=100_000_000, MAX_EDGE=16384, MAX_PNG=128*1024*1024, MAX_SVG=128*1024*1024;
  let exporting=false;

  function fileName(base,format) {
    let name=String(base || '').replace(/[\u0000-\u001f<>:"/\\|?*]+/g,'_')
      .trim().replace(/\.(svg|png)$/i,'').replace(/^[. ]+/,'');
    name=[...name].slice(0,96).join('').replace(/[. ]+$/,'');
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) name='_'+name;
    return (name || '科研组图')+'.'+format;
  }

  function parseSvg(source) {
    if (typeof source!=='string' || !source.trim()) throw new Error('请先生成组图。');
    if (source.length>MAX_SVG || new Blob([source]).size>MAX_SVG) throw new Error('组图文件超过 128 MB，请减少数据点后重试。');
    if (/<!DOCTYPE|<\?xml-stylesheet/i.test(source)) throw new Error('组图只支持自包含的 SVG。');
    const doc=new DOMParser().parseFromString(source,'image/svg+xml');
    const root=doc.documentElement;
    if (root.localName!=='svg' || root.namespaceURI!=='http://www.w3.org/2000/svg' ||
        doc.querySelector('parsererror') || !root.hasAttribute('viewBox')) throw new Error('组图的 SVG 格式不正确，请重新生成。');
    if (doc.querySelector('script,foreignObject,iframe,embed,object,image,animate,animateMotion,set')) {
      throw new Error('组图中含有不支持的动态内容。');
    }
    for (const el of doc.getElementsByTagName('*')) {
      for (const attr of el.attributes) {
        if (/^on/i.test(attr.localName) || ['href','src'].includes(attr.localName)) {
          throw new Error('组图中含有动态内容或外部引用。');
        }
      }
    }
    return root;
  }

  function pixelSize(widthCm,heightCm,dpi) {
    if (![300,600,1200].includes(dpi)) throw new Error('请选择 300、600 或 1200 DPI。');
    const width=Math.round(widthCm*dpi/2.54), height=Math.round(heightCm*dpi/2.54);
    if (width<1 || height<1) throw new Error('组图的尺寸太小，请增大画布。');
    if (Math.max(width,height)>MAX_EDGE || width*height>MAX_PIXELS) {
      throw new Error('PNG 尺寸过大。单边最多 16384 像素，总计最多 1 亿像素。请降低 DPI、缩小画布或导出 SVG。');
    }
    return {width,height};
  }

  function densityChunk(dpi) {
    // PNG pHYs is two unsigned pixels-per-metre values and a metre unit flag.
    const chunk=new Uint8Array(21);
    const data=new DataView(chunk.buffer);
    data.setUint32(0,9);
    chunk.set([112,72,89,115],4);
    const ppm=Math.round(dpi/0.0254);
    data.setUint32(8,ppm);
    data.setUint32(12,ppm);
    chunk[16]=1;
    let crc=0xffffffff;
    for (let n=4;n<17;n++) {
      crc^=chunk[n];
      for (let bit=0;bit<8;bit++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    data.setUint32(17,(crc^0xffffffff)>>>0);
    return chunk;
  }

  function withDensity(buffer,dpi) {
    const data=new DataView(buffer);
    const original=new Uint8Array(buffer);
    const chunk=densityChunk(dpi);
    if (data.byteLength<45 || data.getUint32(0)!==0x89504e47 || data.getUint32(12)!==0x49484452 ||
        data.getUint32(8)!==13) throw new Error('PNG 编码失败，请重新导出。');
    // Some browsers write a fixed 96 DPI. Replace it in place before IDAT.
    for (let pos=33;pos+12<=original.length;) {
      const len=data.getUint32(pos), type=data.getUint32(pos+4);
      if (pos+len+12>original.length) throw new Error('PNG 数据不完整，请重新导出。');
      if (type===0x70485973 && len===9) {
        original.set(chunk,pos);
        return buffer;
      }
      if (type===0x49444154) break;
      pos+=len+12;
    }
    const out=new Uint8Array(original.length+chunk.length);
    out.set(original.subarray(0,33));
    out.set(chunk,33);
    out.set(original.subarray(33),33+chunk.length);
    return out.buffer;
  }

  async function raster(root,width,height,dpi) {
    root.setAttribute('width',String(width));
    root.setAttribute('height',String(height));
    const svg=new XMLSerializer().serializeToString(root);
    const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
    const canvas=document.createElement('canvas');
    const image=new Image();
    let png;
    try {
      await document.fonts?.ready;
      image.src=url;
      await image.decode();
      canvas.width=width;
      canvas.height=height;
      const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
      if (!ctx) throw new Error('无法创建画布');
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,width,height);
      ctx.drawImage(image,0,0,width,height);
      png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if (ctx.isContextLost?.()) throw new Error('画布内存不足');
    } catch {
      throw new Error('组图渲染失败，请检查图形内容，或降低 DPI 后重试。');
    } finally {
      canvas.width=canvas.height=1;
      image.removeAttribute('src');
      URL.revokeObjectURL(url);
    }
    if (!png || png.size+21>MAX_PNG) throw new Error('PNG 文件太大或无法生成，请降低 DPI 或改用 SVG。');
    return withDensity(await png.arrayBuffer(),dpi);
  }

  function download(name,format,data) {
    const blob=new Blob([data],{type:format==='png'?'image/png':'image/svg+xml;charset=utf-8'});
    const link=document.createElement('a');
    const url=URL.createObjectURL(blob);
    try {
      link.download=name;
      link.href=url;
      document.body.append(link);
      link.click();
    } finally {
      link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),10000);
    }
  }

  async function save(svgString,baseName,format,widthCm,heightCm,dpi) {
    if (exporting) throw new Error('正在导出组图，请稍候。');
    exporting=true;
    try {
      if (format!=='svg' && format!=='png') throw new Error('请选择 SVG 或 PNG 格式。');
      if (![widthCm,heightCm].every(n=>Number.isFinite(n) && n>0)) throw new Error('请填写有效的画布宽度和高度。');
      const size=format==='png'?pixelSize(widthCm,heightCm,dpi):null;
      const root=parseSvg(svgString);
      const data=size?await raster(root,size.width,size.height,dpi):svgString;
      const name=fileName(baseName,format);
      if (typeof window.api?.figureExport?.save==='function') {
        const result=await window.api.figureExport.save({format,name,data});
        if (result?.canceled) return false;
        if (!result?.ok) throw new Error(result?.error || '组图未保存，请重新选择保存位置。');
      } else download(name,format,data);
      return true;
    } catch (error) {
      if (error?.message && /[\u4e00-\u9fff]/.test(error.message)) throw error;
      throw new Error('组图导出失败，请核对画布大小和保存位置后重试。');
    } finally { exporting=false; }
  }
  window.FigureExport=Object.freeze({save});
})();
