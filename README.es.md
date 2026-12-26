<div align="center">

<img src="docs/brand/icon-256.png" width="112" alt="">

# Private Downloader

Descarga vídeos de YouTube, o solo su audio, directamente en tu ordenador.<br>
Sin anuncios, sin rastreo y sin ninguna web de por medio.

[![CI](https://github.com/Davidstron23/Private_Downloader/actions/workflows/ci.yml/badge.svg)](https://github.com/Davidstron23/Private_Downloader/actions/workflows/ci.yml)
[![Última versión](https://img.shields.io/github/v/release/Davidstron23/Private_Downloader?label=versi%C3%B3n&color=135a55)](https://github.com/Davidstron23/Private_Downloader/releases/latest)
[![Licencia MIT](https://img.shields.io/github/license/Davidstron23/Private_Downloader?label=licencia&color=135a55)](LICENSE)

**[Descargar para Windows](https://github.com/Davidstron23/Private_Downloader/releases/latest)** · [Ejecutar desde el código](#ejecutar-desde-el-código) · [English](README.md)

<img src="docs/images/app.png" alt="Private Downloader en tema oscuro y claro: tres vídeos en la cola de descargas, la biblioteca de archivos guardados y un vídeo convirtiéndose a WebM">

</div>

## Cómo empezar

1. Baja el `.exe` de la [última versión](https://github.com/Davidstron23/Private_Downloader/releases/latest) (164 MB).
2. Ábrelo. No hay que instalar nada, porque yt-dlp y ffmpeg van dentro.
3. Pega tus enlaces, elige el formato y pulsa **Descargar**.

Los archivos se guardan en la carpeta `Private Downloader`, dentro de tu carpeta de Música.

> [!NOTE]
> El `.exe` no está firmado, así que Windows puede avisar de que no conoce al editor. Para abrirlo, pulsa **Más información** y después **Ejecutar de todas formas**.

## Qué hace

- Descarga varios enlaces seguidos, con el progreso en directo y un botón para cancelar. Admite enlaces normales de YouTube, `youtu.be`, Shorts y YouTube Music.
- Saca los enlaces de un archivo `.csv`, `.xlsx` o `.xls`.
- Guarda el audio en MP3, OGG Vorbis, Opus, M4A, FLAC o WAV, y el vídeo en MP4, WebM o MKV.
- Convierte los audios y vídeos que ya tienes, y extrae el audio de un vídeo.
- Limpia los nombres de los archivos: sin el ID de YouTube ni etiquetas como "(Official Video)".
- Reúne tus archivos en una biblioteca donde puedes buscar, filtrar, ordenar y borrar varios a la vez.

## Cuánto ocupa

Ocupa esto porque ya lleva dentro todo lo que necesita. Solo descargas el `.exe` y no tienes que instalar nada más en tu PC.

| Qué                                    | Cuánto       |
| -------------------------------------- | ------------ |
| El `.exe` que descargas                | 164 MB       |
| Espacio en disco, descomprimida        | 460 MB       |
| Memoria con la app abierta, sin usarla | unos 190 MB  |
| Memoria al descargar                   | hasta 340 MB |
| Memoria al convertir                   | hasta 590 MB |

Medido en la versión 1.2.2, en el ordenador de desarrollo y sumando todos los procesos de la app. Las descargas eran de audio y las conversiones, de vídeos 1080p de un minuto. Con vídeos más grandes puede usar más memoria.

## Cómo funciona

```mermaid
flowchart LR
  UI["Interfaz<br>React"] <-->|"HTTP y Socket.IO<br>solo en 127.0.0.1"| API["Backend<br>Node.js, Express"]
  API --> Y["yt-dlp<br>descarga"]
  API --> F["ffmpeg<br>convierte"]
  Y --> D[("Tus archivos")]
  F --> D
  subgraph PC["Tu ordenador"]
    UI
    API
    Y
    F
    D
  end
```

Todo está escrito en TypeScript. Electron abre el mismo backend y la misma interfaz que se usan en desarrollo, y los empaqueta con yt-dlp y ffmpeg en un solo `.exe` portable.

Algunos de los problemas que hubo que resolver:

- **Que ninguna otra web pueda entrar.** El backend puede borrar archivos, así que solo escucha en `127.0.0.1` y rechaza las peticiones que llegan desde otro sitio. [Decisión 4](docs/decisions/0004-portable-electron-app.md)
- **Abrir rápido sin instalador.** La app se descomprime una vez por versión, en unos segundos. Después abre en unos dos.
- **Convertir solo cuando hace falta.** Si el vídeo o el audio ya sirven para el formato nuevo, ffmpeg los copia. En el ordenador de desarrollo, pasar a MP4 un clip H.264 de 45 segundos bajó de 13 s a 0,1 s.
- **Mantenerse al día.** YouTube cambia a menudo, así que la app busca una versión nueva de yt-dlp como mucho una vez al día. [Decisión 5](docs/decisions/0005-bundled-tools.md)

El resto de las decisiones técnicas está en [`docs/decisions/`](docs/decisions/), en inglés.

## Ejecutar desde el código

Necesitas [Node.js](https://nodejs.org/) 24 o superior, [pnpm](https://pnpm.io/) 12, y [yt-dlp](https://github.com/yt-dlp/yt-dlp) y [ffmpeg](https://ffmpeg.org/) en el `PATH`.

```bash
git clone https://github.com/Davidstron23/Private_Downloader.git
cd Private_Downloader
pnpm start
```

Después abre <http://localhost:5173>. En este modo, los archivos se guardan en `downloads/`, dentro del proyecto.

| Comando          | Qué hace                                            |
| ---------------- | --------------------------------------------------- |
| `pnpm dev`       | Arranca la app (con las dependencias ya instaladas) |
| `pnpm test`      | Ejecuta los tests                                   |
| `pnpm lint`      | Revisa el código con ESLint                         |
| `pnpm typecheck` | Comprueba los tipos                                 |
| `pnpm check`     | Formato, lint, tipos y tests a la vez               |
| `pnpm format`    | Formatea el código con Prettier                     |
| `pnpm build`     | Genera el frontend para producción                  |
| `pnpm desktop`   | Compila y abre la app de escritorio                 |
| `pnpm dist`      | Genera el `.exe` portable (en Windows)              |

<details>
<summary>Más detalles</summary>

- La interfaz usa el puerto 5173 y el backend el 3007.
- Si yt-dlp no está en el `PATH`, indica su ruta en la variable de entorno `YTDLP_PATH`.
- La app de escritorio descomprime sus archivos en `%LOCALAPPDATA%\Private Downloader`. Si dejas de usarla, puedes borrar esa carpeta.
- Un enlace a una lista de reproducción descarga solo ese vídeo.
- Los cambios llegan a `main` con pull requests. Después de clonar, ejecuta `git config core.hooksPath .githooks` para bloquear los push directos.

</details>

## Úsalo con cabeza

Esta herramienta es para uso personal. Descarga solo lo que tengas derecho a descargar, y respeta las condiciones de uso de YouTube y los derechos de los autores.

El código tiene [licencia MIT](LICENSE). Los programas incluidos conservan la suya, y están en [THIRD-PARTY.txt](desktop/THIRD-PARTY.txt).
