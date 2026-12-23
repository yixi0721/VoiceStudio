"""Produce and verify source and standalone desktop ZIPs from a clean VoiceStudio release."""
from pathlib import Path, PurePosixPath
import hashlib, json, sys, zipfile, os

project = Path(__file__).resolve().parents[1]
out = project / "outputs"
dist = project / "dist"
version = json.loads((project / "package.json").read_text("utf8"))["version"]
setup = out / "VoiceStudio-Setup.exe"
binary = out / "VoiceStudio-Windows-x64.zip"
sources = out / "VoiceStudio-Source.zip"
roots = ("src","backend","resources","tests","scripts","docs","README.md","README.en.md","LICENSE","THIRD-PARTY-NOTICES.md",".gitignore","build.ps1","setup.iss","package.json","pnpm-lock.yaml","pnpm-workspace.yaml","tsconfig.json")

def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream,'sha256').hexdigest()

def files(root, dirs):
    for path in dirs:
        for entry in (sorted(path.rglob('*')) if path.is_dir() else [path]):
            rel=entry.relative_to(root)
            if '__pycache__' in rel.parts or entry.suffix=='.pyc':
                continue
            if entry.resolve()!=entry or entry.is_symlink() or entry.is_junction():
                raise ValueError('Unexpected link '+str(rel))
            if set(s.casefold() for s in rel.parts).intersection({'data','.git','.env','work','node_modules','outputs','models','cache'}):
                raise ValueError('Not a clean release directory '+str(rel))
            if entry.is_dir():
                continue
            if (not entry.is_file() or entry.name.lower()=='location.json' or
                entry.suffix.lower() in {'.wav','.flac','.mp3','.mp4','.db','.log','.pth','.ckpt','.pt','.tmp','.sqlite','.bak','.lnk'}
                or (root==dist and entry.name in ('qa.cjs','record.cjs','electron.exe','default_app.asar'))):
                raise ValueError('Remove local files from release tree: '+str(rel))
            yield entry

def package(target,base,entries):
    index={f.relative_to(base).as_posix():f for f in entries}
    assert index and len(index)==len(set(k.casefold() for k in index))
    part=target.with_suffix('.partial')
    with zipfile.ZipFile(part,'w',zipfile.ZIP_DEFLATED,compresslevel=4) as arc:
        for key,path in sorted(index.items()):
            arc.write(path,key)
    with zipfile.ZipFile(part) as arc:
        assert len(arc.infolist())==len(index)
        for member in arc.infolist():
            rel=PurePosixPath(member.filename)
            assert not rel.is_absolute() and '..' not in rel.parts
            with arc.open(member) as data:
                assert hashlib.file_digest(data,'sha256').hexdigest()==sha(index[member.filename]),member.filename
    os.replace(part,target)
    print("Verified all members",target.name,len(index),flush=True)

def main():
    assert setup.is_file()
    assert f'AppVersion={version}\n' in (project/'setup.iss').read_text('utf8')
    assert json.loads((dist/'resources/app/package.json').read_text('utf8'))['version']==version
    assert (dist/'VoiceStudio.exe').is_file()
    assert not (dist/'Data').exists() and not (dist/'location.json').exists()
    assert not (dist/'resources/app/v2engine.cjs').exists()
    assert 'v5turbo' in (dist/'Backend/service.py').read_text('utf8')
    assert 'historyRemovalFiles' in (dist/'resources/app/ui.js').read_text('utf8')
    if '--source-only' not in sys.argv:
        package(binary,dist,files(dist,sorted(dist.iterdir())))
    package(sources,project,files(project,[project/k for k in roots]))
    lines=[sha(f).upper()+'  '+f.name+'\n' for f in (setup,binary,sources)]
    (out/'SHA256SUMS.txt').write_text(''.join(lines),encoding='ascii')
    print(''.join(lines),flush=True)

if __name__=='__main__':
    main()
