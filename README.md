# Private Downloader

[English](#english) · [Español](#español)

## English

Download YouTube videos, or just their audio, to your own computer, without ads, pop-ups or tracking. Paste one or more links, or drop a CSV or Excel file with a list of them, choose a format and follow the progress live.

It runs locally: your computer does the downloading and keeps the files. Nothing goes through a third-party server.

### Download

On Windows, download the `.exe` from the [latest release](https://github.com/Davidstron23/Private_Downloader/releases/latest) and open it. There is nothing to install. More in [Desktop app](#desktop-app-windows).

### Features

- Paste links one per line, or separated by commas or spaces.
- Load a `.csv`, `.xlsx` or `.xls` file and the YouTube links in it are extracted automatically.
- Audio formats: MP3, OGG Vorbis, Opus, M4A (AAC), FLAC and WAV.
- Convert audio files from your computer to any of the audio formats; conversions are saved in `downloads/Converted/Audio/`.
- Convert video files from your computer to MP4, WebM or MKV; conversions are saved in `downloads/Converted/Video/`.
- Extract the audio of a video into any audio format; the result is saved in `downloads/Converted/Audio/`.
- Live progress while converting: first the upload of the file, then the conversion itself.
- Full videos, with picture and sound, as MP4, WebM or MKV.
- Clean file names: no YouTube ID and no tags like "(Official Video)".
- Live progress for each download, and a cancel button for the queue.
- A library with the downloaded files, where you can search by name, filter by type and format, sort by date, name or size, browse it page by page, download them again from the browser or delete them one by one or in bulk.
- Supported links: `youtube.com/watch`, `youtu.be`, Shorts and YouTube Music.

### Requirements

The [desktop app](#desktop-app-windows) needs nothing installed. To run the project from its code you need:

- [Node.js](https://nodejs.org/) 24 or later
- [pnpm](https://pnpm.io/) 12 (the exact version is pinned in `package.json`)
- [yt-dlp](https://github.com/yt-dlp/yt-dlp), the standalone executable, in a recent version, either on your `PATH` or pointed to by the `YTDLP_PATH` environment variable
- [ffmpeg](https://ffmpeg.org/) on your `PATH`

The app checks yt-dlp and ffmpeg when it starts and shows a warning if either is missing.

### Getting started

```bash
git clone https://github.com/Davidstron23/Private_Downloader.git
cd Private_Downloader
pnpm start
```

`pnpm start` installs the dependencies and starts both parts. Then open <http://localhost:5173>.

Audio files are saved in `downloads/Audio/` and videos in `downloads/Video/`, at the root of the project. Files from older versions are moved there automatically when the app starts.

| Part     | Port | What it does                                     |
| -------- | ---- | ------------------------------------------------ |
| Frontend | 5173 | The web interface                                |
| Backend  | 3007 | Runs yt-dlp and ffmpeg and reports progress live |

### Scripts

| Command          | What it does                                  |
| ---------------- | --------------------------------------------- |
| `pnpm start`     | Install dependencies and start the app        |
| `pnpm dev`       | Start the app (dependencies already in place) |
| `pnpm test`      | Run the tests                                 |
| `pnpm lint`      | Check the code with ESLint                    |
| `pnpm typecheck` | Check the types                               |
| `pnpm desktop`   | Build and open the desktop app                |
| `pnpm dist`      | Build the portable Windows app                |
| `pnpm format`    | Format the code with Prettier                 |
| `pnpm build`     | Build the frontend for production             |

### Contributing

Work happens in branches and reaches `main` through pull requests. Once after cloning, turn on the hook that blocks direct pushes to `main`:

```bash
git config core.hooksPath .githooks
```

Every pull request runs formatting, lint, type and test checks, the build and a secret scan. Technical decisions are recorded in [`docs/decisions/`](docs/decisions/).

### Out of scope

- A public website or hosted service. The tool is meant to run on your own computer.
- Downloading whole playlists: a link with a playlist downloads only that video.

### Disclaimer

For personal use. Only download content you have the right to download, and respect YouTube's terms of service and the copyright of the authors.

---

### Desktop app (Windows)

```bash
pnpm dist
```

Most people only need the [latest release](https://github.com/Davidstron23/Private_Downloader/releases/latest). The command above builds the same portable `.exe` in `desktop/dist/release/`. Copy it anywhere and open it: there is nothing to install, because yt-dlp and ffmpeg are inside. It has to be built on Windows.

- Files are saved in the `Private Downloader` folder inside your Music folder, instead of `downloads/`.
- The first time you open each version it takes a few seconds, because it unpacks about 550 MB in `%LOCALAPPDATA%\Private Downloader`. After that it opens in about two seconds. If you stop using the app, you can delete that folder.
- yt-dlp keeps itself up to date: the app checks for a new version on GitHub at most once a day.
- Windows may warn about an unknown publisher, because the file is not signed.

### License

The code is under the [MIT license](LICENSE). The bundled programs keep their own licenses, listed in [THIRD-PARTY.txt](desktop/THIRD-PARTY.txt).

## Español

Descarga vídeos de YouTube, o solo su audio, en tu propio ordenador, sin anuncios, ventanas emergentes ni rastreo. Pega uno o varios enlaces, o arrastra un CSV o un Excel con una lista, elige el formato y sigue el progreso en directo.

Funciona en local: tu ordenador hace la descarga y guarda los ficheros. Nada pasa por un servidor de terceros.

### Descargar la app

En Windows, baja el `.exe` de la [última versión](https://github.com/Davidstron23/Private_Downloader/releases/latest) y ábrelo. No hay que instalar nada. Más detalles en [App de escritorio](#app-de-escritorio-windows).

### Qué hace

- Pegar enlaces uno por línea, o separados por comas o espacios.
- Cargar un `.csv`, `.xlsx` o `.xls` y sacar de él los enlaces de YouTube automáticamente.
- Formatos de audio: MP3, OGG Vorbis, Opus, M4A (AAC), FLAC y WAV.
- Convertir audios de tu ordenador a cualquiera de los formatos de audio; las conversiones se guardan en `downloads/Converted/Audio/`.
- Extraer el audio de un vídeo a cualquiera de los formatos de audio; el resultado se guarda en `downloads/Converted/Audio/`.
- Convertir vídeos de tu ordenador a MP4, WebM o MKV; las conversiones se guardan en `downloads/Converted/Video/`.
- Progreso en directo al convertir: primero la subida del fichero y después la conversión.
- Vídeos completos, con imagen y sonido, en MP4, WebM o MKV.
- Nombres de fichero limpios: sin el ID de YouTube ni etiquetas como "(Official Video)".
- Progreso en directo de cada descarga y botón para cancelar la cola.
- Una biblioteca con los ficheros descargados, donde puedes buscar por nombre, filtrar por tipo y formato, ordenar por fecha, nombre o tamaño, recorrerla por páginas, volver a bajarlos desde el navegador o borrarlos de uno en uno o en bloque.
- Enlaces admitidos: `youtube.com/watch`, `youtu.be`, Shorts y YouTube Music.

### Requisitos

La [app de escritorio](#app-de-escritorio-windows) no necesita nada instalado. Para ejecutar el proyecto desde el código hace falta:

- [Node.js](https://nodejs.org/) 24 o superior
- [pnpm](https://pnpm.io/) 12 (la versión exacta está fijada en `package.json`)
- [yt-dlp](https://github.com/yt-dlp/yt-dlp), el ejecutable independiente, en una versión reciente, en el `PATH` o indicado en la variable de entorno `YTDLP_PATH`
- [ffmpeg](https://ffmpeg.org/) en el `PATH`

La app comprueba yt-dlp y ffmpeg al arrancar y avisa si falta alguno.

### Cómo arrancarlo

```bash
git clone https://github.com/Davidstron23/Private_Downloader.git
cd Private_Downloader
pnpm start
```

`pnpm start` instala las dependencias y arranca las dos partes. Después abre <http://localhost:5173>.

El audio se guarda en `downloads/Audio/` y los vídeos en `downloads/Video/`, en la raíz del proyecto. Los ficheros de versiones anteriores se mueven ahí automáticamente al arrancar la app.

| Parte    | Puerto | Qué hace                                                  |
| -------- | ------ | --------------------------------------------------------- |
| Frontend | 5173   | La interfaz web                                           |
| Backend  | 3007   | Ejecuta yt-dlp y ffmpeg e informa del progreso en directo |

### Scripts

| Comando          | Qué hace                                            |
| ---------------- | --------------------------------------------------- |
| `pnpm start`     | Instala las dependencias y arranca la app           |
| `pnpm dev`       | Arranca la app (con las dependencias ya instaladas) |
| `pnpm test`      | Ejecuta los tests                                   |
| `pnpm lint`      | Revisa el código con ESLint                         |
| `pnpm typecheck` | Comprueba los tipos                                 |
| `pnpm desktop`   | Compila y abre la app de escritorio                 |
| `pnpm dist`      | Genera la app portable para Windows                 |
| `pnpm format`    | Formatea el código con Prettier                     |
| `pnpm build`     | Genera el frontend para producción                  |

### Cómo contribuir

Se trabaja en ramas y los cambios llegan a `main` con pull requests. Una vez, después de clonar, activa el hook que bloquea los push directos a `main`:

```bash
git config core.hooksPath .githooks
```

Cada pull request comprueba el formato, el lint, los tipos, los tests y el build, y busca secretos filtrados. Las decisiones técnicas se apuntan en [`docs/decisions/`](docs/decisions/).

### Fuera de alcance

- Una web pública o un servicio alojado. La herramienta está pensada para ejecutarse en tu propio ordenador.
- Descargar listas de reproducción completas: un enlace con lista descarga solo ese vídeo.

### Aviso

Para uso personal. Descarga solo contenido que tengas derecho a descargar y respeta las condiciones de uso de YouTube y los derechos de autor.

### App de escritorio (Windows)

```bash
pnpm dist
```

Casi siempre basta con la [última versión](https://github.com/Davidstron23/Private_Downloader/releases/latest) publicada. Ese comando genera el mismo `.exe` portable en `desktop/dist/release/`. Cópialo a donde quieras y ábrelo: no hay nada que instalar, porque yt-dlp y ffmpeg van dentro. Hay que generarlo en Windows.

- Los ficheros se guardan en la carpeta `Private Downloader` dentro de tu carpeta de Música, en lugar de en `downloads/`.
- La primera vez que abres cada versión tarda unos segundos, porque descomprime unos 550 MB en `%LOCALAPPDATA%\Private Downloader`. Después se abre en unos dos segundos. Si dejas de usar la app, puedes borrar esa carpeta.
- yt-dlp se mantiene al día solo: la app busca una versión nueva en GitHub como mucho una vez al día.
- Windows puede avisar de que el editor es desconocido, porque el fichero no está firmado.

### Licencia

El código tiene [licencia MIT](LICENSE). Los programas incluidos conservan la suya, y están en [THIRD-PARTY.txt](desktop/THIRD-PARTY.txt).
