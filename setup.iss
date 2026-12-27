[Setup]
AppId=VoiceStudio.ShengYu
AppName=声屿 VoiceStudio
AppVersion=1.4.0
VersionInfoVersion=1.4.0.0
DefaultDirName={localappdata}\Programs\VoiceStudio
PrivilegesRequired=lowest
OutputDir=outputs
OutputBaseFilename=VoiceStudio-Setup
SetupIconFile=resources\VoiceStudio.ico
UninstallDisplayIcon={app}\VoiceStudio.exe
Compression=lzma2/fast
SolidCompression=yes
WizardStyle=modern
DisableProgramGroupPage=yes
CloseApplications=no
[Files]
Source: "dist\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion; Excludes: "\Data\*,*.log,location.json,qa.cjs"
[Icons]
Name: "{userdesktop}\声屿"; Filename: "{app}\VoiceStudio.exe"; WorkingDir: "{app}"
Name: "{userprograms}\声屿"; Filename: "{app}\VoiceStudio.exe"; WorkingDir: "{app}"
[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: none; ValueName: "VoiceStudio"; Flags: dontcreatekey uninsdeletevalue


[Messages]
SetupAppTitle=安装
SetupWindowTitle=安装 %1
UninstallAppTitle=卸载
UninstallAppFullTitle=卸载 %1
ButtonBack=上一步(&B)
ButtonNext=下一步(&N)
ButtonInstall=安装(&I)
ButtonOK=确定
ButtonCancel=取消
ButtonYes=是(&Y)
ButtonNo=否(&N)
ButtonFinish=完成
ButtonBrowse=浏览…
ButtonWizardBrowse=浏览…
ButtonNewFolder=新建文件夹
WizardSelectDir=选择安装目录
SelectDirDesc=将 [name] 安装到哪里？
SelectDirLabel3=[name] 将安装至以下目录。
SelectDirBrowseLabel=单击下一步继续，或浏览其他位置。
DiskSpaceGBLabel=至少需要 [gb] GB 可用空间。
DiskSpaceMBLabel=至少需要 [mb] MB 可用空间。
WizardReady=准备安装
ReadyLabel1=即将在这台电脑安装 [name]。
ReadyLabel2a=单击安装继续，或返回修改设置。
ReadyLabel2b=单击安装继续。
ReadyMemoDir=目标位置
WizardPreparing=准备安装
PreparingDesc=正在准备安装 [name]。
WizardInstalling=正在安装
InstallingLabel=正在安装 [name]，请稍候。
StatusCreateDirs=创建目录…
StatusExtractFiles=解压程序文件…
StatusCreateIcons=创建快捷方式…
StatusSavingUninstall=记录卸载信息…
FinishedHeadingLabel=[name] 安装完成
FinishedLabel=可从桌面或开始菜单启动声屿。首次运行将连接本机 GPT-SoVITS 引擎。
ClickFinish=单击完成退出安装程序。
ConfirmUninstall=确定卸载 %1？个人数据与 GPT-SoVITS 引擎将保留。
UninstallStatusLabel=正在卸载 %1。
UninstalledAll=%1 已卸载。
ExitSetupTitle=退出安装
ExitSetupMessage=安装尚未完成，确定退出吗？


