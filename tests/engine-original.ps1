param([Parameter(Mandatory)][string] $Original)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot)
& 'E:\Codex\Tools\Use-Tools.ps1'
# Isolate weight.json, logs and temp data; reference the existing Python and model trees.
$root=Join-Path (Get-Location).Path 'work\original-fixture'
if(Test-Path -LiteralPath $root){throw '请选择未使用的测试目录'}
New-Item -ItemType Directory -Path $root,"$root\tools","$root\TEMP" |Out-Null
Copy-Item -LiteralPath "$Original\local_tts.py","$Original\config.py" -Destination $root
Copy-Item "$Original\tools\*.py" -Destination "$root\tools"
Copy-Item -LiteralPath "$Original\tools\i18n" -Destination "$root\tools" -Recurse
foreach($name in 'GPT_SoVITS','runtime'){
  New-Item -ItemType Junction -Path "$root\$name" -Target "$Original\$name"|Out-Null
}
$env:TEMP="$root\TEMP"
$env:TMP=$env:TEMP
$env:GRADIO_TEMP_DIR=$env:TEMP
$env:PATH="$root\runtime;$root\runtime\Scripts;$root;$env:PATH"
$env:PYTHONDONTWRITEBYTECODE='1'
$env:PYTHONUTF8='1'
$env:PYTHONNOUSERSITE='1'
$env:GSV_OPEN='0'
$tcp=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0)
$tcp.Start();$port=$tcp.LocalEndpoint.Port;$tcp.Stop()
if($port -eq 9872){throw '端口冲突'}
$env:infer_ttswebui=[string]$port
$python="$root\runtime\python.exe"
$guard=Join-Path (Get-Location).Path 'backend\engine_guard.py'
Set-Content -LiteralPath "$root\port.txt" -Value $port
$server=Start-Process -FilePath $python -ArgumentList '-u','local_tts.py' -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput "$root\start.log" -RedirectStandardError "$root\stderr.log"
Write-Output "test original PID $($server.Id) @ $port"
try{
 for($i=0;$i -lt 145;$i++){
   if($server.HasExited){Get-Content "$root\stderr.log" -Tail 8;throw '测试副本提前退出'}
   try{$reply=Invoke-RestMethod -Uri "http://127.0.0.1:$port/config" -TimeoutSec 2 -DisableKeepAlive -NoProxy; if($reply.app_id){break}}catch{}
   Start-Sleep -Milliseconds 650
 }
 Push-Location $root
 try{
   $info=(& $python -I -B -X utf8 $guard inspect $port | ConvertFrom-Json)
   if(!$info.identity -or !$info.identity.StartsWith("$($server.Id):")){throw "无法核实测试服务 $($info.error)"}
   $invalid=& $python -I -B -X utf8 $guard release $port 'stale-id'|ConvertFrom-Json
   if(!$invalid.error -or $server.HasExited){throw '错误身份保护失败'}
   $client=[Net.Sockets.TcpClient]::new('127.0.0.1',$port)
   try{
     $busy=& $python -I -B -X utf8 $guard release $port $info.identity|ConvertFrom-Json
     if(!$busy.error -or $server.HasExited){throw '活动连接保护失败'}
     Write-Host 'PASS ignored stale identity and busy connection'
   }finally{$client.Dispose()}
 }finally{Pop-Location}
 & .\tests\engine-release.ps1 -Phase external -Port $port -Engine $root
}finally{
 # Never act on another port or a replacement process.
 if(!$server.HasExited){
   Push-Location $root
   try{
     $id=& $python -I -B -X utf8 $guard inspect $port |ConvertFrom-Json
     if($id.identity -and $id.identity.StartsWith("$($server.Id):")){& $python -I -B -X utf8 $guard release $port $id.identity}
   }finally{Pop-Location}
 }
 if($server.HasExited -and !(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)){
   foreach($leaf in 'GPT_SoVITS','runtime'){
     $j=Get-Item -LiteralPath (Join-Path $root $leaf)
     $expected=(Resolve-Path -LiteralPath (Join-Path $Original $leaf)).Path
     if($j.LinkType -eq 'Junction' -and $j.Target -eq $expected -and $j.FullName -eq "$root\$leaf"){
       Remove-Item -LiteralPath $j.FullName -Force
     }
   }
 }
}
