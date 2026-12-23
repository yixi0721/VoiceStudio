param(
    [Parameter(Mandatory)][ValidateSet('references','v5','fast','archive')][string]$Phase,
    [string]$ReferenceAudio='E:\AI-Tools\GPT-SoVITS-V5\参考音频.wav'
)
$ErrorActionPreference='Stop'
$project=(Resolve-Path -LiteralPath (Split-Path -Parent $PSScriptRoot)).Path
Set-Location -LiteralPath $project
& 'E:\Codex\Tools\Use-Tools.ps1'
$work=(Resolve-Path -LiteralPath (Join-Path $project 'work')).Path
if(!(Test-Path -LiteralPath "$project\dist\VoiceStudio.exe") -or (Test-Path -LiteralPath "$project\dist\Data") -or (Test-Path -LiteralPath "$project\dist\location.json")){throw '测试只允许使用不含用户数据的构建目录'}
$stamp=Get-Date -Format 'MMdd-HHmmss'
$copy=Join-Path $work ("patch-$Phase-$stamp")
$env:STUDIO_EVIDENCE=Join-Path $work ("evidence-$Phase-$stamp")
New-Item -ItemType Directory -Path $env:STUDIO_EVIDENCE|Out-Null
if ($Phase -eq 'archive'){
    [System.IO.Compression.ZipFile]::ExtractToDirectory("$project\outputs\VoiceStudio-Windows-x64.zip",$copy)
} else {
    Copy-Item -LiteralPath "$project\dist" -Destination $copy -Recurse
}
if((Test-Path -LiteralPath "$copy\Data") -or (Test-Path -LiteralPath "$copy\location.json") -or (Test-Path -LiteralPath "$copy\resources\app\qa.cjs")){throw '测试副本不干净'}
if($Phase -eq 'references'){Copy-Item -LiteralPath $ReferenceAudio -Destination "$copy\参考音频.wav"}
$port=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0)
$port.Start()
$env:STUDIO_QA_PORT=[string]$port.LocalEndpoint.Port
$port.Stop()
if($env:STUDIO_QA_PORT -eq '9872'){throw '端口冲突'}
$env:STUDIO_QA='capture'
$env:STUDIO_QA_PHASE=$Phase
$driver=if($Phase -eq 'references'){'references.cjs'}else{'v5-release.cjs'}
$injected=Join-Path $copy 'resources\app\qa.cjs'
Copy-Item -LiteralPath "$PSScriptRoot\$driver" -Destination $injected
try{
    $proc=Start-Process -WindowStyle Hidden -FilePath "$copy\VoiceStudio.exe" -WorkingDirectory $copy -PassThru -RedirectStandardError "$env:STUDIO_EVIDENCE\stderr.log"
    if(!$proc.WaitForExit(420000)){throw '测试超时'}
    if($proc.ExitCode -ne 0){throw "应用程序返回异常状态 $($proc.ExitCode)"}
    $report=Join-Path $env:STUDIO_EVIDENCE 'test.log'
    Get-Content -LiteralPath $report -Tail 14
    if(!(Select-String -LiteralPath $report -Pattern 'PASS ALL' -Quiet)){throw '应用验收失败'}
    if(Select-String -LiteralPath "$env:STUDIO_EVIDENCE\stderr.log" -Pattern 'Error occurred in handler|database is not open|Invalid state|uncaught' -Quiet){throw '后台记录到错误'}
    if($Phase -eq 'v5' -or $Phase -eq 'fast'){
        Start-Sleep -Milliseconds 550
        if(Get-NetTCPConnection -LocalPort ([int]$env:STUDIO_QA_PORT) -State Listen -ErrorAction SilentlyContinue){throw '测试端口仍在监听'}
        Add-Content -LiteralPath $report -Value 'PASS test port released'
    }
}finally{
    if((Test-Path -LiteralPath $injected) -and ((Get-FileHash -LiteralPath $injected).Hash -eq (Get-FileHash -LiteralPath "$PSScriptRoot\$driver").Hash)){Remove-Item -LiteralPath $injected}
    Write-Host "Evidence $env:STUDIO_EVIDENCE"
}
