; PaintPlus per-user Windows installer. The uninstaller is generated on the
; Windows machine at install time, so cross compilation does not need Wine.
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"
!include "WinVer.nsh"

Name "PaintPlus"
InstallDir "$LOCALAPPDATA\Programs\PaintPlus"
InstallDirRegKey HKCU "Software\PaintPlus" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
AllowSkipFiles off
ShowInstDetails show
ShowUninstDetails show
BrandingText "PaintPlus — your canvas, your computer"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\PaintPlus.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Launch PaintPlus"
!define MUI_WELCOMEPAGE_TEXT "Setup will install PaintPlus on this computer.$\r$\n$\r$\nIf you are updating, save your work and close all PaintPlus windows before continuing.$\r$\n$\r$\nClick Next to continue."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_ICONSTOP "PaintPlus requires Windows 10 or Windows 11."
    Abort
  ${EndIf}
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "PaintPlus requires 64-bit Windows 10 or Windows 11."
    Abort
  ${EndIf}
FunctionEnd

; Probe the selected install location without creating, deleting or truncating
; anything. Windows rejects a write handle to a running executable. Also check
; the remaining payload in case a helper or another program still holds a file.
Function CheckUpgradeFile
  StrCmp $4 "retry" done
  IfFileExists "$0" 0 done
  StrCpy $3 0
  retryFile:
    ; GENERIC_WRITE, exclusive, OPEN_EXISTING
    System::Call 'kernel32::CreateFileW(w r0, i 0x40000000, i 0, p 0, i 3, i 0, p 0) p.r1 ?e'
    Pop $2
    ${If} $1 != -1
      System::Call 'kernel32::CloseHandle(p r1)'
      Goto done
    ${EndIf}
    ; Electron child processes can outlive the last window briefly.
    ${If} $3 < 10
      IntOp $3 $3 + 1
      Sleep 250
      Goto retryFile
    ${EndIf}
    DetailPrint "Cannot update $0 (Windows error $2)."
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "PaintPlus Setup cannot update this file yet.$\r$\n$0$\r$\n$\r$\nSave your work, close every PaintPlus window, then click Retry.$\r$\n$\r$\nIf PaintPlus is already closed, restart Windows and run Setup again, or choose a folder you can write to.$\r$\n$\r$\nCancel leaves the installed files unchanged. (Windows error $2)" /SD IDCANCEL IDRETRY retryUpgrade
    SetErrorLevel 32
    Quit
  retryUpgrade:
    ; Restart the entire check, including any earlier files.
    StrCpy $4 "retry"
  done:
FunctionEnd

Section "PaintPlus" SEC_MAIN
  SetShellVarContext current
  DetailPrint "Checking whether PaintPlus can be updated..."
  checkUpgrade:
    StrCpy $4 ""
    !ifdef NSIS_WIN32_MAKENSIS
      !include "${PROJECT_DIR}\release\upgrade-files.nsh"
    !else
      !include "${PROJECT_DIR}/release/upgrade-files.nsh"
    !endif
    StrCmp $4 "retry" checkUpgrade
  ClearErrors
  SetOutPath "$INSTDIR"
  !ifdef NSIS_WIN32_MAKENSIS
    File /r "${PROJECT_DIR}\release\win-unpacked\*"
  !else
    File /r "${PROJECT_DIR}/release/win-unpacked/*"
  !endif
  WriteUninstaller "$INSTDIR\Uninstall PaintPlus.exe"
  CreateDirectory "$SMPROGRAMS\PaintPlus"
  CreateShortcut "$SMPROGRAMS\PaintPlus\PaintPlus.lnk" "$INSTDIR\PaintPlus.exe" "" "$INSTDIR\resources\icon.ico"
  CreateShortcut "$SMPROGRAMS\PaintPlus\Uninstall PaintPlus.lnk" "$INSTDIR\Uninstall PaintPlus.exe"
  CreateShortcut "$DESKTOP\PaintPlus.lnk" "$INSTDIR\PaintPlus.exe" "" "$INSTDIR\resources\icon.ico"
  WriteRegStr HKCU "Software\PaintPlus" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PaintPlus" "DisplayName" "PaintPlus"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PaintPlus" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PaintPlus" "DisplayIcon" "$INSTDIR\resources\icon.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PaintPlus" "Publisher" "PaintPlus contributors"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PaintPlus" "UninstallString" '$\"$INSTDIR\Uninstall PaintPlus.exe$\"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PaintPlus" "QuietUninstallString" '$\"$INSTDIR\Uninstall PaintPlus.exe$\" /S'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PaintPlus" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PaintPlus" "NoRepair" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PaintPlus" "EstimatedSize" ${APP_64_UNPACKED_SIZE}
  WriteRegStr HKCU "Software\Classes\.paintplus" "" "PaintPlus.Project"
  WriteRegStr HKCU "Software\Classes\PaintPlus.Project" "" "PaintPlus editable project"
  WriteRegStr HKCU "Software\Classes\PaintPlus.Project\DefaultIcon" "" "$INSTDIR\resources\icon.ico"
  WriteRegStr HKCU "Software\Classes\PaintPlus.Project\shell\open\command" "" '$\"$INSTDIR\PaintPlus.exe$\" $\"%1$\"'
  WriteRegStr HKCU "Software\Classes\Applications\PaintPlus.exe\shell\open\command" "" '$\"$INSTDIR\PaintPlus.exe$\" $\"%1$\"'
  WriteRegStr HKCU "Software\Classes\Applications\PaintPlus.exe\SupportedTypes" ".png" ""
  WriteRegStr HKCU "Software\Classes\.png\OpenWithProgids" "PaintPlus.PNG" ""
  WriteRegStr HKCU "Software\Classes\PaintPlus.PNG\shell\open\command" "" '$\"$INSTDIR\PaintPlus.exe$\" $\"%1$\"'
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  ; Delete only shipped files. User-added projects and images are retained.
  Delete "$INSTDIR\*.dll"
  Delete "$INSTDIR\*.pak"
  Delete "$INSTDIR\*.bin"
  Delete "$INSTDIR\PaintPlus.exe"
  Delete "$INSTDIR\chrome_100_percent.pak"
  Delete "$INSTDIR\chrome_200_percent.pak"
  Delete "$INSTDIR\icudtl.dat"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\LICENSES.chromium.html"
  Delete "$INSTDIR\version"
  Delete "$INSTDIR\vk_swiftshader_icd.json"
  Delete "$INSTDIR\locales\*.pak"
  RMDir "$INSTDIR\locales"
  Delete "$INSTDIR\resources\app.asar"
  Delete "$INSTDIR\resources\icon.ico"
  Delete "$INSTDIR\resources\icon.png"
  Delete "$INSTDIR\resources\app-update.yml"
  Delete "$INSTDIR\resources\elevate.exe"
  RMDir "$INSTDIR\resources"
  Delete "$INSTDIR\Uninstall PaintPlus.exe"
  RMDir "$INSTDIR"
  Delete "$DESKTOP\PaintPlus.lnk"
  Delete "$SMPROGRAMS\PaintPlus\PaintPlus.lnk"
  Delete "$SMPROGRAMS\PaintPlus\Uninstall PaintPlus.lnk"
  RMDir "$SMPROGRAMS\PaintPlus"
  DeleteRegKey HKCU "Software\PaintPlus"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\PaintPlus"
  DeleteRegKey HKCU "Software\Classes\Applications\PaintPlus.exe"
  DeleteRegKey HKCU "Software\Classes\PaintPlus.PNG"
  DeleteRegValue HKCU "Software\Classes\.png\OpenWithProgids" "PaintPlus.PNG"
  ReadRegStr $0 HKCU "Software\Classes\.paintplus" ""
  ${If} $0 == "PaintPlus.Project"
    DeleteRegKey HKCU "Software\Classes\.paintplus"
  ${EndIf}
  DeleteRegKey HKCU "Software\Classes\PaintPlus.Project"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  ; %APPDATA% settings, indexed assets and saved image files are not deleted.
SectionEnd
