"""Build the offline playtest and the static directory served at /no-goblins-please/."""

import hashlib
import json
import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
GAME = ROOT / "prototypes/first-level"


def main():
    version = json.loads((GAME / "package.json").read_text())["version"]
    npm = shutil.which("npm")
    if not npm:
        raise SystemExit("Install Node.js 22 with npm, then run npm ci in prototypes/first-level.")
    subprocess.run([npm, "run", "build:single"], cwd=GAME, check=True)
    landing = (ROOT / "site/playtest.html").read_text(encoding="utf-8")
    files = {
        "index.html": landing.replace("@@VERSION@@", version).replace("@@TAG@@", f"v{version}").encode(),
        "play/index.html": (GAME / "dist-single/no-goblins-please-first-level.html").read_bytes(),
        "LICENSE.txt": (ROOT / "LICENSE").read_bytes(),
        "ASSETS.md": (GAME / "ASSETS.md").read_bytes(),
    }
    for scene in ("cloister", "bridge", "boss-fight"):
        files[f"screenshots/{scene}.png"] = (GAME / f"docs/stills/{scene}.png").read_bytes()

    output = ROOT / "build/releases" / f"v{version}"
    output.mkdir(parents=True, exist_ok=True)
    archive = output / f"no-goblins-please-{version}.zip"
    with TemporaryDirectory(dir=output) as temp:
        work = Path(temp)
        with ZipFile(work / archive.name, "w") as bundle:
            for name, data in sorted(files.items()):
                entry = ZipInfo(f"no-goblins-please/{name}")  # Fixed timestamp across builds.
                entry.create_system = 3
                entry.external_attr = 0o100644 << 16
                bundle.writestr(entry, data, compress_type=ZIP_DEFLATED)
        digest = hashlib.sha256((work / archive.name).read_bytes()).hexdigest()
        checksum = f"{archive.name}.sha256"
        (work / checksum).write_bytes(f"{digest}  {archive.name}\n".encode("ascii"))
        for item in (archive.name, checksum):
            (work / item).replace(output / item)
    print(archive)
    print(f"SHA-256 {digest}")


if __name__ == "__main__":
    main()
