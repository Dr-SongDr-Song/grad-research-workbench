"""Read-only manuscript comparison. All input and output are UTF-8 JSON on pipes."""
from collections import Counter
from difflib import SequenceMatcher
import json
from pathlib import Path
import re
import sys
from xml.parsers import expat
from zipfile import BadZipFile, ZipFile

MIB = 1024 * 1024
MAX_CHARS = 400_000
MAX_PARAGRAPHS = 8_000
MAX_XML = 24 * MIB
WORD = {"http://schemas.openxmlformats.org/wordprocessingml/2006/main",
        "http://purl.oclc.org/ooxml/wordprocessingml/main"}
MATH = {"http://schemas.openxmlformats.org/officeDocument/2006/math",
        "http://purl.oclc.org/ooxml/officeDocument/math"}
MC = "http://schemas.openxmlformats.org/markup-compatibility/2006"
# Individual CJK characters, Unicode words, numbers, punctuation and spacing.
# All tokens are lossless, so concatenating the highlights recovers the text.
CJK = r"\u3400-\u9fff\uf900-\ufaff\U00020000-\U000323af"
TOKENS = re.compile(rf"[{CJK}]|[^\W\d_{CJK}]+|\d+(?:\.\d+)?|\s+|.", re.UNICODE)


class ManuscriptError(Exception):
    pass


def too_large():
    raise ManuscriptError("文稿过大，每份最多 40 万字符、8,000 个非空段落。请按章节比较。")


class Paragraphs:
    def __init__(self):
        self.lines = []
        self.characters = 0

    def add(self, text):
        text = text.strip()
        if not text:
            return
        self.characters += len(text)
        if self.characters > MAX_CHARS or len(self.lines) >= MAX_PARAGRAPHS:
            too_large()
        self.lines.append(text)


class WordBody:
    """Stream only visible body text, including table cell paragraphs.

    Insertions and moved-to content are visible. Deleted runs, moved-from
    content, drawing text and field instructions are omitted. No external
    relationships, macros or embedded objects are opened.
    """
    def __init__(self):
        self.data = Paragraphs()
        self.nodes = []
        self.skip = 0
        self.in_body = False
        self.collect = False
        self.parts = None
        self.chars = 0
        self.deleted_mark = False
        self.join = []
        self.parser = expat.ParserCreate(namespace_separator="}")
        self.parser.StartDoctypeDeclHandler = self.reject_doctype
        self.parser.StartElementHandler = self.start
        self.parser.EndElementHandler = self.end
        self.parser.CharacterDataHandler = self.characters

    @staticmethod
    def reject_doctype(*_):
        raise ManuscriptError("Word 正文包含不支持的文档类型声明，请另存为标准 DOCX。")

    def start(self, name, _attrs):
        ns, _, tag = name.rpartition("}")
        if len(self.nodes) >= 256:
            raise ManuscriptError("Word 正文嵌套过深，请另存为标准 DOCX。")
        self.nodes.append(tag)
        if self.skip:
            return
        if ns == MC and tag == "Choice":
            # Render only the standard fallback, never both representations.
            self.skip = len(self.nodes)
            return
        if ns in MATH and self.in_body and self.parts is not None and tag == "t":
            self.collect = True
            return
        if ns not in WORD:
            return
        if tag == "body":
            self.in_body = True
        if not self.in_body:
            return
        if tag in ("del", "moveFrom", "drawing", "object", "pict", "txbxContent", "delText", "instrText"):
            if tag == "del" and self.nodes[-3:] == ["pPr", "rPr", "del"]:
                self.deleted_mark = True
            if tag == "del" and self.nodes[-3:] == ["tr", "trPr", "del"]:
                self.skip = len(self.nodes) - 2
            else:
                self.skip = len(self.nodes)
            return
        if tag == "cellDel" and self.nodes[-3:] == ["tc", "tcPr", "cellDel"]:
            self.skip = len(self.nodes) - 2
            return
        if tag == "p":
            self.parts = []
            self.deleted_mark = False
        elif self.parts is not None:
            if tag == "t":
                self.collect = True
            elif tag in ("tab", "br", "cr", "noBreakHyphen"):
                self.append({"tab": "\t", "br": "\n", "cr": "\n", "noBreakHyphen": "\u2011"}[tag])

    def append(self, text):
        self.chars += len(text)
        if self.chars > MAX_CHARS:
            too_large()
        self.parts.append(text)

    def characters(self, text):
        if not self.skip and self.collect and self.parts is not None:
            self.append(text)

    def flush(self):
        self.data.add("".join(self.join))
        self.join.clear()

    def end(self, name):
        depth = len(self.nodes)
        tag = self.nodes.pop()
        if self.skip:
            if self.skip == depth:
                self.skip = 0
            return
        ns = name.rpartition("}")[0]
        if tag == "t" and (ns in WORD or ns in MATH):
            self.collect = False
        if ns not in WORD or not self.in_body:
            return
        if tag == "p" and self.parts is not None:
            self.join.append("".join(self.parts))
            self.parts = None
            if not self.deleted_mark:
                self.flush()
        elif tag in ("tc", "body") and self.join:
            self.flush()
        if tag == "body":
            self.in_body = False

    def read(self, stream):
        total = 0
        while chunk := stream.read(65536):
            total += len(chunk)
            if total > MAX_XML:
                raise ManuscriptError("Word 正文过大，请按章节拆分或另存为 TXT。")
            self.parser.Parse(chunk, False)
        self.parser.Parse(b"", True)
        return self.data.lines


def check_container(stream):
    # ZipFile materializes every directory entry on construction. Check the
    # regular ZIP footer first, before allowing a large directory into memory.
    size = stream.seek(0, 2)
    if size > 100 * MIB:
        raise ManuscriptError("DOCX 文件超过 100 MB，请先压缩图片或按章节拆分。")
    stream.seek(max(0, size - 65535 - 22))
    tail = stream.read(65535 + 22)
    end = tail.rfind(b"PK\x05\x06")
    if end < 0 or end + 22 > len(tail):
        raise BadZipFile()
    count = int.from_bytes(tail[end+10:end+12], "little")
    index_bytes = int.from_bytes(tail[end+12:end+16], "little")
    if count > 8192 or index_bytes > 2 * MIB or tail[max(0,end-20):end-16] == b"PK\x06\x07":
        raise ManuscriptError("DOCX 内部文件过多或采用了 ZIP64，请另存为较小的 DOCX 或 TXT。")
    stream.seek(0)


def read_docx(path):
    try:
        with path.open("rb") as stream:
            check_container(stream)
            with ZipFile(stream) as archive:
                doc = archive.getinfo("word/document.xml")
                if doc.flag_bits & 1:
                    raise ManuscriptError("文稿已加密，请先另存为无密码的 DOCX。")
                if doc.file_size > MAX_XML:
                    raise ManuscriptError("Word 正文超过 24 MB，请按章节拆分或另存为 TXT。")
                with archive.open(doc) as content:
                    return WordBody().read(content)
    except (KeyError, BadZipFile, expat.ExpatError, RuntimeError, LookupError, ValueError):
        raise ManuscriptError("无法读取 Word 正文，请确认文稿未损坏或加密，并另存为标准 DOCX。") from None


def read_plain(path):
    with path.open("rb") as stream:
        raw = stream.read(2 * MIB + 1)
    if len(raw) > 2 * MIB:
        raise ManuscriptError("文本文件超过 2 MB，请按章节拆分。")
    if raw.startswith((b"\xff\xfe", b"\xfe\xff")):
        encodings = ["utf-16"]
    else:
        encodings = ["utf-8-sig", "gb18030"]
    for encoding in encodings:
        try:
            return raw.decode(encoding)
        except UnicodeError:
            pass
    raise ManuscriptError("无法识别文件编码，请另存为 UTF-8 文本。")


def read_input(item, label):
    try:
        if "path" in item:
            path = Path(item["path"])
            ext = path.suffix.lower()
            if ext == ".docx":
                return read_docx(path)
            if ext not in (".txt", ".md"):
                raise ManuscriptError("请选择 DOCX、TXT 或 MD 文件。")
            text = read_plain(path)
        else:
            text = item["text"]
        if len(text) > MAX_CHARS:
            too_large()
        if "\x00" in text or re.search(r"[\ud800-\udfff]", text):
            raise ManuscriptError("文本含有无法显示的字符，请另存为 UTF-8 文本。")
        result = Paragraphs()
        for line in text.lstrip("\ufeff").splitlines():
            result.add(line)
        return result.lines
    except ManuscriptError as exc:
        raise ManuscriptError(label + "读取失败。" + str(exc)) from None
    except OSError:
        raise ManuscriptError(label + "无法读取，请确认文件仍存在且有读取权限。") from None


def pair_replacements(left, right):
    """Monotone alignment within an unmatched run, biased towards related text.

    Matching on whole paragraphs alone would shift all highlights after an
    insertion in a rewritten passage. Limit the secondary pass to short runs.
    """
    n, m = len(left), len(right)
    if not n or not m or n * m > 4096 or m * sum(map(len, left)) + n * sum(map(len, right)) > 400_000:
        # Align popular lines ignored by the main matcher, e.g. repeated
        # values in a long table after a newly inserted row.
        i = j = 0
        while i < n and j < m:
            if left[i] != right[j]:
                ahead = next((k for k in range(1, 9) if (j+k < m and left[i] == right[j+k])
                              or (i+k < n and left[i+k] == right[j])), None)
                if ahead:
                    if j+ahead < m and left[i] == right[j+ahead]:
                        for _ in range(ahead):
                            yield None, j
                            j += 1
                    else:
                        for _ in range(ahead):
                            yield i, None
                            i += 1
            yield i, j
            i += 1
            j += 1
        yield from ((k, None) for k in range(i, n))
        yield from ((None, k) for k in range(j, m))
        return
    tokens = lambda s: Counter(t for t in TOKENS.findall(s.casefold()) if not t.isspace())
    first, second = list(map(tokens, left)), list(map(tokens, right))
    score = [[0.] * (m + 1) for _ in range(n + 1)]
    pairs = [[False] * m for _ in range(n)]
    for i in reversed(range(n)):
        for j in reversed(range(m)):
            a, b = first[i], second[j]
            similarity = 2 * (a & b).total() / max(1, a.total() + b.total())
            attached = score[i+1][j+1] + similarity + 0.12
            gap = max(score[i+1][j], score[i][j+1])
            pairs[i][j] = attached >= gap
            score[i][j] = max(gap, attached)
    i = j = 0
    while i < n or j < m:
        if i < n and j < m and pairs[i][j]:
            yield i, j
            i += 1
            j += 1
        elif j == m or (i < n and score[i+1][j] > score[i][j+1]):
            yield i, None
            i += 1
        else:
            yield None, j
            j += 1


def related_rows(left, right):
    # Exclude obvious equal edges before diffing to keep long, repetitive
    # tables aligned even when SequenceMatcher suppresses popular lines.
    prefix = suffix = 0
    limit = min(len(left), len(right))
    while prefix < limit and left[prefix] == right[prefix]:
        yield prefix, prefix
        prefix += 1
    while suffix < limit - prefix and left[-suffix-1] == right[-suffix-1]:
        suffix += 1
    a = left[prefix:len(left)-suffix]
    b = right[prefix:len(right)-suffix]
    diff = SequenceMatcher(None, a, b, autojunk=len(a)*len(b) > 400_000)
    for op, i, stop, j, end in diff.get_opcodes():
        if op == "equal":
            for x in range(stop-i):
                yield prefix+i+x, prefix+j+x
        else:
            for x, y in pair_replacements(a[i:stop], b[j:end]):
                yield (prefix+i+x if x is not None else None,
                       prefix+j+y if y is not None else None)
    for x in range(suffix):
        yield len(left)-suffix+x, len(right)-suffix+x


class Highlighter:
    """Bound the total token search cost and output size for repetitive input."""
    def __init__(self):
        self.work_left = 24_000_000
        self.extra_parts = 32000

    @staticmethod
    def fallback(before, after):
        start = end = 0
        shorter = min(len(before), len(after))
        while start < shorter and before[start] == after[start]:
            start += 1
        while end < shorter - start and before[-1-end] == after[-1-end]:
            end += 1

        def mark(s):
            parts = [(s[:start], False), (s[start:len(s)-end], True), (s[len(s)-end:], False)]
            return [{"text": text, "changed": changed} for text, changed in parts if text]
        return mark(before), mark(after)

    def parts(self, before, after):
        if len(before)+len(after) > 20_000 or self.extra_parts <= 0:
            return self.fallback(before, after)
        a, b = TOKENS.findall(before), TOKENS.findall(after)
        cost = len(a)*len(b)
        if cost > min(self.work_left, 1_000_000):
            return self.fallback(before, after)
        self.work_left -= cost
        diff = SequenceMatcher(None, a, b, autojunk=False)
        old, new = [], []

        def add(parts, text, changed):
            if not text:
                return
            if parts and parts[-1]["changed"] == changed:
                parts[-1]["text"] += text
            else:
                parts.append({"text": text, "changed": changed})

        for op, i, stop, j, end in diff.get_opcodes():
            add(old, "".join(a[i:stop]), op != "equal")
            add(new, "".join(b[j:end]), op != "equal")
            if len(old) + len(new) > 320:
                return self.fallback(before, after)
        self.extra_parts -= max(0, len(old) + len(new) - 6)
        return old, new


def excerpt(text):
    text = " ".join(text.split())
    return text if len(text) <= 38 else text[:37] + "…"


def highlight_summary(row):
    if row["type"] == "added":
        return f'新增第{row["right"]}段“{excerpt(row["after"])}”'
    if row["type"] == "removed":
        return f'删除原稿第{row["left"]}段“{excerpt(row["before"])}”'

    def altered(parts):
        return excerpt(" … ".join(p["text"].strip() for p in parts if p["changed"] and p["text"].strip()))

    old, new = altered(row["beforeParts"]), altered(row["afterParts"])
    marker = f'修订稿第{row["right"]}段'
    if old and new:
        return f'{marker}将“{old}”改为“{new}”'
    if old:
        return f'{marker}删去“{old}”'
    if new:
        return f'{marker}加入“{new}”'
    return marker + "调整空白字符"


def compare(before, after):
    left, right = read_input(before, "原稿"), read_input(after, "修订稿")
    if not left or not right:
        side = "原稿" if not left else "修订稿"
        raise ManuscriptError(side + "未找到可比较的正文。请粘贴非空文本或选择含有文字的文稿。")
    counts = dict(added=0, removed=0, modified=0, unchanged=0)
    changes = []
    examples = {}
    highlighter = Highlighter()
    for i, j in related_rows(left, right):
        a = left[i] if i is not None else ""
        b = right[j] if j is not None else ""
        kind = "added" if i is None else "removed" if j is None else "unchanged" if a == b else "modified"
        row = dict(type=kind, before=a, after=b, left=None if i is None else i+1,
                   right=None if j is None else j+1)
        if kind == "modified":
            row["beforeParts"], row["afterParts"] = highlighter.parts(a, b)
        if kind != "unchanged" and kind not in examples:
            examples[kind] = highlight_summary(row)
        changes.append(row)
        counts[kind] += 1
    summary = (f'新增 {counts["added"]} 段，删除 {counts["removed"]} 段，'
               f'修改 {counts["modified"]} 段，保留 {counts["unchanged"]} 段。')
    if examples:
        summary += "\n" + "。\n".join(examples.values()) + "。"
    else:
        summary = f"两版提取的正文一致，共 {len(left)} 个非空段落。"
    return dict(before=dict(name=before.get("name", "原稿"), paragraphs=len(left)),
                after=dict(name=after.get("name", "修订稿"), paragraphs=len(right)),
                counts=counts, changes=changes, summary=summary)


if __name__ == "__main__":
    try:
        output = compare(*json.load(sys.stdin))
    except ManuscriptError as exc:
        output = {"error": str(exc)}
    except Exception:
        output = {"error": "无法解析文稿，请另存为标准 DOCX 或 UTF-8 文本后重试。"}
    print(json.dumps(output, ensure_ascii=False, separators=(",", ":")))
