import { execFile } from 'child_process';
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';

// La versión que va dentro de la app, sin empaquetar: el .exe único de yt-dlp se descomprime entero
// cada vez que se ejecuta. fetch-tools.ts descarga yt-dlp_win.zip y comprueba esta huella.
export const BUNDLED_YTDLP = {
  version: '2026.12.12',
  sha256: '838224680e56894d2873fad6441c29a6f52641d96f7ecfd03dd3c799be53a9d7',
};

const LATEST_RELEASE = 'https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest';
const DAY = 24 * 60 * 60 * 1000;
const VERSION = /^\d{4}\.\d{2}\.\d{2}(\.\d+)?$/;
// Con este nombre, quien venga de una versión con el .exe único vuelve a mirar en el primer arranque.
const CHECK_FILE = 'ultima-comprobacion-zip.txt';
// El tar de Windows abre zip y 7z; el de Git Bash, que puede ir antes en el PATH, no.
export const TAR = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');

export async function download(url: string, sha256: string, file: string): Promise<void> {
  const res = await fetch(url, { signal: AbortSignal.timeout(5 * 60 * 1000) });
  if (!res.ok) throw new Error(`${url} respondió ${res.status}`);
  const data = Buffer.from(await res.arrayBuffer());
  if (createHash('sha256').update(data).digest('hex') !== sha256) {
    throw new Error(`La huella de ${url} no coincide`);
  }
  await fs.promises.writeFile(file, data);
}

// La copia descargada más nueva, o null si la incluida en la app es igual o mejor.
// Las versiones son fechas (2026.12.12), así que se comparan como texto.
// Solo se llama al arrancar: borra las copias viejas y las descargas a medias.
export function newestYtdlp(
  dir: string,
  bundled: string,
): { version: string; file: string } | null {
  if (!fs.existsSync(dir)) return null;
  const exe = (version: string) => path.join(dir, `yt-dlp-${version}`, 'yt-dlp.exe');
  const names = fs.readdirSync(dir);
  const version = names
    .map((name) => /^yt-dlp-(.+)$/.exec(name)?.[1] ?? '')
    .filter((v) => VERSION.test(v) && v > bundled && fs.existsSync(exe(v)))
    .sort()
    .pop();
  for (const name of names) {
    if (name === CHECK_FILE || name === `yt-dlp-${version}`) continue;
    try {
      fs.rmSync(path.join(dir, name), { recursive: true, force: true });
    } catch {
      // En uso: se borrará en otro arranque
    }
  }
  return version ? { version, file: exe(version) } : null;
}

// El antivirus puede tener abierto un momento lo recién descomprimido: se reintenta hasta 5 segundos.
async function renameWhenFree(from: string, to: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      return fs.renameSync(from, to);
    } catch (err) {
      if (attempt === 50) throw err;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
}

// Descarga la última versión si es más nueva que `current` y devuelve la ruta de su ejecutable.
// Mira como mucho una vez al día, aunque la descarga falle.
export async function updateYtdlp(
  dir: string,
  current: string,
  now = Date.now(),
): Promise<string | null> {
  const checkFile = path.join(dir, CHECK_FILE);
  const lastCheck = fs.existsSync(checkFile) ? Number(fs.readFileSync(checkFile, 'utf8')) : 0;
  if (Math.abs(now - lastCheck) < DAY) return null;

  const res = await fetch(LATEST_RELEASE, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`GitHub respondió ${res.status}`);
  const release = await res.json();
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(checkFile, String(now));

  const version: string = release.tag_name;
  if (!VERSION.test(version)) throw new Error(`Versión de yt-dlp inesperada: ${version}`);
  if (version <= current) return null;
  const asset = release.assets.find((a: { name: string }) => a.name === 'yt-dlp_win.zip');
  if (!asset?.digest?.startsWith('sha256:')) throw new Error('yt-dlp se publicó sin huella');

  // Se descomprime aparte y se renombra al final, para que una copia a medias no se use nunca.
  const zip = path.join(dir, 'nuevo.zip');
  const partial = path.join(dir, 'nuevo');
  const folder = path.join(dir, `yt-dlp-${version}`);
  try {
    await download(asset.browser_download_url, asset.digest.slice('sha256:'.length), zip);
    fs.mkdirSync(partial);
    // tar no extrae rutas que se salgan de la carpeta (con ".." o absolutas).
    await promisify(execFile)(TAR, ['-xf', zip, '-C', partial], { windowsHide: true });
    if (!fs.existsSync(path.join(partial, 'yt-dlp.exe'))) {
      throw new Error('El zip de yt-dlp no trae el ejecutable');
    }
    // Restos de una copia sin ejecutable (un antivirus, por ejemplo) impedirían renombrar.
    fs.rmSync(folder, { recursive: true, force: true });
    await renameWhenFree(partial, folder);
  } finally {
    fs.rmSync(zip, { force: true });
    fs.rmSync(partial, { recursive: true, force: true });
  }
  return path.join(folder, 'yt-dlp.exe');
}
