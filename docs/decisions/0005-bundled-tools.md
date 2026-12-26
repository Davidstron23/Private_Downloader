# 5. Tools bundled in the portable app

- Status: accepted
- Date: 2026-12-21

## Context

The first portable app (ADR 0004) still needed yt-dlp and ffmpeg installed. yt-dlp now also needs a JavaScript engine for YouTube, and old versions of yt-dlp stop working within months. Adding the tools took the unpacked app from 314 MB to 548 MB, and unpacking it on every run took more than 10 seconds.

## Decision

- **The `.exe` includes yt-dlp and the "essentials" build of ffmpeg from gyan.dev.** `desktop/fetch-tools.ts` downloads fixed versions and checks their SHA-256. The app puts its tools folder first in the `PATH`, so the backend finds them without knowing about it.
- **yt-dlp ships unpacked** (`yt-dlp_win.zip`: `yt-dlp.exe` and its `_internal` folder). The single-file `yt-dlp.exe` unpacks itself into a temporary folder on every run, which made each call take about a second.
- **Node is the JavaScript engine for yt-dlp.** In the desktop app, Electron itself does that job (`ELECTRON_RUN_AS_NODE`), so there is no extra program to ship.
- **yt-dlp updates itself in the background.** At most once a day the app asks GitHub for the latest release, checks the SHA-256 that GitHub publishes for the zip and stores the new copy in the user's `AppData` folder. It unpacks to a separate folder that is renamed at the end, with the `tar` that comes with Windows. It is used from the next download on. If anything fails, the app keeps the version it had. If the user sets `YTDLP_PATH`, that one is used and nothing is updated.
- **The app unpacks once per version, not on every run.** This replaces the temporary folder of ADR 0004. The copy lives in `%LOCALAPPDATA%\Private Downloader`, and a new version deletes the old one. It unpacks to a separate folder that is renamed at the end, so an interrupted run never leaves a broken app.
- **7-Zip unpacks the app, on all cores.** The NSIS plugin uses only one. The archive uses a low compression level because it has small blocks that can be unpacked in parallel.

## Consequences

Measured on 2026-12-21 on the development computer, Windows 11, 16 threads:

| Measure                             | ADR 0004     | Now          |
| ----------------------------------- | ------------ | ------------ |
| Size of the `.exe`                  | 104 MB       | 197 MB       |
| Size once unpacked                  | 314 MB       | 548 MB       |
| First run of a version, until ready | 6.9 to 7.3 s | 2.8 to 6 s   |
| Later runs, until ready             | 6.9 to 7.3 s | 1.4 to 1.8 s |
| Memory when idle, 4 processes       | 372 MB       | 370 MB       |

- Each computer keeps about 565 MB after closing the app. Deleting the `.exe` does not remove them.
- The app contacts GitHub once a day, besides YouTube.
- ffmpeg is GPLv3 and 7-Zip is LGPL. Their licenses and the links to their source code travel with the app in `THIRD-PARTY.txt`.
- The bundled versions are changed by hand in `desktop/ytdlp.ts` and `desktop/fetch-tools.ts`. Dependabot does not watch them.
- The build takes 7-Zip from an internal module of electron-builder. If an update moves it, the build fails instead of producing a broken app.

### Unpacked yt-dlp (2026-12-26)

Same computer, median of 3 runs, old and new package measured back to back. Times come from the unpacked app launched directly: unpacking with 7-Zip is timed on its own, and the splash screen and NSIS are not included.

| Measure                       | Single-file yt-dlp | Unpacked yt-dlp |
| ----------------------------- | ------------------ | --------------- |
| `yt-dlp --version`            | 1.0 s              | 0.4 s           |
| First run, until tools ready  | 2.25 s             | 1.27 s          |
| Later runs, until tools ready | 1.62 s             | 0.89 s          |
| Unpacking with 7-Zip          | 1.31 s             | 1.30 s          |
| Size of the `.exe`            | 197 MB             | 195 MB          |
| Size once unpacked            | 547 MB             | 564 MB          |

A copy downloaded by the daily update now takes 40 MB instead of 23 MB.

### ffmpeg without ffprobe (2026-12-26)

`ffprobe.exe` was 106 MB and only read the duration, container and streams of a file before converting it. The app now takes them from the output of `ffmpeg -i`.

| Measure            | With ffprobe | Without it |
| ------------------ | ------------ | ---------- |
| Size of the `.exe` | 195 MB       | 164 MB     |
| Size once unpacked | 564 MB       | 459 MB     |

- Both ways gave the same data for 77 test files.
- That output is text for people, not a stable format. Compare it again when changing the ffmpeg version.
- yt-dlp works without ffprobe in all the formats of the app, but it updates itself: a future version could need it.
- The "shared" builds of ffmpeg were tried first. They took between 19 MB less and 24 MB more on disk, and the `.exe` did not get smaller.
