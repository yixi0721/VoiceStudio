param([ValidateSet('success','cancel','external','smoke')][string]$Phase='success',[string]$Engine,[int]$Port)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot)
& 'E:\Codex\Tools\Use-Tools.ps1'
$project=(Get-Location).Path
$stage=Join-Path $project "work\probe-$Phase"
$evidence=Join-Path $project "work\evidence\$Phase"
if((Test-Path -LiteralPath $stage) -or (Test-Path -LiteralPath dist\Data) -or (Test-Path -LiteralPath dist\location.json)){throw '请用独立的空测试目录'}
if(!$Port){
 $tcp=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0)
 $tcp.Start();$Port=$tcp.LocalEndpoint.Port;$tcp.Stop()
}
if($Port -eq 9872 -or $Port -le 1024){throw '请使用独立的测试端口'}
New-Item -ItemType Directory -Path $evidence -Force|Out-Null
Copy-Item -LiteralPath dist -Destination $stage -Recurse
Copy-Item -LiteralPath tests\engine-release.cjs -Destination "$stage\resources\app\qa.cjs"
$env:STUDIO_QA_PHASE=$Phase
$env:STUDIO_TEST_ENGINE=$Engine
$env:STUDIO_QA_PORT=[string]$Port
$env:STUDIO_QA='capture'
$env:STUDIO_EVIDENCE=$evidence
$proc=Start-Process -FilePath "$stage\VoiceStudio.exe" -WorkingDirectory $stage -WindowStyle Hidden -PassThru -RedirectStandardError "$evidence\err.log"
if(!$proc.WaitForExit(680000)){throw '请检查测试服务日志'}
Get-Content -LiteralPath "$evidence\run.log" -Tail 18
if(!(Select-String -LiteralPath "$evidence\run.log" -Pattern 'PASS ALL' -Quiet)){throw '验收任务出现错误'}
