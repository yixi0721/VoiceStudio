param([string]$CaseFile, [string]$InstalledDir)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
& 'E:\Codex\Tools\Use-Tools.ps1'
$root=(Get-Location).Path
if ((Test-Path dist\Data) -or (Test-Path dist\location.json) -or (Test-Path dist\resources\app\qa.cjs)){throw '要求干净的 dist 目录'}
$tag=Get-Date -Format 'MMdd-HHmmssfff'
$testRoot=Join-Path $root "work\rhythm-$tag"
if ($InstalledDir) {
    # Only copy the release manifest. Never import real Data, location or test hooks.
    foreach ($file in (Get-ChildItem -LiteralPath "$root\dist" -File -Recurse)) {
        $rel=[IO.Path]::GetRelativePath("$root\dist",$file.FullName)
        $actual=Join-Path $InstalledDir $rel
        if ((Get-FileHash -LiteralPath $actual).Hash -ne (Get-FileHash -LiteralPath $file.FullName).Hash) {throw "安装文件差异 $rel"}
        $target=Join-Path $testRoot $rel
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $target) | Out-Null
        Copy-Item -LiteralPath $actual -Destination $target
    }
} else {
    Copy-Item -LiteralPath "$root\dist" -Destination $testRoot -Recurse
}
Copy-Item -LiteralPath "$root\tests\rhythm.cjs" -Destination "$testRoot\resources\app\qa.cjs"
$env:STUDIO_EVIDENCE=Join-Path $root "work\check-$tag"
New-Item -ItemType Directory -Path $env:STUDIO_EVIDENCE|Out-Null
$env:STUDIO_QA='capture'
$env:STUDIO_CUE_CASE=''
if ($CaseFile) {$env:STUDIO_CUE_CASE=(Resolve-Path -LiteralPath $CaseFile).Path}
$listener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0)
$listener.Start()
$env:STUDIO_QA_PORT=[string]$listener.LocalEndpoint.Port
$listener.Stop()
Write-Host "EVIDENCE $env:STUDIO_EVIDENCE"
$proc=Start-Process -FilePath "$testRoot\VoiceStudio.exe" -WorkingDirectory $testRoot -WindowStyle Hidden -PassThru -RedirectStandardError "$env:STUDIO_EVIDENCE\err.log"
if (!$proc.WaitForExit(420000)) {throw '运行测试超时，请查看证据目录'}
$log=Join-Path $env:STUDIO_EVIDENCE 'steps.txt'
Get-Content $log -Tail 14
if($proc.ExitCode -or !(Select-String -LiteralPath $log -Pattern 'PASS ALL' -Quiet)){throw '声屿桌面回归未通过'}
