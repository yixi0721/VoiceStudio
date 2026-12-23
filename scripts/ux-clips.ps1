$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
& 'E:\Codex\Tools\Use-Tools.ps1'
$ff="$env:USERPROFILE\.codex\skills\ffmpeg-skill\scripts"
$folder=New-Item -ItemType Directory -Force outputs/UX/Clips
$src='outputs/UX/VoiceStudio.mp4'
python "$ff\probe.py" $src --json >work/ux/clip-input.json
$segments=@(@('Theme',0,2.5),@('Navigation',2,12.3),@('Voice',12.05,16.1),@('Focus',17.6,19.55),@('Generate',19,47.4),@('Player',47.2,58.5))
foreach($clip in $segments){
 $name=$clip[0];$video="$folder\$name.mp4"
 $options=@($src,'--start',$clip[1],'--end',$clip[2],'--accurate','--no-declick','--preset','veryfast','--quality','17','-o',$video)
 python "$ff\cut.py" @options --dry-run --json-brief *> "work/ux/$name-plan.log"
 if($LASTEXITCODE){throw $name}
 python "$ff\cut.py" @options --json >"work/ux/$name.json" 2>"work/ux/$name.err"
 if($LASTEXITCODE){throw $name}
 $id=(Get-Content "work/ux/$name.json" -Raw|ConvertFrom-Json).output_identity
 python "$ff\check.py" $video --platform custom --expect-identity "$($id.size):$($id.mtime_ns)" --json >"work/ux/$name-check.json"
 python "$ff\look.py" $video --tiles 2x1 --width 500 --dry-run --json-brief -o "work/ux/$name-sheet.png" *> "work/ux/$name-look.log"
 python "$ff\look.py" $video --tiles 2x1 --width 500 --json-brief -o "work/ux/$name-sheet.png" *> "work/ux/$name-look.log"
 $name
}
