"""Build the offline playtest and the static directory served at /no-goblins-please/."""

import argparse
import hashlib
import json
import shutil
import subprocess
from html import escape
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
GAME = ROOT / "prototypes/first-level"
REPOSITORY = "https://github.com/pwlart/no-goblins-please"


def recent_commits(root):
    # Exported sources can sit inside another project's working tree.
    if not (root / ".git").exists() or not shutil.which("git"):
        return []
    log = subprocess.check_output(
        ["git", "log", "-15", "-z", "--no-show-signature", "--encoding=UTF-8",
         "--format=%H%x1f%cs%x1f%s", "HEAD", "--"],
        cwd=root, encoding="utf-8", errors="replace",
    )
    return [record.split("\x1f", 2) for record in log.split("\0") if record]


def changelog_highlights(path):
    lines = iter(path.read_text(encoding="utf-8").splitlines())
    for line in lines:
        if line.strip() == "## Highlights":
            break
    bullets = []
    for line in lines:
        if line.startswith("- "):
            bullets.append(line[2:].strip())
        elif bullets or line.startswith("#"):
            break
    if not bullets:
        raise ValueError(f"{path} needs a bullet list under '## Highlights'.")
    return bullets


def history_html(changelog, commits, source_ref):
    highlights = "\n".join(f"<li>{escape(item)}</li>" for item in changelog_highlights(changelog))
    if commits:
        rows = [
            f'<li><time datetime="{date}">{date}</time> '
            f'<a href="{REPOSITORY}/commit/{sha}"><code>{sha[:7]}</code></a> '
            f'<span>{escape(subject)}</span></li>'
            for sha, date, subject in commits
        ]
        history = '<ol class="commit-list">\n' + "\n".join(rows) + "\n</ol>"
    else:
        history = (f'<p>This source archive has no local Git history. '
                   f'<a href="{REPOSITORY}/commits/{escape(source_ref)}/">Browse commits on GitHub</a>.</p>')
    template = (ROOT / "site/playtest-history.html").read_text(encoding="utf-8")
    return template.format(highlights=highlights, history=history,
                           changelog_url=f"{REPOSITORY}/blob/{escape(source_ref)}/CHANGELOG.md").rstrip()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pwl-site", action="store_true", help="use the host site's shared design")
    parser.add_argument("--preview", action="store_true", help="link to the current commit for an untagged playtest")
    args = parser.parse_args()
    version = json.loads((GAME / "package.json").read_text())["version"]
    commits = recent_commits(ROOT)
    source_ref = f"v{version}"
    if args.preview:
        if not commits:
            parser.error("--preview needs a Git checkout to identify the untagged commit")
        source_ref = commits[0][0]
    history = history_html(ROOT / "CHANGELOG.md", commits, commits[0][0] if commits else source_ref)
    npm = shutil.which("npm")
    if not npm:
        raise SystemExit("Install Node.js 22 with npm, then run npm ci in prototypes/first-level.")
    subprocess.run([npm, "run", "build:single"], cwd=GAME, check=True)
    # Include the tools so that the offline Bell tower link works as well as normal play.
    with TemporaryDirectory() as temp:
        vesper = Path(temp) / "the-vesper-crossing.html"
        subprocess.run(["node", ROOT / "docs/concept/tools/pack-vesper.cjs", vesper], check=True)
        crossing = vesper.read_bytes()
    template = "pwl.html" if args.pwl_site else "playtest.html"
    shell = (ROOT / "site" / template).read_text(encoding="utf-8")
    main_content = (ROOT / "site/playtest-main.html").read_text(encoding="utf-8")
    landing = shell.replace("@@PLAYTEST_MAIN@@", main_content.rstrip("\n"))
    shared_css = (ROOT / "site/playtest-shared.css").read_text(encoding="utf-8")
    landing = landing.replace("@@PLAYTEST_CSS@@", shared_css.rstrip())
    landing = landing.replace("@@VERSION@@", version).replace("@@TAG@@", source_ref)
    files = {
        "index.html": landing.replace("@@PROJECT_HISTORY@@", history).encode(),
        "play/index.html": (GAME / "dist-single/no-goblins-please-first-level.html").read_bytes(),
        "kopflos/index.html": (ROOT / "prototypes/kopflos/kopflos.html").read_bytes(),
        "screenshots/kopflos-grave.jpg": (ROOT / "prototypes/kopflos/docs/grave.jpg").read_bytes(),
        "vesper/index.html": crossing,
        "screenshots/vesper-bell-warden-slam.png": (ROOT / "docs/screenshots/vesper-bell-warden-slam.png").read_bytes(),
        "LICENSE.txt": (ROOT / "LICENSE").read_bytes(),
        "ASSETS.md": (GAME / "ASSETS.md").read_bytes(),
    }
    for scene in ("cloister", "bridge", "boss-fight"):
        files[f"screenshots/{scene}.png"] = (GAME / f"docs/stills/{scene}.png").read_bytes()
    if args.pwl_site:
        artwork = ROOT / "docs/concept/art/chatgpt-concepts/01-moonlit-monastery.jpg"
        files["moonlit-monastery.jpg"] = artwork.read_bytes()
        cover = ROOT / "site/art/no-goblins-please-cover-v1.jpg"
        files[cover.name] = cover.read_bytes()

    output = ROOT / "build/releases" / f"v{version}"
    output.mkdir(parents=True, exist_ok=True)
    suffix = "-pwl" if args.pwl_site else ""
    archive = output / f"no-goblins-please-{version}{suffix}.zip"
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
