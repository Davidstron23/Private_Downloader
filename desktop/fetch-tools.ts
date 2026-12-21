// Descarga las herramientas que van dentro del .exe, en versiones fijas y con su huella comprobada.
import { execFileSync } from 'child_process';
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

const YTDLP = {
  url: 'https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp.exe',
  sha256: '4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6',
};
const FFMPEG = {
  url: 'https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.7z',
  sha256: '835b9a733445ba7a56a37a26cf7bde84e2f3ce7da2a8ec984276bb2abb1b922c',
};
const TOOLS_DIR = path.resolve('tools');
const DONE_FILE = path.resolve('dist', 'tools.txt');
const VERSIONS = `${YTDLP.sha256} ${FFMPEG.sha256}`;

async function download({ url, sha256 }: { url: string; sha256: string }, file: string) {
  console.log(`Descargando ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} respondió ${res.status}`);
  const data = Buffer.from(await res.arrayBuffer());
  const actual = createHash('sha256').update(data).digest('hex');
  if (actual !== sha256) throw new Error(`La huella de ${url} no coincide: ${actual}`);
  fs.writeFileSync(file, data);
}

async function main() {
  if (
    fs.existsSync(TOOLS_DIR) &&
    fs.existsSync(DONE_FILE) &&
    fs.readFileSync(DONE_FILE, 'utf8') === VERSIONS
  ) {
    return;
  }
  fs.rmSync(TOOLS_DIR, { recursive: true, force: true });
  fs.mkdirSync(TOOLS_DIR);
  fs.mkdirSync(path.dirname(DONE_FILE), { recursive: true });

  const archive = path.resolve('dist', 'ffmpeg.7z');
  await Promise.all([
    download(YTDLP, path.join(TOOLS_DIR, 'yt-dlp.exe')),
    download(FFMPEG, archive),
  ]);
  // El tar de Windows abre 7z; el de Git Bash, que puede ir antes en el PATH, no.
  execFileSync(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), [
    '-xf',
    archive,
    '-C',
    TOOLS_DIR,
    '--strip-components=1',
    '*/bin/ffmpeg.exe',
    '*/bin/ffprobe.exe',
    '*/LICENSE',
    '*/README.txt',
  ]);
  for (const name of ['ffmpeg.exe', 'ffprobe.exe']) {
    fs.renameSync(path.join(TOOLS_DIR, 'bin', name), path.join(TOOLS_DIR, name));
  }
  fs.rmdirSync(path.join(TOOLS_DIR, 'bin'));
  fs.renameSync(path.join(TOOLS_DIR, 'LICENSE'), path.join(TOOLS_DIR, 'ffmpeg-LICENSE.txt'));
  fs.renameSync(path.join(TOOLS_DIR, 'README.txt'), path.join(TOOLS_DIR, 'ffmpeg-README.txt'));
  fs.rmSync(archive);
  fs.writeFileSync(DONE_FILE, VERSIONS);
}

main().catch((err: Error) => {
  console.error(err.message);
  process.exit(1);
});
