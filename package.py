"""Package an allow-listed build with the official vsce CLI. Never publish."""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from zipfile import ZipFile

base = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument('--local', action='store_true', help='Personal use only. Enable tab titles and automatic quota checks.')
parser.add_argument('--publisher', help='Verified publisher ID for distribution')
args = parser.parse_args()
if args.local and args.publisher:
    parser.error('Choose a local build or a publisher build.')
info = json.loads((base / 'package.json').read_text())
if args.publisher:
    if not re.fullmatch('[a-zA-Z0-9][a-zA-Z0-9-]*', args.publisher):
        parser.error('Invalid publisher ID')
    info['publisher'] = args.publisher
if args.local:
    info['publisher'] = 'local-tools'
    info['displayName'] = 'Codex Tabs'
    settings = info['contributes']['configuration']['properties']
    settings['codexTabs.tabTitles']['default'] = True
    settings['codexTabs.usageMode']['default'] = 'auto'
suffix = '-personal' if args.local else ''
dest = base / f"{info['publisher']}.{info['name']}-{info['version']}{suffix}.vsix"
tool = os.environ.get('VSCE') or shutil.which('vsce')
if not tool:
    raise SystemExit('Set VSCE to the path of @vscode/vsce. See RELEASE.md.')
subprocess.run(['npm', 'run', 'check'], cwd=base, check=True)
with tempfile.TemporaryDirectory(prefix='tabs-package-') as tmp:
    stage = Path(tmp)
    for name in info['files']:
        target = stage / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(base / name, target)
    info.pop('scripts', None)
    (stage / 'package.json').write_text(json.dumps(info, indent=2) + '\n')
    subprocess.run([tool, 'package', '--no-dependencies', '--target', 'darwin-arm64',
                    '--allow-missing-repository', '--no-rewrite-relative-links',
                    '--out', str(dest)], cwd=stage, check=True)
with ZipFile(dest) as package:
    assert package.testzip() is None
    content = {p.lower() for p in package.namelist() if not p.endswith('/')}
    expected = {'[content_types].xml', 'extension.vsixmanifest', 'extension/package.json'}
    expected.update('extension/' + f.lower() for f in info['files'])
    assert content == expected, content.symmetric_difference(expected)
    assert json.loads(package.read('extension/package.json')) == info
print(dest)
