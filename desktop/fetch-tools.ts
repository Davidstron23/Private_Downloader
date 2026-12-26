// Descarga las herramientas que van dentro del .exe, en versiones fijas y con su huella comprobada.
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { BUNDLED_YTDLP, download, TAR } from './ytdlp.ts';

const YTDLP_URL = `https://github.com/yt-dlp/yt-dlp/releases/download/${BUNDLED_YTDLP.version}/yt-dlp_win.zip`;
const FFMPEG = {
  url: 'https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.7z',
  sha256: '835b9a733445ba7a56a37a26cf7bde84e2f3ce7da2a8ec984276bb2abb1b922c',
};
const TOOLS_DIR = path.resolve('tools');
const DONE_FILE = path.resolve('dist', 'tools.txt');
// Con la lista de .exe, una carpeta que aún tenga alguno de más se descarga de nuevo.
const VERSIONS = `${BUNDLED_YTDLP.sha256} ${FFMPEG.sha256} ffmpeg.exe`;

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
  const zip = path.resolve('dist', 'yt-dlp.zip');
  console.log('Descargando yt-dlp y ffmpeg...');
  await Promise.all([
    download(YTDLP_URL, BUNDLED_YTDLP.sha256, zip),
    download(FFMPEG.url, FFMPEG.sha256, archive),
  ]);
  // yt-dlp.exe y su carpeta _internal, junto a ffmpeg.
  execFileSync(TAR, ['-xf', zip, '-C', TOOLS_DIR]);
  fs.rmSync(zip);
  execFileSync(TAR, [
    '-xf',
    archive,
    '-C',
    TOOLS_DIR,
    '--strip-components=1',
    '*/bin/ffmpeg.exe',
    '*/LICENSE',
    '*/README.txt',
  ]);
  fs.renameSync(path.join(TOOLS_DIR, 'bin', 'ffmpeg.exe'), path.join(TOOLS_DIR, 'ffmpeg.exe'));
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
