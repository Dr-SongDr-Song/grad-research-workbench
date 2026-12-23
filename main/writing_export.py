"""Generate offline DOCX handouts from structured workbench blocks, including experiment photos."""
import json
import os
from pathlib import Path
import re
import struct
import sys
import tempfile
from xml.sax.saxutils import escape
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED

XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
PACKAGE = 'http://schemas.openxmlformats.org/package/2006/relationships'
WORD = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
DRAWING = 'http://schemas.openxmlformats.org/drawingml/2006'
PREFIX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.'
STYLES = {
    'title': ('Title', 38, '142E51', True, 0, 200),
    'heading': ('Heading1', 26, '174F96', True, 230, 95),
    'p': ('Normal', 22, '24364A', False, 0, 100),
    'muted': ('Note', 19, '506680', False, 0, 85),
    'before': ('Before', 22, '963E28', False, 0, 80),
    'after': ('After', 22, '0A6355', False, 0, 150),
}

def styles():
    pieces = [XML, f'<w:styles xmlns:w="{WORD}">']
    for kind, (code, size, color, bold, top, bottom) in STYLES.items():
        name = 'heading 1' if code == 'Heading1' else code
        extra = ' w:default="1"' if code == 'Normal' else ''
        pieces.append(f'<w:style w:type="paragraph"{extra} w:styleId="{code}"><w:name w:val="{name}"/>')
        pieces.append('<w:qFormat/><w:pPr>')
        if bold:
            pieces.append('<w:keepNext/><w:keepLines/>')
        pieces.append(f'<w:spacing w:before="{top}" w:after="{bottom}" w:line="330" w:lineRule="auto"/>')
        if kind == 'heading':
            pieces.append('<w:outlineLvl w:val="0"/>')
        pieces.append('</w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="微软雅黑"/>')
        if bold:
            pieces.append('<w:b/>')
        pieces.append(f'<w:color w:val="{color}"/><w:sz w:val="{size}"/><w:szCs w:val="{size}"/></w:rPr></w:style>')
    return ''.join(pieces) + '</w:styles>'

def text(value):
    return escape(re.sub(r'[^\t\n\r\x20-\ud7ff\ue000-\ufffd\U00010000-\U0010ffff]', '', value))

def paragraph(kind, value):
    sty = STYLES.get(kind, STYLES['p'])[0]
    body = text(value).replace('\t', '</w:t><w:tab/><w:t xml:space="preserve">')
    return f'<w:p><w:pPr><w:pStyle w:val="{sty}"/></w:pPr><w:r><w:t xml:space="preserve">{body}</w:t></w:r></w:p>'

def dimensions(buf):
    if buf.startswith(b'\x89PNG\r\n\x1a\n') and buf[12:16] == b'IHDR':
        return struct.unpack_from('>II', buf, 16)
    if buf[:2] == b'\xff\xd8':
        i = 2
        while i+9 < len(buf) and buf[i] == 255:
            i += 1
            code = buf[i]
            if code == 255:
                continue
            if code in (0xda, 0xd9):
                break
            if code in (0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf):
                h, w = struct.unpack_from('>HH', buf, i+4)
                return w, h
            n = int.from_bytes(buf[i+1:i+3], 'big')
            if n < 2:
                break
            i += n+1
    raise ValueError('图片格式无效，请重新添加 PNG 或 JPG 图片。')

def drawing(number, width, height):
    if not width or not height:
        raise ValueError('实验图片尺寸无效。')
    unit = min(9525, 5510000/width, 6650000/height)
    cx, cy = max(1, int(unit*width)), max(1, int(unit*height))
    return f'''<w:p><w:pPr><w:jc w:val="center"/></w:pPr>
<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">
<wp:extent cx="{cx}" cy="{cy}"/><wp:docPr id="{number}" name="实验图片 {number}"/>
<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>
<a:graphic><a:graphicData uri="{DRAWING}/picture"><pic:pic>
<pic:nvPicPr><pic:cNvPr id="{number}" name="Figure{number}"/><pic:cNvPicPr/></pic:nvPicPr>
<pic:blipFill><a:blip r:embed="fig{number}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm>
<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>
</wp:inline></w:drawing></w:r></w:p>'''

def build(doc, file):
    blocks = doc['blocks']
    body = [XML, f'<w:document xmlns:w="{WORD}" xmlns:r="{REL}" xmlns:wp="{DRAWING}/wordprocessingDrawing" xmlns:a="{DRAWING}/main" xmlns:pic="{DRAWING}/picture"><w:body>']
    rels = [XML, f'<Relationships xmlns="{PACKAGE}">', f'<Relationship Id="style" Type="{REL}/styles" Target="styles.xml"/>',
            f'<Relationship Id="footer" Type="{REL}/footer" Target="footer1.xml"/>']
    content_types = (XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/>'
        f'<Override PartName="/word/document.xml" ContentType="{PREFIX}document.main+xml"/>'
        f'<Override PartName="/word/styles.xml" ContentType="{PREFIX}styles+xml"/>'
        f'<Override PartName="/word/footer1.xml" ContentType="{PREFIX}footer+xml"/></Types>')
    count = 0
    used = 0
    with ZipFile(file, 'w', compression=ZIP_DEFLATED, compresslevel=5) as z:
        z.writestr('[Content_Types].xml', content_types)
        z.writestr('_rels/.rels', XML + f'<Relationships xmlns="{PACKAGE}"><Relationship Id="doc" Type="{REL}/officeDocument" Target="word/document.xml"/></Relationships>')
        z.writestr('word/styles.xml', styles())
        z.writestr('word/footer1.xml', XML + f'<w:ftr xmlns:w="{WORD}"><w:p><w:pPr><w:pStyle w:val="Note"/><w:jc w:val="right"/></w:pPr><w:fldSimple w:instr="PAGE"/></w:p></w:ftr>')
        if blocks[0].get('kind') != 'title' and doc.get('title'):
            body.append(paragraph('title', doc['title']))
        for block in blocks:
            kind = block['kind']
            if kind != 'image':
                for line in block.get('text','').replace('\r\n','\n').replace('\r','\n').split('\n'):
                    body.append(paragraph(kind, line))
                continue
            name = block['id']
            if not re.fullmatch(r'[a-f0-9-]{36}\.(png|jpg)', name):
                raise ValueError('图片编号无效。')
            src = Path(doc['directory']) / name
            if src.is_symlink() or not src.is_file():
                raise ValueError('没有找到已关联的实验图片，请检查图片后再导出。')
            used += src.stat().st_size
            if used > 256*1024*1024 or src.stat().st_size > 16*1024*1024:
                raise ValueError('图片总体积过大，请减少图片后再导出。')
            buf = src.read_bytes()
            count += 1
            path = 'media/figure'+str(count)+src.suffix
            body.append(drawing(count, *dimensions(buf)))
            rels.append(f'<Relationship Id="fig{count}" Type="{REL}/image" Target="{path}"/>')
            z.writestr('word/'+path, buf, compress_type=ZIP_STORED)
        body.append('<w:sectPr><w:footerReference w:type="default" r:id="footer"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1276" w:right="1417" w:bottom="1276" w:left="1417" w:header="620" w:footer="620" w:gutter="0"/></w:sectPr></w:body></w:document>')
        z.writestr('word/document.xml', ''.join(body))
        z.writestr('word/_rels/document.xml.rels', ''.join(rels)+'</Relationships>')

def export(doc):
    target=Path(doc['output'])
    if not target.is_absolute() or target.suffix.lower()!='.docx':
        raise ValueError('请指定 Word 文档保存位置。')
    tmp=None
    try:
        with tempfile.NamedTemporaryFile(dir=target.parent,prefix='.workbench-',suffix='.tmp',delete=False) as f:
            tmp=Path(f.name)
            build(doc,f)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp,target)
    finally:
        if tmp and tmp.exists():
            tmp.unlink()

if __name__=='__main__':
    try:
        export(json.load(sys.stdin))
        print(json.dumps({'ok':True}))
    except ValueError as error:
        print(json.dumps({'ok':False,'error':str(error)}))
    except PermissionError:
        print(json.dumps({'ok':False,'error':'文档可能正在使用中，请关闭文档或另存到其他位置。'}))
    except Exception:
        print(json.dumps({'ok':False,'error':'未能保存文档，请检查图片、磁盘空间和文件位置。'}))
