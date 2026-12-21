import { describe, it, expect, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { buildDownloadArgs, DOWNLOADS_DIR, ytdlpCommand, createYtdlpResolver } from './downloader';
import { isValidYouTubeUrl } from '../shared/youtube';

describe('isValidYouTubeUrl', () => {
  it('acepta enlaces watch, youtu.be, shorts y music', () => {
    const urls = [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ',
      'https://www.youtube.com/shorts/abc123XYZ_-',
      'https://music.youtube.com/watch?v=dQw4w9WgXcQ',
    ];
    for (const url of urls) {
      expect(isValidYouTubeUrl(url), url).toBe(true);
    }
  });

  it('acepta enlaces con parámetros extra, como los de una lista de reproducción', () => {
    const urls = [
      'https://www.youtube.com/watch?v=tx83HU7t_0E&list=PLtKoi37ubAW1UW1At-ySR3RE-keZuDOHN&index=3',
      'https://www.youtube.com/watch?v=40xG4bMr9F4&list=RD40xG4bMr9F4&start_radio=1',
    ];
    for (const url of urls) {
      expect(isValidYouTubeUrl(url), url).toBe(true);
    }
  });

  it('rechaza otros dominios, el texto vacío y el texto suelto', () => {
    const texts = ['https://vimeo.com/123456', 'https://example.com/watch?v=abc', '', 'hola mundo'];
    for (const text of texts) {
      expect(isValidYouTubeUrl(text), JSON.stringify(text)).toBe(false);
    }
  });
});

describe('buildDownloadArgs', () => {
  const url = 'https://www.youtube.com/watch?v=jNQXAC9IVRw';

  it('pide vídeo y audio unidos en MP4 cuando el formato es MP4', () => {
    const args = buildDownloadArgs(url, 'mp4');

    expect(args).not.toContain('-x');
    expect(args).not.toContain('--audio-format');

    const selector = args[args.indexOf('-f') + 1];
    expect(selector).toContain('avc1');
    expect(selector).toContain('m4a');

    expect(args[args.indexOf('--merge-output-format') + 1]).toBe('mp4');
  });

  it('pide vídeo y audio unidos en WebM, priorizando flujos webm', () => {
    const args = buildDownloadArgs(url, 'webm');

    expect(args).not.toContain('-x');

    const selector = args[args.indexOf('-f') + 1];
    expect(selector.startsWith('bv*[ext=webm]+ba[ext=webm]')).toBe(true);
    expect(selector).toContain('bv*+ba/b');

    expect(args[args.indexOf('--merge-output-format') + 1]).toBe('webm');
  });

  it('pide la mejor combinación de vídeo y audio unida en MKV', () => {
    const args = buildDownloadArgs(url, 'mkv');

    expect(args).not.toContain('-x');
    expect(args[args.indexOf('-f') + 1]).toBe('bv*+ba/b');
    expect(args[args.indexOf('--merge-output-format') + 1]).toBe('mkv');
  });

  it('guarda los formatos de audio en la carpeta Audio', () => {
    const args = buildDownloadArgs(url, 'mp3');

    const template = args[args.indexOf('-o') + 1];
    expect(path.dirname(template)).toBe(path.join(DOWNLOADS_DIR, 'Audio'));
  });

  it('guarda los formatos de vídeo en la carpeta Video', () => {
    for (const format of ['mp4', 'webm', 'mkv']) {
      const args = buildDownloadArgs(url, format);

      const template = args[args.indexOf('-o') + 1];
      expect(path.dirname(template), format).toBe(path.join(DOWNLOADS_DIR, 'Video'));
    }
  });

  it('sigue pidiendo solo el audio para los formatos de audio', () => {
    const args = buildDownloadArgs(url, 'mp3');

    expect(args).toContain('-x');
    expect(args[args.indexOf('--audio-format') + 1]).toBe('mp3');
    expect(args).not.toContain('--merge-output-format');
  });

  it('pide ogg a yt-dlp con su nombre de códec, vorbis', () => {
    const args = buildDownloadArgs(url, 'ogg');
    expect(args[args.indexOf('--audio-format') + 1]).toBe('vorbis');
  });

  it('rechaza los formatos que no existen, también los nombres de Object', () => {
    for (const format of ['xyz', 'constructor', 'toString']) {
      expect(() => buildDownloadArgs(url, format), format).toThrow(
        `Formato no admitido: ${format}`,
      );
    }
  });

  it('le pasa a yt-dlp el motor de JavaScript de la app', () => {
    for (const format of ['mp3', 'mp4']) {
      const args = buildDownloadArgs('https://youtu.be/dQw4w9WgXcQ', format);
      expect(args[args.indexOf('--js-runtimes') + 1], format).toBe(`node:${process.execPath}`);
    }
  });
});

describe('ytdlpCommand', () => {
  it('por defecto usa yt-dlp del PATH', () => {
    expect(ytdlpCommand({})).toBe('yt-dlp');
  });

  it('usa YTDLP_PATH si está definida', () => {
    expect(ytdlpCommand({ YTDLP_PATH: 'C:\\tools\\yt-dlp.exe' })).toBe('C:\\tools\\yt-dlp.exe');
  });

  it('YTDLP_PATH vacía o con solo espacios vuelve a yt-dlp', () => {
    expect(ytdlpCommand({ YTDLP_PATH: '' })).toBe('yt-dlp');
    expect(ytdlpCommand({ YTDLP_PATH: '   ' })).toBe('yt-dlp');
  });
});

describe('createYtdlpResolver', () => {
  it('las llamadas simultáneas comparten la misma prueba', async () => {
    let calls = 0;
    const resolve = createYtdlpResolver(
      async () => {
        calls++;
        return true;
      },
      () => 'a',
    );
    const [r1, r2] = await Promise.all([resolve(), resolve()]);
    expect(r1).toBe('a');
    expect(r2).toBe('a');
    expect(calls).toBe(1);
  });

  it('no guarda el fallo: la siguiente llamada vuelve a probar con el comando actual', async () => {
    let installed = false;
    let command = 'a';
    let calls = 0;
    const resolve = createYtdlpResolver(
      async () => {
        calls++;
        return installed;
      },
      () => command,
    );
    expect(await resolve()).toBeNull();
    installed = true;
    command = 'b';
    expect(await resolve()).toBe('b');
    expect(calls).toBe(2);
  });

  it('si cambia la ruta de yt-dlp, usa la nueva sin reiniciar', async () => {
    let command = 'a';
    const resolve = createYtdlpResolver(
      async () => true,
      () => command,
    );
    expect(await resolve()).toBe('a');
    command = 'b';
    expect(await resolve()).toBe('b');
  });

  it('guarda el acierto: no vuelve a probar', async () => {
    let calls = 0;
    const resolve = createYtdlpResolver(
      async () => {
        calls++;
        return true;
      },
      () => 'a',
    );
    await resolve();
    expect(await resolve()).toBe('a');
    expect(calls).toBe(1);
  });
});

describe('DOWNLOADS_DIR', () => {
  it('usa la carpeta indicada en la variable de entorno', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'descargas-'));
    vi.stubEnv('DOWNLOADS_DIR', dir);
    vi.resetModules();
    try {
      expect((await import('./downloader')).DOWNLOADS_DIR).toBe(dir);
    } finally {
      vi.unstubAllEnvs();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
