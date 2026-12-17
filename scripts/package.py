"""Package only the extension, with separate local and managed artifacts."""
import argparse
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

parser = argparse.ArgumentParser()
parser.add_argument('--demo', action='store_true')
args = parser.parse_args()
root = Path(__file__).resolve().parents[1] / 'dist'
settings = json.loads((root/'cloud.json').read_text())
if args.demo:
    if settings.get('managed') or settings.get('supabase'):
        raise SystemExit('Demo requires an unconfigured local build')
else:
    if not (settings.get('managed') is True and settings.get('supabase') and settings.get('aiOrigin') and settings.get('publishableKey','').startswith('sb_publishable_')):
        raise SystemExit('Build with npm run build:managed first')
name = root.parent / ('Universal-AI-Form-Filler-demo.zip' if args.demo else 'Universal-AI-Form-Filler-managed.zip')
with ZipFile(name,'w',ZIP_DEFLATED) as z:
    for path in root.rglob('*'):
        if path.is_file():
            if path.suffix not in ('.js','.html','.css','.png','.json') or path.name in ('app.js','login.js','login.html','index.html'):
                raise SystemExit('Unexpected extension file: '+path.name)
            z.write(path,path.relative_to(root))
with ZipFile(name) as z:
    assert z.testzip() is None
    assert {'worker.js','content.js','popup.html','dashboard.html','cloud.json','manifest.json'} <= set(z.namelist())
    assert json.loads(z.read('manifest.json'))['manifest_version']==3
    print('Verified',name.name,len(z.namelist()),'files')
