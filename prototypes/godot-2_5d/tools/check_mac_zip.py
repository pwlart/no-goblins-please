"""Checks that a macOS export zip is a stand-alone app.

Usage: python tools/check_mac_zip.py <zip>

Exit 0 only if the zip holds exactly one .app, that app has an executable in Contents/MacOS (the one named by
CFBundleExecutable in Contents/Info.plist when there is one) and the game data is there: a .pck in
Contents/Resources, or a .pck embedded in the executable (it ends with the GDPC marker).
"""
import plistlib
import sys
import zipfile

PCK_MAGIC = b"GDPC"


def app_roots(names):
    """Top-level-or-deeper folders ending in .app (outermost only), e.g. 'Game.app/'."""
    roots = set()
    for n in names:
        parts = n.split("/")
        for i, p in enumerate(parts[:-1]):
            if p.endswith(".app"):
                roots.add("/".join(parts[:i + 1]) + "/")
                break
    return sorted(roots)


def check(path):
    """Returns a list of problems; empty means the zip is a valid stand-alone app."""
    try:
        zf = zipfile.ZipFile(path)
    except (zipfile.BadZipFile, OSError) as e:
        return ["cannot open zip: %s" % e]
    with zf:
        names = zf.namelist()
        roots = app_roots(names)
        if len(roots) != 1:
            return ["expected exactly one .app, found %d: %s" % (len(roots), roots)]
        root = roots[0]
        problems = []
        files = [n for n in names if n.startswith(root) and not n.endswith("/")]
        macos = [n for n in files if n.startswith(root + "Contents/MacOS/") and n.count("/") == root.count("/") + 2]
        wanted = None
        plist_name = root + "Contents/Info.plist"
        if plist_name in names:
            try:
                wanted = plistlib.loads(zf.read(plist_name)).get("CFBundleExecutable")
            except Exception:
                problems.append("Info.plist is not readable")
        exe = None
        if wanted:
            exe = root + "Contents/MacOS/" + wanted
            if exe not in names:
                problems.append("missing Contents/MacOS/%s" % wanted)
                exe = None
        elif macos:
            exe = macos[0]
        else:
            problems.append("no program in Contents/MacOS")
        pcks = [n for n in files if n.startswith(root + "Contents/Resources/") and n.endswith(".pck")]
        if not pcks and exe is not None:
            info = zf.getinfo(exe)
            if info.file_size < len(PCK_MAGIC):
                problems.append("program is empty")
            else:
                with zf.open(exe) as f:
                    tail = b""
                    while True:  # read to the end in chunks, keep the last bytes
                        chunk = f.read(1 << 20)
                        if not chunk:
                            break
                        tail = (tail + chunk)[-len(PCK_MAGIC):]
                if tail[-len(PCK_MAGIC):] != PCK_MAGIC:
                    problems.append("no .pck in Contents/Resources and none embedded in the program")
        return problems


def main(argv):
    if len(argv) != 2:
        print(__doc__)
        return 2
    problems = check(argv[1])
    if problems:
        for p in problems:
            print("FAIL:", p)
        return 1
    print("OK: one .app with a program and its game data")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
