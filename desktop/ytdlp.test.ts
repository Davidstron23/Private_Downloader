import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { newestYtdlp, updateYtdlp } from './ytdlp';

const DAY = 24 * 60 * 60 * 1000;

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytdlp-'));
});
afterEach(() => {
  vi.unstubAllGlobals();
  fs.rmSync(dir, { recursive: true, force: true });
});

// Imita la última versión publicada en GitHub y la descarga de su ejecutable.
function publish(version: string, { damaged = false } = {}) {
  const digest = `sha256:${createHash('sha256').update('contenido').digest('hex')}`;
  const fetchMock = vi.fn(async (url: string) =>
    url.startsWith('https://api.github.com/')
      ? Response.json({
          tag_name: version,
          assets: [{ name: 'yt-dlp.exe', digest, browser_download_url: 'https://x/yt-dlp.exe' }],
        })
      : new Response(damaged ? 'conten' : 'contenido'),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('newestYtdlp', () => {
  it('usa la copia descargada más nueva y borra las demás', () => {
    for (const name of ['yt-dlp-2027.01.05.exe', 'yt-dlp-2027.02.01.exe', 'nuevo.exe']) {
      fs.writeFileSync(path.join(dir, name), '');
    }

    expect(newestYtdlp(dir, '2026.12.12')).toEqual({
      version: '2027.02.01',
      file: path.join(dir, 'yt-dlp-2027.02.01.exe'),
    });
    expect(fs.readdirSync(dir)).toEqual(['yt-dlp-2027.02.01.exe']);
  });

  it('prefiere la incluida en la app si es igual o más nueva', () => {
    fs.writeFileSync(path.join(dir, 'yt-dlp-2027.01.05.exe'), '');

    expect(newestYtdlp(dir, '2027.03.01')).toBeNull();
  });

  it('funciona la primera vez, sin carpeta', () => {
    expect(newestYtdlp(path.join(dir, 'no-existe'), '2026.12.12')).toBeNull();
  });
});

describe('updateYtdlp', () => {
  it('descarga la versión nueva', async () => {
    publish('2027.01.05');

    const file = await updateYtdlp(dir, '2026.12.12');

    expect(file).toBe(path.join(dir, 'yt-dlp-2027.01.05.exe'));
    expect(fs.readFileSync(file!, 'utf8')).toBe('contenido');
    expect(newestYtdlp(dir, '2026.12.12')?.file).toBe(file);
  });

  it('no descarga nada si ya está al día', async () => {
    const fetchMock = publish('2026.12.12');

    expect(await updateYtdlp(dir, '2026.12.12')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('si la descarga llega dañada, sigue con la que había', async () => {
    publish('2027.01.05', { damaged: true });

    await expect(updateYtdlp(dir, '2026.12.12')).rejects.toThrow('huella');
    expect(newestYtdlp(dir, '2026.12.12')).toBeNull();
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
    expect(fs.readdirSync(dir).filter((name) => name.endsWith('.exe'))).toEqual([]);
  });
});
