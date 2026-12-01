; Registers Minidit with Windows so that it shows up in the "Open with"
; list for text files and on the "Default apps" settings page.
;
; Tauri's file associations only change the default handler of each
; extension, which Windows ignores once the user has picked an app.

!define MINIDIT_APP_KEY "Software\Clients\Minidit"
!define MINIDIT_CAPABILITIES "${MINIDIT_APP_KEY}\Capabilities"

!macro MINIDIT_REGISTER_TYPE EXT PROGID DESCRIPTION
  WriteRegStr SHCTX "Software\Classes\${PROGID}" "" "${DESCRIPTION}"
  WriteRegStr SHCTX "Software\Classes\${PROGID}\DefaultIcon" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0"
  WriteRegStr SHCTX "Software\Classes\${PROGID}\shell\open\command" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
  WriteRegStr SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "${PROGID}" ""
  WriteRegStr SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe\SupportedTypes" ".${EXT}" ""
  WriteRegStr SHCTX "${MINIDIT_CAPABILITIES}\FileAssociations" ".${EXT}" "${PROGID}"
!macroend

!macro MINIDIT_UNREGISTER_TYPE EXT PROGID
  DeleteRegValue SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "${PROGID}"
  DeleteRegKey SHCTX "Software\Classes\${PROGID}"
!macroend

!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe" "FriendlyAppName" "${PRODUCTNAME}"
  WriteRegStr SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe\shell\open\command" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""

  WriteRegStr SHCTX "${MINIDIT_CAPABILITIES}" "ApplicationName" "${PRODUCTNAME}"
  WriteRegStr SHCTX "${MINIDIT_CAPABILITIES}" "ApplicationDescription" "A lightweight text editor for note-taking"
  WriteRegStr SHCTX "${MINIDIT_CAPABILITIES}" "ApplicationIcon" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0"

  !insertmacro MINIDIT_REGISTER_TYPE "txt" "Minidit.txt" "Text Document"
  !insertmacro MINIDIT_REGISTER_TYPE "md" "Minidit.md" "Markdown Document"

  WriteRegStr SHCTX "Software\RegisteredApplications" "${PRODUCTNAME}" "${MINIDIT_CAPABILITIES}"

  ; Tell Explorer that file associations changed.
  System::Call "shell32::SHChangeNotify(i 0x08000000, i 0x1000, p 0, p 0)"
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ; Updates reinstall the app right away, so keep the registration.
  ${If} $UpdateMode <> 1
    !insertmacro MINIDIT_UNREGISTER_TYPE "txt" "Minidit.txt"
    !insertmacro MINIDIT_UNREGISTER_TYPE "md" "Minidit.md"
    DeleteRegValue SHCTX "Software\RegisteredApplications" "${PRODUCTNAME}"
    DeleteRegKey SHCTX "${MINIDIT_APP_KEY}"
    DeleteRegKey SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe"
    System::Call "shell32::SHChangeNotify(i 0x08000000, i 0x1000, p 0, p 0)"
  ${EndIf}
!macroend
