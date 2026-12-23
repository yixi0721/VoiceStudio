# Run a release build against local QA fixtures only. Keep the release tree pristine.
param(
    [ValidateSet('check','demo','recovery','scale','durability','inspect')]
    [string]$Mode = 'check'
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot)
& 'E:\Codex\Tools\Use-Tools.ps1'
if (!(Test-Path -LiteralPath 'dist\VoiceStudio.exe')) { throw '需要先构建 Windows 发行目录' }
if (!(Test-Path -LiteralPath 'work\QA\asr.json')) { throw '未发现 work\QA 验收素材，参阅 docs\ARCHITECTURE.md' }
foreach ($forbidden in 'Data','location.json','resources\app\qa.cjs','resources\app\record.cjs') {
    if (Test-Path -LiteralPath (Join-Path 'dist' $forbidden)) { throw "需使用干净的 dist，发现 $forbidden" }
}
$workspace = (Get-Location).Path
$testRoot = Join-Path $workspace ("work\ux-" + $Mode + "-" + [guid]::NewGuid().ToString('N').Substring(0,8))
Copy-Item -LiteralPath (Join-Path $workspace 'dist') -Destination $testRoot -Recurse
$client = Join-Path $testRoot 'resources\app'
$case = switch ($Mode) {
    'recovery' { 'verify-ux' }
    'inspect' { 'inspect-ux' }
    'scale' { 'scale' }
    'durability' { 'durability' }
    default { 'ux' }
}
Copy-Item -LiteralPath "tests\$case.cjs" -Destination (Join-Path $client 'qa.cjs')
if ($Mode -eq 'demo') {
    Copy-Item -LiteralPath 'tests\record.cjs' -Destination $client
    Add-Content -LiteralPath (Join-Path $client 'preload.cjs') -Value 'contextBridge.exposeInMainWorld("sendFrame",b=>ipcRenderer.invoke("record-frame",b))'
}
$priorQA = $env:STUDIO_QA
$priorTest = $env:STUDIO_TEST
try {
    $env:STUDIO_QA = 'capture'
    $env:STUDIO_TEST = $Mode
    $scales = if ($Mode -eq 'scale') { '1','1.25','1.5','1.75','2' } else { 'native' }
    foreach ($scale in $scales) {
        node tests/seed.cjs $testRoot $Mode
        if ($LASTEXITCODE) { throw '样本准备失败' }
        $launch = @{
            FilePath = Join-Path $testRoot 'VoiceStudio.exe'
            WorkingDirectory = $testRoot
            WindowStyle = 'Hidden'
            PassThru = $true
        }
        if ($scale -ne 'native') { $launch.ArgumentList = "--force-device-scale-factor=$scale" }
        $proc = Start-Process @launch
        if (!$proc.WaitForExit(300000)) { throw '验收窗口仍在工作，请查看对应日志' }
        if ($proc.ExitCode) { throw "客户端退出码 $($proc.ExitCode)" }
        Start-Sleep -Milliseconds 350
    }
    $file = switch ($Mode) {
        'recovery' { 'UX\verify.txt' }
        'inspect' { 'UX\inspect.txt' }
        'scale' { 'QA\scale.txt' }
        'durability' { 'UX\stability.jsonl' }
        default { 'UX\trace.txt' }
    }
    $logs = Get-Content -LiteralPath (Join-Path $testRoot "Data\$file")
    $logs | Select-Object -Last 12
    if ($Mode -eq 'scale') {
        if (@($logs | Where-Object { $_ -like 'OK *' }).Count -ne 60) { throw '部分页面缩放未通过' }
    } elseif ($logs[-1] -notmatch 'done|complete') { throw '验收未完成，请检查详细日志' }
} finally {
    $env:STUDIO_QA = $priorQA
    $env:STUDIO_TEST = $priorTest
    Write-Output "独立验收目录 $testRoot"
}
