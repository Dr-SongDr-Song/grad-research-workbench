"""One automatic backup pass. Invoked with a small JSON request on stdin."""
from contextlib import closing, contextmanager
from datetime import datetime, timezone
from hashlib import sha256
import errno
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import sqlite3
import stat
import sys
from tempfile import TemporaryDirectory

APP = "grad-research-workbench"
MANAGED = ".workbench-auto-v1"
NAME = re.compile(r"auto-\d{8}-\d{9}-[0-9a-f]{16}")
FLAT = ("treasure-files", "achievements-files", "experiment-images", "project-versions", "power-monitor")
ASSETS = "asset-center"
DB = "asset-history.sqlite"
# Same application-owned files as workbench_mobile.copy_assets. The live SQLite
# journal and WAL participate in change detection, never in the restored copy.
CONFIG = ("snapshot.json", "workbench-sync.key", "asset-sync-pairing.key", "tunnel.json",
          "settings.json", "asset-trends-config.json", "sync-devices.json")
JOURNALS = (DB+"-wal", DB+"-journal")
BACKGROUND = {ASSETS+"/"+name for name in (DB, *JOURNALS, "snapshot.json", "sync-devices.json")}


class Problem(Exception):
    pass


class Changed(Problem):
    pass


def metadata(p, directory=False, optional=False):
    try:
        s = p.lstat()
    except FileNotFoundError:
        if optional:
            return None
        raise
    link = stat.S_ISLNK(s.st_mode) or (getattr(s, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT)
    if link or not (stat.S_ISDIR if directory else stat.S_ISREG)(s.st_mode):
        raise Problem(f"请检查 {p.name}，备份仅支持普通文件及独立目录。")
    return s


@contextmanager
def exclusive(folder):
    # Permanent identity, not a PID lock. A crash releases the OS lock. Existing
    # user files are never truncated or rewritten, including an invalid marker.
    marker = folder / MANAGED
    if metadata(marker, optional=True) is None:
        try:
            with marker.open("xb") as f:
                f.write((APP + " " + secrets.token_hex(16)).encode("ascii"))
        except FileExistsError:
            pass
    metadata(marker)
    with marker.open("r+b") as f:
        try:
            if os.name == "nt":
                import msvcrt
                msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as err:
            raise Problem("另一个自动备份正在运行，稍后将再次检查。") from err
        raw = f.read(100)
        if not re.fullmatch(rb"grad-research-workbench [a-f0-9]{32}", raw):
            raise Problem("自动备份目录标记异常，未更改原有文件。")
        yield sha256(raw).hexdigest()


def background(key):
    return key in BACKGROUND or key in {"profile-settings/reminder-state.json","profile-settings/pet-pos.json"} or key.startswith("power-monitor/")


def inventory(source, domains, profile):
    paths = {}
    # Keep machine-specific settings separate, so restoring data on a different
    # PC never activates a previous site destination or stale reminder state.
    for name in ("site-sync.json", "pet-pos.json", "reminder-state.json"):
        p = profile / name
        if metadata(p, optional=True) is not None:
            paths["profile-settings/"+name] = p
    for domain in domains:
        p = source / (domain+".json")
        if metadata(p, optional=True) is not None:
            paths[p.name] = p
    for name in FLAT:
        base = source / name
        if metadata(base, directory=True, optional=True) is None:
            continue
        for child in base.iterdir():
            metadata(child)
            paths[name+"/"+child.name] = child
    assets = source / ASSETS
    if metadata(assets, directory=True, optional=True) is not None:
        for name in (DB, *CONFIG, *JOURNALS):
            p = assets / name
            s = metadata(p, optional=True)
            # A read-only SQLite connection can create a zero-byte WAL. This
            # has no transactions and isn't a change to the user's archive.
            if s is not None and (name not in JOURNALS or s.st_size):
                paths[ASSETS+"/"+name] = p
    digest = sha256(os.path.normcase(str(source)).encode("utf8"))
    primary = digest.copy()
    for key in sorted(paths):
        p = paths[key]
        s = metadata(p)
        # Small JSON files are sometimes atomically rewritten without changes.
        # Ignore timestamp-only changes, but catch edits of the same byte length.
        if (s.st_size <= 512 * 1024 and key.endswith((".json", ".key"))
                and ("/" not in key or key.startswith(ASSETS+"/"))):
            token = [key, file_hash(p)]
        else:
            token = [key, s.st_ino, s.st_mtime_ns, s.st_ctime_ns, s.st_size]
        raw = json.dumps(token).encode()
        digest.update(raw)
        if not background(key):
            primary.update(raw)
    for name in JOURNALS:
        paths.pop(ASSETS+"/"+name, None)
    return paths, digest.hexdigest(), primary.hexdigest()


def copy_database(source, target):
    # Even mode=ro may create -wal/-shm alongside an idle WAL database. Only
    # open SQLite on our private replica. Never copy the volatile shared-memory
    # index. SQLite rebuilds it from the validated WAL in the scratch folder.
    def sources():
        result = {}
        for name in (DB, *JOURNALS):
            p = source.parent/name
            s = metadata(p, optional=name != DB)
            if s and (name == DB or s.st_size):
                result[p] = (s.st_size, s.st_mtime_ns, s.st_ino)
        return result

    with TemporaryDirectory(dir=target.parent, prefix=".db-") as tmp:
        replica = Path(tmp)
        originals = sources()
        for p in originals:
            shutil.copyfile(p, replica/p.name)
        if (originals != sources() or
                any(file_hash(p) != file_hash(replica/p.name) for p in originals) or
                originals != sources()):
            raise Changed("资产记录正在更新，将自动重试。")
        with closing(sqlite3.connect((replica/DB).as_uri()+"?mode=ro", uri=True, timeout=8)) as db:
            with closing(sqlite3.connect(target)) as copy:
                db.backup(copy, pages=256, sleep=0.1)
                copy.execute("PRAGMA journal_mode=DELETE")
                if copy.execute("PRAGMA quick_check").fetchone() != ("ok",):
                    raise Problem("资产数据库未通过完整性校验。")


def file_hash(p):
    digest = sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def reject_constant(token):
    raise ValueError(token)


def copy_file(src, dst, key):
    dst.parent.mkdir(exist_ok=True)
    if key == ASSETS+"/"+DB:
        copy_database(src, dst)
        return file_hash(dst)
    digest = sha256()
    before = metadata(src)
    with src.open("rb") as inp, dst.open("xb") as out:
        for chunk in iter(lambda: inp.read(1024 * 1024), b""):
            digest.update(chunk)
            out.write(chunk)
    after = metadata(src)
    if (before.st_ino != after.st_ino or before.st_mtime_ns != after.st_mtime_ns
            or before.st_size != after.st_size or metadata(dst).st_size != before.st_size):
        raise Changed("备份期间文件正在更新，将自动重试。")
    if key.endswith(".json") and ("/" not in key or key.startswith(ASSETS+"/")):
        try:
            with dst.open("r", encoding="utf-8-sig") as f:
                value = json.load(f, parse_constant=reject_constant)
            if "/" not in key and not isinstance(value, list):
                raise ValueError()
        except (ValueError, RecursionError) as err:
            raise Problem(f"{key} 数据格式异常，请检查后重试。") from err
    return digest.hexdigest()


def owned(folder, owner):
    # The directory name commits to the original manifest bytes, which include
    # a random local identity and a per-copy nonce. Older manual backups, renamed
    # directories and snapshots from another installation never enter rotation.
    found = []
    for p in folder.iterdir():
        if not NAME.fullmatch(p.name):
            continue
        try:
            metadata(p, directory=True)
            file = p / "manifest.json"
            metadata(file)
            raw = file.read_bytes()
            if not p.name.endswith("-"+sha256(raw).hexdigest()[:16]):
                continue
            m = json.loads(raw)
            tag = m["automatic"]
            if (m["app"] == APP and m["kind"] == "automatic" and tag["owner"] == owner
                    and m["exportedAt"] and tag["hashes"]):
                found.append((p, m))
        except (Problem, OSError, ValueError, KeyError, TypeError):
            continue
    return sorted(found, key=lambda pair: pair[1]["exportedAt"], reverse=True)


def verified(directory, manifest, full=False):
    # Reject foreign files/directories, links and alterations before recycling.
    metadata(directory, directory=True)
    expected = {**manifest["sizes"], **manifest["assetSizes"], **manifest.get("profileSizes", {})}
    folders = {key.split("/", 1)[0] for key in expected if "/" in key}
    names = {key for key in expected if "/" not in key} | folders | {"manifest.json"}
    if {p.name for p in directory.iterdir()} != names:
        return False
    for sub in folders:
        base = directory / sub
        metadata(base, directory=True)
        if {sub+"/"+p.name for p in base.iterdir()} != {k for k in expected if k.startswith(sub+"/")}:
            return False
    tag = manifest["automatic"]
    for key, size in expected.items():
        p = directory / key
        s = metadata(p)
        if s.st_size != size or s.st_mtime_ns != tag["times"][key]:
            return False
        if full and file_hash(p) != tag["hashes"][key]:
            return False
    return True


def publish(req, source, folder, owner, paths, stamp, primary):
    domains = req["domains"]
    sizes, asset_sizes, profile_sizes, hashes, times = {}, {}, {}, {}, {}
    # Never evict a good copy first to make room. The staging area also needs
    # space for a temporary replica of the active database and journals.
    required = sum(metadata(src).st_size for src in paths.values())
    if ASSETS+"/"+DB in paths:
        for name in (DB, *JOURNALS):
            s = metadata(source/ASSETS/name, optional=True)
            required += s.st_size if s else 0
    if shutil.disk_usage(folder).free < required:
        raise Problem(f"自动备份空间不足，暂存需要约 {1+required//1048576} MB。请先释放磁盘空间。")
    with TemporaryDirectory(prefix=".pending-", dir=folder) as scratch:
        # Rename only the child so the context manager never owns the final copy.
        stage = Path(scratch) / "snapshot"
        stage.mkdir()
        for key, src in paths.items():
            dst = stage / key
            metadata(src)
            hashes[key] = copy_file(src, dst, key)
            s = metadata(dst)
            times[key] = s.st_mtime_ns
            (profile_sizes if key.startswith("profile-settings/") else asset_sizes if key.startswith(ASSETS+"/") else sizes)[key] = s.st_size
        if not any("/" not in k for k in sizes):
            # The legacy restore routine requires at least one collection, even
            # on a new installation that only has phone/asset or power data.
            key = "settings.json"
            (stage/key).write_bytes(b"[]")
            sizes[key] = 2
            hashes[key] = sha256(b"[]").hexdigest()
            times[key] = metadata(stage/key).st_mtime_ns
        now = datetime.now(timezone.utc)
        manifest = {
            "app": APP, "kind": "automatic", "version": req["version"],
            "exportedAt": now.isoformat(timespec="milliseconds").replace("+00:00","Z"),
            "domains": domains, "sizes": sizes, "assetSizes": asset_sizes, "profileSizes": profile_sizes,
            "automatic": {"owner": owner, "id": secrets.token_hex(16), "stamp": stamp, "primary": primary,
                          "hashes": hashes, "times": times}
        }
        raw = json.dumps(manifest, ensure_ascii=False, separators=(",", ":")).encode("utf8")
        with (stage/"manifest.json").open("xb") as f:
            f.write(raw)
            f.flush()
            os.fsync(f.fileno())
        if not verified(stage, manifest, full=True):
            raise Problem("自动备份文件清单校验未通过。")
        # Telemetry can change throughout a large backup. Each such file was
        # checked while being copied. Recheck all user-edited files together.
        if inventory(source, domains, folder.parent)[2] != primary:
            raise Changed("备份期间数据发生了变化，将自动重试。")
        name = "auto-" + now.strftime("%Y%m%d-%H%M%S%f")[:-3] + "-" + sha256(raw).hexdigest()[:16]
        dest = folder / name
        if os.path.lexists(dest):
            raise Problem("备份文件夹名称冲突，请稍后重试。")
        stage.rename(dest)
    return dest, manifest


def retire(directory, manifest):
    if not verified(directory, manifest, full=True):
        return False
    marker = directory / "manifest.json"
    metadata(marker)
    if not directory.name.endswith("-"+file_hash(marker)[:16]):
        return False
    # A user can select an old copy as their live data folder while this
    # process is running. Check the current pointer again just before removal.
    pointer = directory.parent.parent / "data-dir.txt"
    if metadata(pointer, optional=True) is not None:
        custom = pointer.read_text("utf-8-sig").strip()
        if custom and Path(custom).resolve().is_relative_to(directory.resolve()):
            return False
    # Delete only the exact verified files. Never recursively remove an old
    # folder: an unexpected file or directory is always preserved.
    folders = set()
    for key in manifest["automatic"]["hashes"]:
        p = directory / key
        if p.parent != directory:
            metadata(p.parent, directory=True)
            folders.add(p.parent)
        metadata(p)
        p.unlink()
    for sub in folders:
        sub.rmdir()
    marker.unlink()
    directory.rmdir()
    return True


def describe(result, entries):
    sizes = [sum(m["sizes"].values()) + sum(m["assetSizes"].values()) + sum(m.get("profileSizes", {}).values()) for _, m in entries]
    result.update(count=len(entries), latest=str(entries[0][0]) if entries else "",
                  lastAt=entries[0][1]["exportedAt"] if entries else "",
                  latestBytes=sizes[0] if sizes else 0, totalBytes=sum(sizes))


def run(req, result):
    folder = Path(req["folder"])
    source = Path(req["data"]).resolve(strict=True)
    metadata(source, directory=True)
    if (not folder.is_absolute() or folder.name != "auto-backups" or source.is_relative_to(folder.resolve())
            or folder.resolve().is_relative_to(source)):
        raise Problem("数据目录与自动备份目录必须相互独立，请检查数据目录设置。")
    if not req["domains"] or not all(re.fullmatch(r"[A-Za-z0-9_-]+", n) for n in req["domains"]):
        raise Problem("无法确定需要备份的数据范围。")
    folder.mkdir(exist_ok=True)
    metadata(folder, directory=True)
    with exclusive(folder) as owner:
        entries = owned(folder, owner)
        describe(result, entries)
        if len(entries) > req["keep"]:
            result["warning"] = "有旧副本已变动或被占用，已跳过清理。"
        paths, stamp, primary = inventory(source, req["domains"], folder.parent)
        if not paths and entries and not req["force"]:
            result["skipped"] = True
            return
        if not req["force"] and entries:
            latest = entries[0][1]
            age = datetime.now(timezone.utc) - datetime.fromisoformat(latest["exportedAt"].replace("Z","+00:00"))
            unchanged = latest["automatic"]["stamp"] == stamp
            # The power collector and sync heartbeats can update every minute.
            # Batch background-only traffic, including across app restarts.
            defer = latest["automatic"].get("primary") == primary and 0 <= age.total_seconds()*1000 < req["backgroundMs"]
            try:
                if (unchanged or defer) and verified(*entries[0]):
                    result["skipped"] = True
                    result["deferred"] = not unchanged
                    return
            except (Problem, OSError):
                pass
        current = publish(req, source, folder, owner, paths, stamp, primary)
        entries.insert(0, current)
        keep = max(1, int(req["keep"]))
        remaining = entries[:keep]
        result["warning"] = ""
        for old in entries[keep:]:
            try:
                if retire(*old):
                    continue
            except (Problem, OSError, ValueError, RuntimeError):
                pass
            remaining.append(old)
            result["warning"] = "有旧副本已变动或被占用，已跳过清理。"
        describe(result, remaining)


def main():
    result = {"error":"", "warning":"", "skipped":False, "retry":False, "deferred":False}
    try:
        req = json.load(sys.stdin)
        run(req, result)
    except Changed as err:
        result.update(error=str(err), retry=True)
    except Problem as err:
        result.update(error=str(err))
    except sqlite3.Error:
        result.update(error="资产数据库备份未完成，请检查数据库是否正常或被占用。")
    except OSError as err:
        if err.errno == errno.ENOSPC:
            result.update(error="磁盘空间不足，无法完成自动备份。")
        elif isinstance(err, FileNotFoundError):
            result.update(error="数据文件或备份目录已变化，将自动重试。", retry=True)
        else:
            result.update(error="无法读写备份文件，请检查文件是否被占用及目录权限。")
    except Exception:
        result.update(error="自动备份未完成，请检查数据及备份目录。")
    print(json.dumps(result, ensure_ascii=True))


if __name__ == "__main__":
    main()
