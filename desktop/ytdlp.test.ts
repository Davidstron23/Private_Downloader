import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'child_process';
import { createHash } from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { newestYtdlp, TAR, updateYtdlp } from './ytdlp';

const DAY = 24 * 60 * 60 * 1000;
// Descomprimir necesita el tar de Windows: el de Linux, donde corre la CI de los PR, no abre zip.
const itWindows = it.skipIf(process.platform !== 'win32');

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytdlp-'));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  fs.rmSync(dir, { recursive: true, force: true });
});

// Crea un zip como el de yt-dlp, con los ficheros indicados.
function zipWith(files: string[]): Buffer {
  const source = fs.mkdtempSync(path.join(os.tmpdir(), 'ytdlp-zip-'));
  for (const name of files) {
    fs.mkdirSync(path.dirname(path.join(source, name)), { recursive: true });
    fs.writeFileSync(path.join(source, name), 'contenido');
  }
  const zip = path.join(source, 'yt-dlp_win.zip');
  execFileSync(TAR, ['-a', '-cf', zip, '-C', source, ...files]);
  const data = fs.readFileSync(zip);
  fs.rmSync(source, { recursive: true, force: true });
  return data;
}

// Imita la última versión publicada en GitHub y la descarga de su zip.
function publish(
  version: string,
  zip: Buffer = Buffer.from('contenido'),
  { damaged = false } = {},
) {
  const digest = `sha256:${createHash('sha256').update(zip).digest('hex')}`;
  const asset = { name: 'yt-dlp_win.zip', digest, browser_download_url: 'https://x/yt-dlp.zip' };
  const fetchMock = vi.fn(async (url: string) =>
    url.startsWith('https://api.github.com/')
      ? Response.json({ tag_name: version, assets: [asset] })
      : new Response(new Uint8Array(damaged ? zip.subarray(1) : zip)),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

// Una copia ya descargada: su carpeta con el ejecutable dentro.
function install(version: string): string {
  const exe = path.join(dir, `yt-dlp-${version}`, 'yt-dlp.exe');
  fs.mkdirSync(path.dirname(exe), { recursive: true });
  fs.writeFileSync(exe, '');
  return exe;
}

describe('newestYtdlp', () => {
  it('usa la copia descargada más nueva y borra las demás', () => {
    install('2027.01.05');
    const newest = install('2027.02.01');
    fs.mkdirSync(path.join(dir, 'nuevo'));
    fs.mkdirSync(path.join(dir, 'yt-dlp-2027.03.01')); // sin ejecutable
    for (const name of ['nuevo.zip', 'yt-dlp-2027.04.01.exe', 'ultima-comprobacion-zip.txt']) {
      fs.writeFileSync(path.join(dir, name), '');
    }

    expect(newestYtdlp(dir, '2026.12.12')).toEqual({ version: '2027.02.01', file: newest });
    expect(fs.readdirSync(dir)).toEqual(['ultima-comprobacion-zip.txt', 'yt-dlp-2027.02.01']);
  });

  it('prefiere la incluida en la app si es igual o más nueva', () => {
    install('2027.01.05');

    expect(newestYtdlp(dir, '2027.03.01')).toBeNull();
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it('funciona la primera vez, sin carpeta', () => {
    expect(newestYtdlp(path.join(dir, 'no-existe'), '2026.12.12')).toBeNull();
  });
});

describe('updateYtdlp', () => {
  itWindows('descarga y descomprime la versión nueva', async () => {
    publish('2027.01.05', zipWith(['yt-dlp.exe', '_internal/python.dll']));

    const file = await updateYtdlp(dir, '2026.12.12');

    const folder = path.join(dir, 'yt-dlp-2027.01.05');
    expect(file).toBe(path.join(folder, 'yt-dlp.exe'));
    expect(fs.existsSync(path.join(folder, '_internal', 'python.dll'))).toBe(true);
    expect(fs.readdirSync(dir)).toEqual(['ultima-comprobacion-zip.txt', 'yt-dlp-2027.01.05']);
    expect(newestYtdlp(dir, '2026.12.12')?.file).toBe(file);
  });

  itWindows('insiste si el antivirus retiene la carpeta un momento', async () => {
    publish('2027.01.05', zipWith(['yt-dlp.exe']));
    const rename = vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => {
      throw new Error('EPERM');
    });

    expect(await updateYtdlp(dir, '2026.12.12')).not.toBeNull();
    expect(rename).toHaveBeenCalledTimes(2);
  });

  it('no descarga nada si ya está al día', async () => {
    const fetchMock = publish('2026.12.12');

    expect(await updateYtdlp(dir, '2026.12.12')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('si la descarga llega dañada, sigue con la que había', async () => {
    publish('2027.01.05', undefined, { damaged: true });

    await expect(updateYtdlp(dir, '2026.12.12')).rejects.toThrow('huella');
    expect(newestYtdlp(dir, '2026.12.12')).toBeNull();
  });

  itWindows('no deja nada a medias si el zip no se puede abrir', async () => {
    publish('2027.01.05');

    await expect(updateYtdlp(dir, '2026.12.12')).rejects.toThrow();
    expect(fs.readdirSync(dir)).toEqual(['ultima-comprobacion-zip.txt']);
  });

  itWindows('no acepta un zip sin el ejecutable', async () => {
    publish('2027.01.05', zipWith(['otra-cosa.txt']));

    await expect(updateYtdlp(dir, '2026.12.12')).rejects.toThrow('ejecutable');
    expect(fs.readdirSync(dir)).toEqual(['ultima-comprobacion-zip.txt']);
  });

  it('mira como mucho una vez al día', async () => {
    const fetchMock = publish('2026.12.12');
    const now = Date.now();

    await updateYtdlp(dir, '2026.12.12', now);
    await updateYtdlp(dir, '2026.12.12', now + DAY - 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await updateYtdlp(dir, '2026.12.12', now + DAY + 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('no acepta un nombre de versión inesperado', async () => {
    publish('../../malo');

    await expect(updateYtdlp(dir, '2026.12.12')).rejects.toThrow('inesperada');
    expect(fs.readdirSync(dir)).toEqual(['ultima-comprobacion-zip.txt']);
  });
});
