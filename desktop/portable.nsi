# Sustituye a la plantilla "portable" de electron-builder, que no permite una barra de progreso.
# Se descomprime en una carpeta temporal propia de cada ejecución, abre la app y limpia al salir.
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

Var splash

Function .onInit
  !insertmacro check64BitAndSetRegView
FunctionEnd

Function .onGUIInit
  InitPluginsDir
  File /oname=$PLUGINSDIR\splash.bmp "${PROJECT_DIR}\splash.bmp"
  BgImage::SetBg $PLUGINSDIR\splash.bmp
  BgImage::Redraw
  FindWindow $splash "NSISBGImage"
FunctionEnd

# Recibe los bytes descomprimidos y el total, y rellena la barra en proporción.
Function onProgress
  Pop $R8
  Pop $R9
  IntOp $R9 $R9 / ${BAR_WIDTH}
  ${If} $R9 > 0
    IntOp $R8 $R8 / $R9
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
  ${EndIf}
FunctionEnd

Section
  HideWindow
  StrCpy $INSTDIR "$PLUGINSDIR\app"
  SetCompress off
  File /oname=$PLUGINSDIR\app-64.7z "${APP_64}"
  SetCompress auto
  SetOutPath $INSTDIR
  GetFunctionAddress $R7 onProgress
  Nsis7z::ExtractWithCallback "$PLUGINSDIR\app-64.7z" $R7
  Delete "$PLUGINSDIR\app-64.7z"
  BgImage::Destroy

  ${StdUtils.GetAllParameters} $R0 0
  ClearErrors
  ExecWait '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" $R0' $0
  ${If} ${Errors}
    MessageBox MB_OK|MB_ICONSTOP "No se pudo abrir ${PRODUCT_NAME}. Comprueba que tienes al menos 500 MB libres en el disco y vuelve a intentarlo."
    StrCpy $0 1
  ${EndIf}
  SetErrorLevel $0

  SetOutPath $EXEDIR
  RMDir /r $INSTDIR
SectionEnd
