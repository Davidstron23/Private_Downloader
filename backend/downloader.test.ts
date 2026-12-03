import { describe, it, expect } from 'vitest';
import path from 'path';
import {
  buildDownloadArgs,
  isValidYouTubeUrl,
  DOWNLOADS_DIR,
  ytdlpCandidates,
  findWorkingCommand,
  createYtdlpResolver,
  type YtdlpCommand,
} from './downloader';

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
});

describe('ytdlpCandidates', () => {
  it('prueba primero el ejecutable yt-dlp', () => {
    for (const platform of ['win32', 'linux', 'darwin'] as const) {
      expect(ytdlpCandidates(platform)[0], platform).toEqual({ command: 'yt-dlp', baseArgs: [] });
    }
  });

  it('en Windows añade py al final', () => {
    const list = ytdlpCandidates('win32');
    expect(list.map((c) => c.command)).toEqual(['yt-dlp', 'python', 'python3', 'py']);
    expect(list[list.length - 1]).toEqual({ command: 'py', baseArgs: ['-m', 'yt_dlp'] });
  });

  it('en linux y darwin no incluye py', () => {
    for (const platform of ['linux', 'darwin'] as const) {
      expect(ytdlpCandidates(platform).map((c) => c.command)).toEqual([
        'yt-dlp',
        'python',
        'python3',
      ]);
    }
  });
});

describe('findWorkingCommand', () => {
  const a: YtdlpCommand = { command: 'a', baseArgs: [] };
  const b: YtdlpCommand = { command: 'b', baseArgs: ['-m', 'x'] };
  const c: YtdlpCommand = { command: 'c', baseArgs: [] };

  it('devuelve el primero si funciona', async () => {
    expect(await findWorkingCommand([a, b], async () => true)).toBe(a);
  });

  it('salta los que fallan y devuelve el siguiente que funciona', async () => {
    expect(await findWorkingCommand([a, b, c], async (x) => x === b)).toBe(b);
  });

  it('devuelve null si ninguno funciona', async () => {
    expect(await findWorkingCommand([a, b], async () => false)).toBeNull();
  });

  it('deja de probar tras el primer acierto', async () => {
    const probed: string[] = [];
    await findWorkingCommand([a, b, c], async (x) => {
      probed.push(x.command);
      return x === b;
    });
    expect(probed).toEqual(['a', 'b']);
  });
});

describe('createYtdlpResolver', () => {
  const a: YtdlpCommand = { command: 'a', baseArgs: [] };
  const b: YtdlpCommand = { command: 'b', baseArgs: [] };

  it('las llamadas simultáneas comparten la misma búsqueda', async () => {
    const probed: string[] = [];
    const resolve = createYtdlpResolver(
      async (x) => {
        probed.push(x.command);
        return x === b;
      },
      [a, b],
    );
    const [r1, r2] = await Promise.all([resolve(), resolve()]);
    expect(r1).toBe(b);
    expect(r2).toBe(b);
    expect(probed).toEqual(['a', 'b']);
  });

  it('no guarda el fallo: la siguiente llamada vuelve a buscar', async () => {
    let installed = false;
    let calls = 0;
    const resolve = createYtdlpResolver(async () => {
      calls++;
      return installed;
    }, [a]);
    expect(await resolve()).toBeNull();
    installed = true;
    expect(await resolve()).toBe(a);
    expect(calls).toBe(2);
  });

  it('guarda el acierto: no vuelve a probar', async () => {
    let calls = 0;
    const resolve = createYtdlpResolver(async () => {
      calls++;
      return true;
    }, [a]);
    await resolve();
    expect(await resolve()).toBe(a);
    expect(calls).toBe(1);
  });
});
