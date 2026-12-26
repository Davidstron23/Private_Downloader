<div align="center">

<img src="docs/brand/icon-256.png" width="112" alt="">

# Private Downloader

Download YouTube videos, or only their audio, straight to your computer.<br>
No ads, no tracking, and no website in the middle.

[![CI](https://github.com/Davidstron23/Private_Downloader/actions/workflows/ci.yml/badge.svg)](https://github.com/Davidstron23/Private_Downloader/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/Davidstron23/Private_Downloader?color=135a55)](https://github.com/Davidstron23/Private_Downloader/releases/latest)
[![MIT license](https://img.shields.io/github/license/Davidstron23/Private_Downloader?color=135a55)](LICENSE)

**[Download for Windows](https://github.com/Davidstron23/Private_Downloader/releases/latest)** · [Run from source](#run-from-source) · [Español](README.es.md)

<img src="docs/images/app.png" alt="Private Downloader in its dark and light themes: three videos in the download queue, the library of saved files and a video being converted to WebM">

</div>

## Get started

1. Download the `.exe` from the [latest release](https://github.com/Davidstron23/Private_Downloader/releases/latest) (195 MB).
2. Open it. There is nothing to install, because yt-dlp and ffmpeg are inside.
3. Paste your links, choose a format and press **Descargar**.

Your files are saved in the `Private Downloader` folder, inside your Music folder. The interface is in Spanish.

> [!NOTE]
> The `.exe` is not signed, so Windows may warn about an unknown publisher. To open it, choose **More info** and then **Run anyway**.

## What it does

- Downloads several links in a row, with live progress and a cancel button. It accepts normal YouTube links, `youtu.be`, Shorts and YouTube Music.
- Reads the links from a `.csv`, `.xlsx` or `.xls` file.
- Saves audio as MP3, OGG Vorbis, Opus, M4A, FLAC or WAV, and video as MP4, WebM or MKV.
- Converts the audio and video files you already have, and extracts the audio from a video.
- Cleans file names: no YouTube ID and no tags like "(Official Video)".
- Keeps a library of your files that you can search, filter, sort and clean up in bulk.

## Size and memory

It takes up this much because everything it needs is already inside. You only download the `.exe`, and you don't have to install anything else on your PC.

| What                           | How much     |
| ------------------------------ | ------------ |
| The `.exe` you download        | 195 MB       |
| Disk space once unpacked       | 565 MB       |
| Memory with the app open, idle | about 190 MB |
| Memory while downloading       | up to 340 MB |
| Memory while converting        | up to 590 MB |

Measured in version 1.2.1 on the development computer, adding up all the app's processes. The downloads were audio and the conversions were one-minute 1080p videos. Larger videos can use more memory.

## How it works

```mermaid
flowchart LR
  UI["Interface<br>React"] <-->|"HTTP and Socket.IO<br>127.0.0.1 only"| API["Backend<br>Node.js, Express"]
  API --> Y["yt-dlp<br>downloads"]
  API --> F["ffmpeg<br>converts"]
  Y --> D[("Your files")]
  F --> D
  subgraph PC["Your computer"]
    UI
    API
    Y
    F
    D
  end
```

Everything is TypeScript. Electron opens the same backend and interface that run in development, and packs them with yt-dlp and ffmpeg into one portable `.exe`.

Some of the problems behind it:

- **Keeping other websites out.** The backend can delete files, so it only listens on `127.0.0.1` and rejects requests that come from another site. [Decision 4](docs/decisions/0004-portable-electron-app.md)
- **Opening fast without an installer.** The app unpacks once per version, in a few seconds. After that it opens in about two.
- **Converting only when needed.** If a stream already fits the new format, ffmpeg copies it. On the development computer, turning a 45-second H.264 clip into MP4 went from 13 s to 0.1 s.
- **Staying up to date.** YouTube changes often, so the app looks for a new yt-dlp at most once a day. [Decision 5](docs/decisions/0005-bundled-tools.md)

The rest of the technical decisions are in [`docs/decisions/`](docs/decisions/).

## Run from source

You need [Node.js](https://nodejs.org/) 24 or later, [pnpm](https://pnpm.io/) 12, and [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [ffmpeg](https://ffmpeg.org/) on your `PATH`.

```bash
git clone https://github.com/Davidstron23/Private_Downloader.git
cd Private_Downloader
pnpm start
```

Then open <http://localhost:5173>. In this mode, files are saved in `downloads/`, inside the project.

| Command          | What it does                                  |
| ---------------- | --------------------------------------------- |
| `pnpm dev`       | Start the app (dependencies already in place) |
| `pnpm test`      | Run the tests                                 |
| `pnpm lint`      | Check the code with ESLint                    |
| `pnpm typecheck` | Check the types                               |
| `pnpm check`     | Run format, lint, types and tests at once     |
| `pnpm format`    | Format the code with Prettier                 |
| `pnpm build`     | Build the frontend for production             |
| `pnpm desktop`   | Build and open the desktop app                |
| `pnpm dist`      | Build the portable `.exe` (on Windows)        |

<details>
<summary>More details</summary>

- The interface runs on port 5173 and the backend on 3007.
- If yt-dlp is not on your `PATH`, set its location in the `YTDLP_PATH` environment variable.
- The desktop app unpacks its files in `%LOCALAPPDATA%\Private Downloader`. If you stop using it, you can delete that folder.
- A link to a playlist downloads only that video.
- Changes reach `main` through pull requests. After cloning, run `git config core.hooksPath .githooks` to block direct pushes.

</details>

## Use it responsibly

This tool is for personal use. Download only what you have the right to download, and respect YouTube's terms of service and the authors' copyright.

The code is under the [MIT license](LICENSE). The bundled programs keep their own, listed in [THIRD-PARTY.txt](desktop/THIRD-PARTY.txt).
