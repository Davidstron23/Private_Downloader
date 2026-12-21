# Marca de Private Downloader

Archivos maestros del logo para la web y para la futura app de escritorio (Electron).

- `icon.svg`: icono completo (torre isométrica sobre baldosa). Úsalo a partir de 48 px.
- `icon-small.svg`: versión simplificada, pensada para 32 px o menos (favicon, bandeja del sistema).
- `brand-tower.svg`: la torre sin baldosa, para la cabecera de la web (las barras ámbar llevan la clase `pd-bar` y se animan).
- `icon.ico`: contiene 16, 24, 32, 48, 64, 128 y 256 px. Es el que va en Electron para Windows (`icon` de `BrowserWindow` y de electron-builder).
- `icon-{16,24,32,48,64,128,256,512,1024}.png`: exportaciones por tamaño. Hasta 32 px salen de la versión simplificada; el resto, de la completa. 512 y 1024 sirven para macOS/Linux y las tiendas.
- `splash.html`: original de la imagen de carga del `.exe`. Se exporta a 560 × 320 px como BMP de 24 bits en `desktop/splash.bmp`. El hueco de la barra tiene que coincidir con las medidas de `desktop/portable.nsi`.

El favicon de la web (`favicon.svg`, `favicon.ico` en `frontend/public/`; copia del SVG aquí) es la torre simplificada sin baldosa y con fondo transparente; el icono de la app (`icon.ico`/`icon.svg`) conserva la baldosa.

## Paleta

- Baldosa: degradado verde azulado `#11524E` a `#062523`
- Cuerpo de la torre: `#3A968E`, `#2E7F78`, `#2A746E`
- Crema: `#F7F0E2`
- Ámbar: `#FFC857` y `#F2A12A`
