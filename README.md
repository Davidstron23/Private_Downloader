# Private Downloader

[English](#english) · [Español](#español)

## English

Download YouTube videos, or just their audio, to your own computer, without ads, pop-ups or tracking. Paste one or more links, or drop a CSV or Excel file with a list of them, choose a format and follow the progress live.

It runs locally: your computer does the downloading and keeps the files. Nothing goes through a third-party server.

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

- [Node.js](https://nodejs.org/) 24 or later
- [pnpm](https://pnpm.io/) 12 (the exact version is pinned in `package.json`)
- [yt-dlp](https://github.com/yt-dlp/yt-dlp), the standalone executable, either on your `PATH` or pointed to by the `YTDLP_PATH` environment variable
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

This builds a portable `.exe` in `desktop/dist/release/`. It needs no installation and can be copied anywhere, but yt-dlp and ffmpeg must still be installed on the computer. It takes a few seconds to open, because it unpacks itself each time. Files are saved in the `Private Downloader` folder inside your Music folder, instead of `downloads/`.

## Español

Descarga vídeos de YouTube, o solo su audio, en tu propio ordenador, sin anuncios, ventanas emergentes ni rastreo. Pega uno o varios enlaces, o arrastra un CSV o un Excel con una lista, elige el formato y sigue el progreso en directo.

Funciona en local: tu ordenador hace la descarga y guarda los ficheros. Nada pasa por un servidor de terceros.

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

- [Node.js](https://nodejs.org/) 24 o superior
- [pnpm](https://pnpm.io/) 12 (la versión exacta está fijada en `package.json`)
- [yt-dlp](https://github.com/yt-dlp/yt-dlp), el ejecutable independiente, en el `PATH` o indicado en la variable de entorno `YTDLP_PATH`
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

Genera un `.exe` portable en `desktop/dist/release/`. No necesita instalación y puedes copiarlo a donde quieras, pero yt-dlp y ffmpeg tienen que seguir instalados en el ordenador. Tarda unos segundos en abrirse, porque se descomprime cada vez. Los ficheros se guardan en la carpeta `Private Downloader` dentro de tu carpeta de Música, en lugar de en `downloads/`.
