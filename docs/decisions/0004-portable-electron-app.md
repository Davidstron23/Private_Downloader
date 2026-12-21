# 4. Portable desktop app with Electron

- Status: accepted
- Date: 2026-12-21

## Context

Running the app requires Node.js, pnpm and a terminal, which rules out most users. We want a single Windows file that opens the app with a double click, needs no installation and can be carried to another computer.

## Decision

- **Electron runs the existing backend and frontend.** The backend starts inside Electron's main process, serves the built frontend and the window loads it. Electron keeps the whole project in TypeScript. Tauri would give a smaller file, but it would add Rust as a second language to maintain.
- **electron-builder packs it into a single `.exe` with our own NSIS script** (`desktop/portable.nsi`). There is no installer: the file unpacks into a temporary folder, opens the app and deletes the folder on exit. electron-builder's own `portable` target does the same, but it can only show a fixed image while unpacking and does not accept custom scripts. Ours shows a real progress bar. Each run uses its own folder: with the default settings of the `portable` target, opening a second copy deleted files that the first was using.
- **Port 3007, or any free one if it is busy.** The port is fixed when possible because the theme is stored per address.
- **The backend only listens on `127.0.0.1` and rejects requests from other origins,** in development too. Otherwise any website open in the browser could list or delete the user's files.
- **Downloads go to `Private Downloader` inside the user's Music folder.** It has to be a folder of its own because on startup the backend moves loose files into subfolders. `DOWNLOADS_DIR` overrides it.
- **Closing the window cancels the work in progress** and waits up to five seconds for yt-dlp and ffmpeg to stop and for partial files to be deleted.

## Consequences

Measured on 2026-12-21 on the development computer, Windows 11, version 1.0.0, without yt-dlp or ffmpeg inside:

| Measure                                          | Value                   |
| ------------------------------------------------ | ----------------------- |
| Size of the `.exe`                               | 104 MB                  |
| Size once unpacked                               | 314 MB                  |
| Double click to app ready (3 runs)               | 6.9 to 7.3 s            |
| Same, without the unpacking step (run from code) | 1.6 to 2.7 s            |
| Memory when idle, 4 processes                    | 372 MB (242 MB private) |

- Most of the startup time is unpacking, and it happens on every run. The loading image appears in under a second.
- We maintain about 80 lines of NSIS. The position of the bar is set in the script, so it has to change together with the image.
- The `.exe` is not signed, so Windows may warn about an unknown publisher.
- Settings such as the theme stay on each computer, in the user's `AppData` folder. They do not travel with the `.exe`.
- yt-dlp and ffmpeg still have to be installed. Bundling them is the next step and will increase the size.
