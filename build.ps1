param([switch]$SkipInstaller)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
if (Test-Path -LiteralPath 'E:\Codex\Tools\Use-Tools.ps1') {
    & 'E:\Codex\Tools\Use-Tools.ps1'
}
New-Item -ItemType Directory -Force work,outputs | Out-Null
$zip=Join-Path $PSScriptRoot 'work\electron.zip'
if(!(Test-Path -LiteralPath $zip)){
    curl.exe -fLsS --retry 3 -o $zip https://github.com/electron/electron/releases/download/v45.8.2/electron-v45.8.2-win32-x64.zip
    if($LASTEXITCODE){throw 'Electron 下载失败'}
}
if((Get-FileHash -LiteralPath $zip).Hash -ne '995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3'){throw 'Electron 校验失败'}
if(!(Test-Path work\electron\electron.exe)){
    New-Item -ItemType Directory -Force work\electron | Out-Null
    tar.exe -xf $zip -C work\electron
    if($LASTEXITCODE){throw 'Electron 解压失败'}
}
pnpm install --frozen-lockfile
if($LASTEXITCODE){throw '依赖安装失败'}
pnpm run check
if($LASTEXITCODE){throw '类型检查失败'}
pnpm run build
if($LASTEXITCODE){throw '构建失败'}
if(!$SkipInstaller){
    ISCC.exe /Qp setup.iss
    if($LASTEXITCODE){throw '安装包生成失败'}
}

