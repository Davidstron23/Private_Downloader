# 3. yt-dlp as a standalone executable

- Status: accepted
- Date: 2026-12-16

## Context

ADR 0001 describes how the backend finds yt-dlp: it tries the `yt-dlp` executable and then falls back to the Python module (`python -m yt_dlp`, `python3`, `py`). That fallback ties the app to a Python install and makes the command depend on several candidates. The desktop app (Electron, #12 and #13) will ship its own yt-dlp binary, so there is no reason to keep Python in the picture.

## Decision

Run the yt-dlp executable directly. The command is `YTDLP_PATH` if set, otherwise `yt-dlp` from the `PATH`. This supersedes the yt-dlp lookup described in ADR 0001. The backend still probes `--version` and only caches a success, so fixing the path or installing yt-dlp works without a restart.

## Consequences

- Installs that only have the Python module (`pip install yt-dlp` without the executable on the `PATH`) are no longer found; those users must install the standalone executable or set `YTDLP_PATH`.
- The Electron app will set `YTDLP_PATH` to the bundled binary.
- The ffmpeg lookup is unchanged and out of scope here (#13).
