# Sustituye a la plantilla "portable" de electron-builder, que no permite una barra de progreso.
# La primera vez se descomprime en AppData; las siguientes abre directamente esa copia.
!include "common.nsh"
!include "LogicLib.nsh"

# Hueco de la barra en splash.bmp, en píxeles. Si cambia la imagen, cambia esto.
!define BAR_LEFT 33
!define BAR_TOP 274
!define BAR_WIDTH 262
!define BAR_BOTTOM 280
!define BAR_COLOR 0x57C8FF # Ámbar #FFC857 en el orden BGR de Windows

CRCCheck off
WindowIcon Off
AutoCloseWindow True
RequestExecutionLevel user

# Cada .exe generado usa su carpeta: dos compilaciones de la misma versión no se mezclan.
!define /date BUILD_ID "%Y%m%d%H%M%S"
!define APPS_DIR "$LOCALAPPDATA\${PRODUCT_NAME}"

Var splash
Var unpackDir

# Borra las carpetas de otras versiones y las descompresiones a medias. Renombrar primero
# falla si alguna está en uso, así que esas se quedan como están.
!macro removeUnused PATTERN
  FindFirst $R0 $R1 "${APPS_DIR}\${PATTERN}"
  ${DoWhile} $R1 != ""
    ${If} $R1 != "app-${BUILD_ID}"
      ClearErrors
      Rename "${APPS_DIR}\$R1" "${APPS_DIR}\$R1.old"
      ${IfNot} ${Errors}
        RMDir /r "${APPS_DIR}\$R1.old"
      ${EndIf}
    ${EndIf}
    FindNext $R0 $R1
  ${Loop}
  FindClose $R0
!macroend

Function .onInit
  !insertmacro check64BitAndSetRegView
FunctionEnd

Function .onGUIInit
  InitPluginsDir
  StrCpy $INSTDIR "${APPS_DIR}\app-${BUILD_ID}"
  ${If} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    Return
  ${EndIf}
  File /oname=$PLUGINSDIR\splash.bmp "${PROJECT_DIR}\splash.bmp"
  BgImage::SetBg $PLUGINSDIR\splash.bmp
  BgImage::Redraw
  FindWindow $splash "NSISBGImage"
FunctionEnd

# Rellena la barra según los KB que se llevan escritos ($R8).
Function drawProgress
  IntOp $R8 $R8 * ${BAR_WIDTH}
  IntOp $R8 $R8 / ${ESTIMATED_SIZE}
  ${If} $R8 > ${BAR_WIDTH}
    StrCpy $R8 ${BAR_WIDTH}
  ${EndIf}
  IntOp $R8 $R8 + ${BAR_LEFT}
  System::Call 'user32::GetDC(p $splash) p .r1'
  System::Call 'gdi32::CreateSolidBrush(i ${BAR_COLOR}) p .r2'
  System::Call '*(i ${BAR_LEFT}, i ${BAR_TOP}, i $R8, i ${BAR_BOTTOM}) p .r3'
  System::Call 'user32::FillRect(p r1, p r3, p r2)'
  System::Free $3
  System::Call 'gdi32::DeleteObject(p r2)'
  System::Call 'user32::ReleaseDC(p $splash, p r1)'
FunctionEnd

# Descomprime la app en $unpackDir con 7-Zip, que usa todos los núcleos (el complemento de NSIS,
# solo uno). Deja en $R9 su código de salida: 0 si se escribió todo.
Function unpack
  StrCpy $R9 1
  StrCpy $R6 '"$PLUGINSDIR\7za.exe" x -y "-o$unpackDir" "$PLUGINSDIR\app-64.7z"'
  System::Call '*(i 68, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0, i 0) p .r4'
  System::Call '*(p 0, p 0, i 0, i 0) p .r5'
  # 0x08000000: sin ventana de consola
  System::Call 'kernel32::CreateProcess(p 0, t R6, p 0, p 0, i 0, i 0x08000000, p 0, p 0, p r4, p r5) i .r0'
  ${If} $0 != 0
    System::Call '*$5(p .r6, p .r7)'
    System::Alloc 48
    Pop $8
    ${Do}
      System::Call 'kernel32::WaitForSingleObject(p r6, i 40) i .r0'
      System::Call 'kernel32::GetProcessIoCounters(p r6, p r8)'
      System::Call '*$8(l, l, l, l, l .R8)'
      System::Int64Op $R8 / 1024
      Pop $R8
      Call drawProgress
    ${LoopUntil} $0 == 0
    System::Call 'kernel32::GetExitCodeProcess(p r6, *i .R9)'
    System::Call 'kernel32::CloseHandle(p r7)'
    System::Call 'kernel32::CloseHandle(p r6)'
    System::Free $8
  ${EndIf}
  System::Free $5
  System::Free $4
FunctionEnd

Section
  HideWindow
  ${IfNot} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    # Se descomprime aparte y se renombra al final, para que una copia a medias no se use nunca.
    StrCpy $unpackDir "${APPS_DIR}\new-$HWNDPARENT"
    RMDir /r $unpackDir
    SetCompress off
    File /oname=$PLUGINSDIR\app-64.7z "${APP_64}"
    SetCompress auto
    File /oname=$PLUGINSDIR\7za.exe "${PROJECT_DIR}\dist\7za.exe"
    CreateDirectory $unpackDir
    Call unpack
    Delete "$PLUGINSDIR\app-64.7z"
    ${If} $R9 == 0
      # El antivirus puede tener ficheros abiertos un momento: se reintenta hasta 5 segundos.
      ${ForEach} $R0 1 50 + 1
        ClearErrors
        Rename $unpackDir $INSTDIR
        ${IfNot} ${Errors}
        ${OrIf} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
          ${ExitFor}
        ${EndIf}
        Sleep 100
      ${Next}
    ${EndIf}
    # Solo queda si faltan ficheros o si otra copia terminó antes.
    RMDir /r $unpackDir
    !insertmacro removeUnused "app-*"
    !insertmacro removeUnused "new-*"
    BgImage::Destroy
  ${EndIf}

  SetOutPath $INSTDIR
  ${StdUtils.GetAllParameters} $R0 0
  ClearErrors
  Exec '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" $R0'
  ${If} ${Errors}
    SetOutPath $PLUGINSDIR
    RMDir /r $INSTDIR
    MessageBox MB_OK|MB_ICONSTOP "No se pudo abrir ${PRODUCT_NAME}. Comprueba que tienes al menos 1 GB libre en el disco y vuelve a intentarlo."
    SetErrorLevel 1
  ${EndIf}
SectionEnd
