from pathlib import Path
import sys,tempfile,shutil,json
import pymupdf as pdf
from PIL import Image

def convert(src,dest):
    import win32com.client
    app=win32com.client.Dispatch("PowerPoint.Application")
    sec=app.AutomationSecurity
    try:
        app.AutomationSecurity=3
        deck=app.Presentations.Open(str(src),-1,-1,0)
    finally:
        app.AutomationSecurity=sec
    try:
        deck.SaveAs(str(dest),32)
    finally:
        deck.Close()

def page_png(page,target):
    if page.rect.width*page.rect.height*(600/72)**2>110000000:
        raise ValueError(f"第 {page.number+1} 页尺寸过大，请先缩小页面。")
    pix=page.get_pixmap(dpi=600,alpha=False)
    im=Image.frombytes("RGB",(pix.width,pix.height),pix.samples)
    del pix
    mask=im.point([255 if i<250 else 0 for i in range(256)]*3)
    box=mask.getbbox()
    del mask
    if box:
        a,b,c,d=box
        im=im.crop((max(0,a-24),max(0,b-24),min(im.width,c+24),min(im.height,d+24)))
    im.save(target,dpi=(600,600),compress_level=2)

def export(src):
    if not src.is_file() or src.suffix.lower() not in ('.pdf','.ppt','.pptx'):
        raise ValueError('请选择本地 PPT、PPTX 或 PDF 文件。')
    with tempfile.TemporaryDirectory(dir=src.parent,prefix='.figure-') as temp:
        file=src
        if src.suffix.lower()!='.pdf':
            file=Path(temp)/'slides.pdf'
            convert(src,file)
        out=Path(temp)/'png'
        out.mkdir()
        with pdf.open(file) as doc:
            if doc.needs_pass: raise ValueError('请先解除 PDF 密码保护。')
            count=len(doc)
            if not count: raise ValueError('文档没有页面。')
            for i,page in enumerate(doc,1):
                page_png(page,out/f'Figure {i}.png')
        for i in range(1,10000):
            folder=src.with_name(src.stem+'_高清图片'+(f' ({i})' if i>1 else ''))
            try: out.rename(folder)
            except FileExistsError: continue
            return dict(folder=str(folder),count=count)
        raise ValueError('同名文件夹过多。')
if __name__=='__main__':
    try: result=export(Path(sys.argv[1]))
    except Exception as e: result=dict(error=str(e)[:500] or type(e).__name__)
    print(json.dumps(result))

