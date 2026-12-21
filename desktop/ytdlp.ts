import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

// La versión que va dentro del .exe. fetch-tools.ts la descarga y comprueba esta huella.
export const BUNDLED_YTDLP = {
  version: '2026.12.12',
  sha256: '4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6',
};

const LATEST_RELEASE = 'https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest';
const DAY = 24 * 60 * 60 * 1000;
const VERSION = /^\d{4}\.\d{2}\.\d{2}(\.\d+)?$/;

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
  const versions = fs
    .readdirSync(dir)
    .map((name) => /^yt-dlp-(.+)\.exe$/.exec(name)?.[1] ?? '')
    .filter((version) => VERSION.test(version) && version > bundled)
    .sort();
  const version = versions.pop();
  const newest = version ? `yt-dlp-${version}.exe` : null;
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.exe') || name === newest) continue;
    try {
      fs.rmSync(path.join(dir, name), { force: true });
    } catch {
      // En uso: se borrará en otro arranque
    }
  }
  return version ? { version, file: path.join(dir, `yt-dlp-${version}.exe`) } : null;
}

// Descarga la última versión si es más nueva que `current` y devuelve su ruta.
// Mira como mucho una vez al día, aunque la descarga falle.
export async function updateYtdlp(
  dir: string,
  current: string,
  now = Date.now(),
): Promise<string | null> {
  const checkFile = path.join(dir, 'ultima-comprobacion.txt');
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
  const asset = release.assets.find((a: { name: string }) => a.name === 'yt-dlp.exe');
  if (!asset?.digest?.startsWith('sha256:')) throw new Error('yt-dlp se publicó sin huella');

  const partial = path.join(dir, 'nuevo.exe');
  const file = path.join(dir, `yt-dlp-${version}.exe`);
  await download(asset.browser_download_url, asset.digest.slice('sha256:'.length), partial);
  fs.renameSync(partial, file);
  return file;
}
