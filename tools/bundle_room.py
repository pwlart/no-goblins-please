"""Package an installed desktop room or the single-file web build for playtesting."""
import argparse
import hashlib
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('kind', choices=('desktop', 'web'))
    parser.add_argument('directory', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    base = args.directory
    files = {name: (ROOT / 'native' / name).read_bytes() for name in ('PLAYTEST.md', 'PLAYTEST-LOG.md')}
    for path in sorted((base / 'licences').glob('*')):
        if path.is_file():
            files['licences/' + path.name] = path.read_bytes()
    if not {'licences/LICENSE', 'licences/LICENSE-SDL3.txt'} <= files.keys():
        parser.error('Package the pinned SDL build with its game and SDL licences.')
    if args.kind == 'web':
        files['ngp-room.html'] = (base / 'ngp-room.html').read_bytes()
    else:
        ext = '.exe' if (base / 'bin/ngp-room.exe').is_file() else ''
        names = ['bin/ngp-room' + ext, 'bin/ngp-replay' + ext, 'levels/test-room.txt',
                 'replays/greybox-gate-bot.json', 'replays/running-jump-throw.json']
        for excerpt in ('first-hollow', 'first-gap', 'high-ledge', 'gate-ladder', 'gate-knives'):
            names.extend((f'levels/{excerpt}.txt', f'replays/{excerpt}-bot.json'))
        files['tools/playtest_report.py'] = (ROOT / 'tools/playtest_report.py').read_bytes()
        for name in names:
            files[name] = (base / name).read_bytes()
    files['REVISION.txt'] = (base / 'REVISION.txt').read_bytes()
    files['SHA256SUMS'] = ''.join(f'{hashlib.sha256(data).hexdigest()}  {name}\n'
                                  for name, data in sorted(files.items())).encode()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(args.output, 'w') as archive:
        for name, data in sorted(files.items()):
            entry = ZipInfo(name)
            entry.create_system = 3
            entry.external_attr = (0o100755 if name.startswith('bin/') else 0o100644) << 16
            archive.writestr(entry, data, compress_type=ZIP_DEFLATED)
    print(f'{args.output.name}  {hashlib.sha256(args.output.read_bytes()).hexdigest()}')


if __name__ == '__main__':
    main()
