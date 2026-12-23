param($seconds=65)
$ErrorActionPreference='Stop'
& 'E:\Codex\Tools\Use-Tools.ps1'
$rows=for($i=0;$i -lt $seconds;$i+=2){
    $front=Get-Process VoiceStudio -ErrorAction SilentlyContinue
    $back=Get-Process python -ErrorAction SilentlyContinue | Where-Object {$_.Path -like 'E:\AI-Tools\GPT-SoVITS-V5\*\runtime\python.exe'}
    $gpu=(nvidia-smi --query-gpu=memory.used,utilization.gpu --format=csv,noheader,nounits) -split ', '
    [pscustomobject]@{
        Time=(Get-Date).ToString('HH:mm:ss.fff')
        FrontMiB=[int](($front|Measure-Object WorkingSet64 -Sum).Sum/1MB)
        EngineMiB=[int](($back|Measure-Object WorkingSet64 -Sum).Sum/1MB)
        CPUSeconds=[math]::Round(((@($front)+@($back))|Measure-Object CPU -Sum).Sum,2)
        TotalGpuMiB=$gpu[0]
        GpuPercent=$gpu[1]
    }
    Start-Sleep -Seconds 2
}
$rows|Export-Csv -Path outputs\performance.csv -NoTypeInformation
