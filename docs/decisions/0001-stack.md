# 1. Stack

- Status: accepted
- Date: 2026-11-15

## Context

Private Downloader downloads the audio of YouTube videos on the user's own computer. The hard part, getting the media from YouTube and converting it, is already solved by two well-maintained command-line tools: yt-dlp and ffmpeg. The project needs a friendly interface around them, live progress for long downloads, and a way to load link lists from CSV or Excel files.

The project already existed when this record was written. This ADR documents the stack it uses, so later decisions have a baseline.

## Decision

- **yt-dlp and ffmpeg do the media work.** The backend runs them as child processes and reads yt-dlp's output to report progress. We don't reimplement any of it.
- **Backend: Node.js with TypeScript, Express and Socket.IO.** Express serves a small HTTP API (health check, formats, file library, CSV/Excel upload). Socket.IO pushes download progress to the browser as it happens, which plain HTTP requests can't do without polling. TypeScript runs directly with `tsx`, with no build step.
- **Frontend: React with TypeScript, Vite and Tailwind CSS.** It's a single page with a few components. Vite gives fast reloads in development and a static build.
- **One repository, two packages, managed as a pnpm workspace,** with a single lockfile and the Node and pnpm versions pinned.
- **Quality tooling:** Prettier, ESLint, `tsc` for type checks and Vitest for tests. All of it runs in CI on every pull request, together with a gitleaks secret scan.
- **Local only.** The app runs on the user's machine and saves files in its `downloads/` folder. There is no hosted service.

## Consequences

- Users need yt-dlp (the standalone executable, or the Python module with Python) and ffmpeg installed and on the `PATH`, which is the main hurdle for non-technical users. The backend looks for yt-dlp in several ways (the executable, `python -m yt_dlp`, `py -m yt_dlp`) and uses the first that works. The planned desktop app should bundle both tools to remove the hurdle.
- yt-dlp has to stay up to date, because YouTube changes often and old versions stop working.
- Keeping backend and frontend in TypeScript means one language and one toolchain across the project.
- Running only on the user's computer avoids hosting costs, server IP blocks and the legal exposure of downloading on behalf of others.
