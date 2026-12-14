# Only run in the disposable Windows CI account. Install the published previous
# release, keep it running, and exercise the real graphical upgrade wizard.
param([Parameter(Mandatory)][string]$SetupFile)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
  throw 'This check requires a fresh GitHub-hosted Windows runner.'
}
$directory = Join-Path $env:LOCALAPPDATA 'Programs\PaintPlus'
if (Test-Path $directory) { throw 'Upgrade fixture requires a clean profile.' }
$old = (Resolve-Path 'downloads/PaintPlus-Setup-1.0.12-x64.exe').Path
if ((Get-FileHash $old).Hash -ne '3d6198d2e46e039bd6a0f3aeed9de8ec996bce9229f72cf53037734ef6c7e882') {
  throw 'Incorrect previous installer'
}
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$exe = Join-Path $directory 'PaintPlus.exe'
$asar = Join-Path $directory 'resources\app.asar'
$project = Join-Path $directory 'Upgrade check.paintplus'
$previous = Start-Process -FilePath $old -ArgumentList '/S' -Wait -PassThru
if ($previous.ExitCode -ne 0 -or !(Test-Path $exe)) { throw 'Previous installation failed' }
Copy-Item 'docs/SpeechExample.paintplus' $project
$projectHash = (Get-FileHash $project).Hash
$exeHash = (Get-FileHash $exe).Hash
$asarHash = (Get-FileHash $asar).Hash
# This is the first file that old Setup extracted before hitting the locked EXE.
$license = Get-Item (Join-Path $directory 'LICENSE.electron.txt')
$license.LastWriteTimeUtc = [DateTime]::UtcNow.AddDays(-10)
$stamp = $license.LastWriteTimeUtc
function Assert-OldInstall {
  if ((Get-Item $license.FullName).LastWriteTimeUtc -ne $stamp -or
      (Get-FileHash $exe).Hash -ne $exeHash -or (Get-FileHash $asar).Hash -ne $asarHash) {
    throw 'Setup modified the installation while a file was locked'
  }
}
function Assert-BlockedSetup {
  $blocked = Start-Process -FilePath $SetupFile -ArgumentList '/S' -PassThru
  if (!$blocked.WaitForExit(60000) -or $blocked.ExitCode -ne 32) {
    throw "Locked silent install returned $($blocked.ExitCode) instead of 32"
  }
  Assert-OldInstall
}
# Drive only controls owned by the installer process, without depending on the
# runner's screen resolution, foreground window or mouse position.
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class SetupWizard {
  delegate bool Callback(IntPtr window,IntPtr data);
  [DllImport("user32.dll")] static extern bool EnumWindows(Callback callback,IntPtr data);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent,Callback callback,IntPtr data);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window,out int process);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
  [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr window);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr window,uint msg,IntPtr wp,StringBuilder lp);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr window,uint msg,IntPtr wp,IntPtr lp);
  public static IntPtr Find(int process,string text) {
    IntPtr result=IntPtr.Zero;
    EnumWindows((root,d)=>{
      int id; GetWindowThreadProcessId(root,out id);
      if(id!=process || !IsWindowVisible(root)) return true;
      EnumChildWindows(root,(child,c)=>{
        if(!IsWindowVisible(child)) return true;
        var title=new StringBuilder(1024);
        SendMessage(child,13,(IntPtr)title.Capacity,title);
        string label=title.ToString().Replace("&","").Trim();
        bool prompt=text.StartsWith("PaintPlus Setup");
        if(prompt ? label.StartsWith(text) : IsWindowEnabled(child) && label.TrimEnd(' ', '>')==text){
          result=child; return false;
        }
        return true;
      },IntPtr.Zero);
      return result==IntPtr.Zero;
    },IntPtr.Zero);
    return result;
  }
  public static void Click(IntPtr button) {
    if(!PostMessage(button,0xF5,IntPtr.Zero,IntPtr.Zero)) throw new Exception("BM_CLICK failed");
  }
}
'@
function Find-SetupControl([string]$Text) {
  Write-Host "Waiting for installer control $Text"
  $deadline = [DateTime]::UtcNow.AddSeconds(90)
  do {
    Start-Sleep -Milliseconds 150
    if ($wizard.HasExited) { throw "Setup exited before showing $Text" }
    $control = [SetupWizard]::Find($wizard.Id,$Text)
    if ($control -ne [IntPtr]::Zero) { return $control }
  } while ([DateTime]::UtcNow -lt $deadline)
  throw "Timed out waiting for $Text"
}
$profile = Join-Path $env:RUNNER_TEMP 'PaintPlus-upgrade-test'
$app = Start-Process -FilePath $exe -ArgumentList "--user-data-dir=`"$profile`"" -PassThru
$log = Join-Path $profile 'startup.log'
$deadline = [DateTime]::UtcNow.AddSeconds(60)
while (!(Test-Path $log) -or !(Select-String -Path $log -Pattern 'renderer-ready' -Quiet)) {
  if ($app.HasExited -or [DateTime]::UtcNow -gt $deadline) { throw 'Previous editor failed to start' }
  Start-Sleep -Milliseconds 250
}
Assert-BlockedSetup
if ($app.HasExited) { throw 'Setup terminated a running editor' }
$wizard = Start-Process -FilePath $SetupFile -PassThru
[SetupWizard]::Click((Find-SetupControl 'Next'))
[SetupWizard]::Click((Find-SetupControl 'Install'))
$retry = Find-SetupControl 'Retry'
$null = Find-SetupControl 'PaintPlus Setup cannot update this file yet.'
Assert-OldInstall
$app.Refresh()
if (!$app.CloseMainWindow() -or !$app.WaitForExit(30000)) { throw 'Cannot close the previous editor normally' }
# Keep another file locked to verify Retry checks the rest of the payload.
$handle = [IO.File]::Open($asar,'Open','Read','None')
try {
  [SetupWizard]::Click($retry)
  Start-Sleep -Seconds 1
  $retry = Find-SetupControl 'Retry'
  if ((Get-Item $license.FullName).LastWriteTimeUtc -ne $stamp) { throw 'Setup wrote before checking app.asar' }
} finally { $handle.Dispose() }
[SetupWizard]::Click($retry)
$launch = Find-SetupControl 'Launch PaintPlus'
[SetupWizard]::Click($launch)
[SetupWizard]::Click((Find-SetupControl 'Finish'))
if (!$wizard.WaitForExit(30000) -or $wizard.ExitCode -ne 0) { throw 'Graphical upgrade failed' }
if ((Get-FileHash $project).Hash -ne $projectHash) { throw 'Upgrade changed the user project' }
if ((Get-Item $exe).VersionInfo.ProductVersion -notlike "$version*") { throw 'Wrong version after Retry' }
if ((Get-FileHash $asar).Hash -eq $asarHash) { throw 'Upgrade did not replace app.asar' }
Write-Host "Verified locked setup, interactive Retry and project preservation from 1.0.12 to $version"
