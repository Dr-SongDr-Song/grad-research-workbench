"""Build the Windows portable distribution from staged Git blobs and pinned runtimes."""

import argparse
import hashlib
import io
import json
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path, PurePosixPath


REPO = Path(__file__).resolve().parents[1]
RUNTIME_SHA256 = "6302b5c82cb035c1980eb79c8b7a8112fcabba673971ac76b1a6ef7ad1b7c3da"
ROOT = "Research-Workbench-Portable/"
WB = ROOT + "Workbench/"
APP = WB + "resources/app/"
LAUNCHER = ROOT + "启动科研工作台.cmd"
BINARIES = ("DeskStacks.exe", "ResourceMeter.exe", "TrayBand.exe")
ELECTRON = {
    "LICENSE", "LICENSES.chromium.html", "ResearchWorkbench.exe",
    "chrome_100_percent.pak", "chrome_200_percent.pak", "d3dcompiler_47.dll",
    "ffmpeg.dll", "icudtl.dat", "libEGL.dll", "libGLESv2.dll", "resources.pak",
    "snapshot_blob.bin", "v8_context_snapshot.bin", "version", "vk_swiftshader.dll",
    "vk_swiftshader_icd.json", "vulkan-1.dll", "resources/portable.flag",
}
REQUIRED_APP = {
    "package.json", "preload.js", "LICENSE", "main/index.js", "main/profile.js",
    "main/desktop-integration.js", "main/desktop-snapshot.js", "main/strip.html",
    "main/strip-catalog.js", "renderer/index.html", "renderer/js/app.js",
    "renderer/vendor/echarts.min.js", "cns-gallery/LICENSE", "cns-gallery/index.html",
}


def digest(stream):
    hasher = hashlib.sha256()
    for block in iter(lambda: stream.read(1024 * 1024), b""):
        hasher.update(block)
    return hasher.hexdigest()


def approved_runtime(name):
    # Never inherit the previous app, helpers, user settings, or its sample data.
    return (
        name == LAUNCHER
        or name.startswith(WB) and name[len(WB):] in ELECTRON
        or re.fullmatch(re.escape(WB) + r"locales/[A-Za-z0-9-]+\.pak", name)
        or name.startswith((
            APP + "node_modules/ms/", APP + "node_modules/node-ensure/",
            APP + "node_modules/pdf-parse/", APP + "main/asset-center/python/",
        ))
    )


def approved_app(name):
    """Only staged desktop runtime sources and static assets go into resources/app."""
    if name in {"package.json", "preload.js", "LICENSE", "NOTICE", "THIRD_PARTY_NOTICES.md"}:
        return True
    path = PurePosixPath(name)
    parent = path.parent.as_posix()
    if any(p.startswith(".") or p in {"__pycache__", "node_modules", "Profile"}
           for p in path.parts):
        return name == "cns-gallery/.nojekyll"
    if parent == "main":
        return path.suffix in {".js", ".css", ".html", ".py"} or path.name in {
            "origin-connect.ps1", "origin.ps1",
        }
    if parent == "main/asset-center":
        return path.name in {"asset_archive.py", "asset_sync.py", "collect-fund.ps1", "workbench_mobile.py"}
    if parent in {"renderer", "renderer/css", "renderer/js", "renderer/js/agent", "renderer/vendor"}:
        return path.suffix in {".js", ".html", ".css"}
    if name.startswith(("renderer/assets/brand/", "renderer/assets/pet/")):
        return path.suffix in {".ico", ".png", ".webp", ".jpg", ".svg", ".gif"}
    if name.startswith(("cns-gallery/api/v1/", "cns-gallery/data/")):
        return path.suffix == ".json"
    if parent in {"cns-gallery", "cns-gallery/assets"}:
        return path.suffix in {".html", ".js", ".css", ".png"} or path.name in {"LICENSE", "llms.txt"}
    return False


def index_blobs():
    """Resolve both names and bytes from the Git index, including staged edits."""
    listing = subprocess.check_output(["git", "ls-files", "--stage", "-z"], cwd=REPO)
    entries = {}
    for record in listing.split(b"\0"):
        if not record:
            continue
        info, raw_path = record.split(b"\t", 1)
        mode, oid, stage = info.split()
        name = raw_path.decode("utf-8")
        if stage != b"0":
            raise ValueError("Resolve Git merge conflicts before building")
        if not approved_app(name):
            continue
        if mode not in (b"100644", b"100755"):
            raise ValueError(f"Expected a regular Git file: {name}")
        entries[name] = oid
    missing = REQUIRED_APP - entries.keys()
    if missing:
        raise ValueError("Missing staged application files: " + ", ".join(sorted(missing)))

    # Do not resolve tracked paths against the working tree after listing them.
    batch = subprocess.run(
        ["git", "cat-file", "--batch"], cwd=REPO, check=True,
        input=b"".join(oid + b"\n" for oid in entries.values()), stdout=subprocess.PIPE,
    )
    blobs = io.BytesIO(batch.stdout)
    files = {}
    for name, oid in entries.items():
        actual, kind, size = blobs.readline().split()
        content = blobs.read(int(size))
        if actual != oid or kind != b"blob" or blobs.read(1) != b"\n":
            raise ValueError(f"Invalid Git blob for {name}")
        if content.startswith(b"version https://git-lfs.github.com/spec/"):
            raise ValueError(f"Found a Git LFS pointer in {name}")
        files[name] = content
    return files


def runtime_entries(source):
    names = sorted(z.filename for z in source.infolist()
                   if not z.is_dir() and approved_runtime(z.filename))
    required = {WB + f for f in ELECTRON} | {
        LAUNCHER, WB + "locales/zh-CN.pak", WB + "locales/en-US.pak",
        APP + "node_modules/pdf-parse/package.json", APP + "node_modules/pdf-parse/LICENSE",
        APP + "main/asset-center/python/python.exe", APP + "main/asset-center/python/LICENSE.txt",
    }
    missing = required - set(names)
    if missing:
        raise ValueError("Missing runtime files: " + ", ".join(sorted(missing)))
    return names


def read_binaries(folder):
    result = {}
    for name in BINARIES:
        path = folder / name
        if path.is_symlink() or not path.is_file():
            raise ValueError(f"Missing regular build output: {path}")
        data = path.read_bytes()
        if not data.startswith(b"MZ"):
            raise ValueError(f"Not a Windows program: {path}")
        result[APP + "main/" + name] = data
    return result


def guide(version):
    text = f"""科研工作台 Windows x64 便携版 v{version}

将整个压缩包解压到可写目录，先退出其他版本的工作台和桌面叠放。
双击「启动科研工作台.cmd」，或打开 Workbench 文件夹中的 ResearchWorkbench.exe。

工作台会在 Workbench 目录下创建 Profile，存放本机配置和用户数据。
升级前先备份原版和数据。解压新版到新目录，不要覆盖原版。
如要分享，请发送未运行过的发布压缩包，避免分享含有个人资料的目录。

桌面叠放、任务栏常驻条及资源监控组件随包提供。部分读数取决于设备和系统支持。
从「设置 → 桌面」启用桌面叠放，再勾选下方的科研总览、事务、任务日历和倒计时。
右键总览选择栏目，单击倒计时条目改名改期。任务栏可独立启用，先选择指标与排列。
完整教程 https://github.com/Dr-SongDr-Song/grad-research-workbench/blob/v3.13.0/docs/User-Guide.md
第三方软件、账号与外部服务需要按需配置。请在可信电脑上使用桌面显示功能。
"""
    return text.replace("\n", "\r\n").encode("utf-8-sig")


def write_entry(archive, name, stream, seen):
    parts = name.split("/")
    if (not name.startswith(ROOT) or "\\" in name or ":" in name
            or any(p in ("", ".", "..") or p.endswith((" ", ".")) for p in parts)
            or name.casefold() in seen):
        raise ValueError(f"Unsafe or duplicate archive path: {name}")
    seen.add(name.casefold())
    info = zipfile.ZipInfo(name)  # Fixed timestamp, no build machine paths.
    info.create_system = 0
    info.external_attr = 0x20
    info.compress_type = zipfile.ZIP_DEFLATED
    with archive.open(info, "w") as target:
        shutil.copyfileobj(stream, target, length=1024 * 1024)


def build(args):
    app = index_blobs()
    package = json.loads(app["package.json"].decode("utf-8-sig"))
    version = package["version"]
    if not re.fullmatch(r"\d+\.\d+\.\d+(?:-[0-9a-zA-Z.-]+)?", version):
        raise ValueError("Invalid version in staged package.json")
    additions = {APP + name: value for name, value in app.items()}
    additions.update(read_binaries(args.bin_dir))
    additions[ROOT + "使用说明.txt"] = guide(version)
    name = f"Research-Workbench-Portable-Windows-x64-v{version}.zip"
    output = args.out_dir / name
    sidecar = args.out_dir / (name + ".sha256")
    if output.exists() or sidecar.exists():
        raise FileExistsError("Choose an empty output directory to avoid overwriting a release")

    with args.runtime_zip.open("rb") as stream:
        if digest(stream) != RUNTIME_SHA256:
            raise ValueError("Runtime archive does not match the pinned v3.12.0 SHA-256")
        stream.seek(0)
        args.out_dir.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(stream) as source, tempfile.TemporaryDirectory(dir=args.out_dir) as tmp:
            runtime = runtime_entries(source)
            engine = source.read(WB + "version").decode("ascii").strip()
            if engine != package["devDependencies"]["electron"]:
                raise ValueError(f"Electron version mismatch. Pinned runtime is {engine}")
            temporary = Path(tmp) / name
            seen = set()
            with zipfile.ZipFile(temporary, "x") as archive:
                for member in runtime:
                    with source.open(member) as src:
                        write_entry(archive, member, src, seen)
                for member in sorted(additions):
                    write_entry(archive, member, io.BytesIO(additions[member]), seen)
            with zipfile.ZipFile(temporary) as check:
                bad = check.testzip()
                if bad is not None:
                    raise ValueError(f"Invalid ZIP checksum for {bad}")
            with temporary.open("rb") as finished:
                checksum = digest(finished)
            manifest = Path(tmp) / sidecar.name
            manifest.write_bytes(f"{checksum}  {name}\n".encode("ascii"))
            temporary.rename(output)
            manifest.rename(sidecar)
    print(f"{len(runtime)} runtime entries, {len(app)} staged application files, {len(BINARIES)} helpers")
    print(output)
    print(sidecar)
    print(checksum)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("-RuntimeZip", "--runtime-zip", type=Path, required=True)
    parser.add_argument("-BinDir", "--bin-dir", type=Path, required=True)
    parser.add_argument("-OutDir", "--out-dir", type=Path, required=True)
    build(parser.parse_args())
