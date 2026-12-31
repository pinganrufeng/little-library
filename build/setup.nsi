Unicode true
!include MUI2.nsh
!include FileFunc.nsh
Name "小书 Little Library"
OutFile "..\dist\Little-Library-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Little Library"
InstallDirRegKey HKCU "Software\Little Library" "Folder"
RequestExecutionLevel user ; only for this person, so no administrator password
SetCompressor /SOLID lzma
SetCompressorDictSize 32
VIProductVersion "${VER}.0"
VIAddVersionKey /LANG=1033 "ProductName" "Little Library"
VIAddVersionKey /LANG=1033 "CompanyName" "Pinganrufeng Studios"
VIAddVersionKey /LANG=1033 "FileDescription" "Little Library setup"
VIAddVersionKey /LANG=1033 "FileVersion" "${VER}"
VIAddVersionKey /LANG=1033 "LegalCopyright" "Pinganrufeng Studios"
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Little Library.exe"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "SimpChinese"
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\Little Library"
; an app that is open cannot be replaced
!macro CHECK un
Function ${un}StillOpen
  again:
  IfFileExists "$INSTDIR\Little Library.exe" 0 fine
  ClearErrors
  FileOpen $0 "$INSTDIR\Little Library.exe" a
  IfErrors 0 closed
  MessageBox MB_RETRYCANCEL "Please close Little Library, then press Retry." IDRETRY again
  Abort
  closed: FileClose $0
  fine:
FunctionEnd
!macroend
!insertmacro CHECK ""
!insertmacro CHECK "un."
!macro CLEAN ; only what this setup put there
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
!macroend
Section
  Call StillOpen
  !insertmacro CLEAN
  SetOutPath "$INSTDIR"
  File /r "..\dist\win-unpacked\*.*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\小书 Little Library.lnk" "$INSTDIR\Little Library.exe"
  CreateShortcut "$DESKTOP\小书 Little Library.lnk" "$INSTDIR\Little Library.exe"
  WriteRegStr HKCU "Software\Little Library" "Folder" "$INSTDIR"
  WriteRegStr HKCU "${UN}" "DisplayName" "小书 Little Library"
  WriteRegStr HKCU "${UN}" "DisplayVersion" "${VER}"
  WriteRegStr HKCU "${UN}" "Publisher" "Pinganrufeng Studios"
  WriteRegStr HKCU "${UN}" "DisplayIcon" "$INSTDIR\Little Library.exe"
  WriteRegStr HKCU "${UN}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${UN}" "EstimatedSize" $0
SectionEnd
Section Uninstall ; the journal, books and voice in AppData stay
  nsExec::Exec 'schtasks.exe /delete /tn "Little Library reminder" /f'
  Pop $0
  Call un.StillOpen
  !insertmacro CLEAN
  Delete "$INSTDIR\*.dll"
  Delete "$INSTDIR\*.pak"
  Delete "$INSTDIR\*.bin"
  Delete "$INSTDIR\icudtl.dat"
  Delete "$INSTDIR\vk_swiftshader_icd.json"
  Delete "$INSTDIR\LICENSE*"
  Delete "$INSTDIR\Little Library.exe"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\小书 Little Library.lnk"
  Delete "$DESKTOP\小书 Little Library.lnk"
  DeleteRegKey HKCU "${UN}"
  DeleteRegKey HKCU "Software\Little Library"
SectionEnd
