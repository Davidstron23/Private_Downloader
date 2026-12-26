import { describe, it, expect, vi } from 'vitest';
import { spawn } from 'child_process';
import { EventEmitter } from 'events';
import fs from 'fs';
import { PassThrough } from 'stream';
import os from 'os';
import path from 'path';
import {
  buildDownloadArgs,
  downloadAudio,
  DOWNLOADS_DIR,
  ytdlpCommand,
  createYtdlpResolver,
} from './downloader';
import { isValidYouTubeUrl } from '../shared/youtube';

vi.mock('child_process', async (importOriginal) => ({
  ...(await importOriginal<typeof import('child_process')>()),
  spawn: vi.fn(),
}));

describe('isValidYouTubeUrl', () => {
  it('acepta enlaces watch, youtu.be, shorts y music', () => {
    const urls = [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ',
      'https://www.youtube.com/shorts/abc123XYZ_-',
      'https://music.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://m.youtube.com/shorts/abc123XYZ_-',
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

  it('acepta v en cualquier posición, los directos y los enlaces sin https', () => {
    const urls = [
      'https://m.youtube.com/watch?app=desktop&v=dQw4w9WgXcQ',
      'https://www.youtube.com/watch?list=PLtKoi37ubAW1UW1At-ySR3RE-keZuDOHN&v=dQw4w9WgXcQ',
      'https://www.youtube.com/live/dQw4w9WgXcQ?si=abc',
      'youtube.com/watch?v=dQw4w9WgXcQ',
      'youtu.be/dQw4w9WgXcQ',
    ];
    for (const url of urls) {
      expect(isValidYouTubeUrl(url), url).toBe(true);
    }
  });

  it('rechaza lo que yt-dlp podría leer como otro dominio u otra cosa', () => {
    const texts = [
      'https://youtube.com@malo.com/watch?v=abc',
      'https://youtube.com\\@malo.com/watch?v=abc',
      'https://malo.com/youtu.be/abc',
      'ftp://youtu.be/abc',
      '--exec=youtu.be/abc',
      '-youtube.com/watch?v=abc',
      'https://www.youtube.com/watch?list=abc',
    ];
    for (const text of texts) {
      expect(isValidYouTubeUrl(text), JSON.stringify(text)).toBe(false);
    }
  });

  it('rechaza otros dominios, el texto vacío y el texto suelto', () => {
    const texts = [
      'https://vimeo.com/123456',
      'https://example.com/watch?v=abc',
      '',
      'hola mundo',
      'https://mm.youtube.com/watch?v=abc',
      'https://m.youtube.com.example.com/watch?v=abc',
      'https://myoutube.com/shorts/abc',
    ];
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

  it('con los datos ya preparados pasa el JSON en vez del enlace', () => {
    const args = buildDownloadArgs(url, 'mp4', 'datos.json');

    expect(args[args.indexOf('--load-info-json') + 1]).toBe('datos.json');
    expect(args).not.toContain(url);
    expect(args.slice(0, -2)).toEqual(buildDownloadArgs(url, 'mp4').slice(0, -1));
  });

  it('le pasa a yt-dlp el motor de JavaScript de la app', () => {
    for (const format of ['mp3', 'mp4']) {
      const args = buildDownloadArgs('https://youtu.be/dQw4w9WgXcQ', format);
      expect(args[args.indexOf('--js-runtimes') + 1], format).toBe(`node:${process.execPath}`);
      // Sin esto yt-dlp usaría deno si lo encuentra
      expect(args[args.indexOf('--js-runtimes') - 1], format).toBe('--no-js-runtimes');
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

function fakeProcess() {
  return Object.assign(new EventEmitter(), {
    stdout: new PassThrough(),
    stderr: new PassThrough(),
  });
}

// La prueba de "--version" sale bien sola; las descargas las cierra cada test.
function mockYtdlp() {
  const downloads: ReturnType<typeof fakeProcess>[] = [];
  const argsList: string[][] = [];
  vi.mocked(spawn).mockImplementation(((_command: string, args: string[]) => {
    const child = fakeProcess();
    if (args[0] === '--version') setImmediate(() => child.emit('close', 0));
    else {
      downloads.push(child);
      argsList.push(args);
    }
    return child;
  }) as unknown as typeof spawn);
  return { downloads, argsList };
}

async function exit(child: ReturnType<typeof fakeProcess>, output: string, code: number) {
  child.stdout.end(output);
  await new Promise(setImmediate);
  child.emit('close', code);
}

describe('downloadAudio', () => {
  const url = 'https://youtu.be/jNQXAC9IVRw';

  it('da el título y la duración antes del progreso, aunque la línea llegue partida', async () => {
    const { downloads } = mockYtdlp();
    const events: unknown[] = [];

    const result = downloadAudio(
      url,
      'mp3',
      (progress) => events.push(progress.phase),
      undefined,
      (info) => events.push(info),
    );
    await vi.waitFor(() => expect(downloads).toHaveLength(1));
    downloads[0].stdout.write('pd-info:{"title": "Canci\\u00f3n [Merger]", "dur');
    await exit(
      downloads[0],
      'ation": 19}\r\n[download]  50.0% of    1.00MiB at    2.00MiB/s ETA 00:01\r\n',
      1,
    );

    await expect(result).rejects.toThrow('Error al descargar');
    expect(events).toEqual([{ title: 'Canción [Merger]', duration: 19 }, 'downloading', 'error']);
  });

  it('lee el progreso cuando el tamaño es aproximado', async () => {
    const { downloads } = mockYtdlp();
    const events: unknown[] = [];

    const result = downloadAudio(url, 'mp3', (progress) => events.push(progress));
    await vi.waitFor(() => expect(downloads).toHaveLength(1));
    await exit(
      downloads[0],
      '[download]   9.9% of ~  40.27MiB at    2.41MiB/s ETA 00:12 (frag 0/4)\n',
      1,
    );

    await expect(result).rejects.toThrow('Error al descargar');
    expect(events[0]).toEqual({
      phase: 'downloading',
      percent: 9.9,
      size: '40.27MiB',
      speed: '2.41MiB/s',
      eta: '00:12',
    });
  });

  it('sin la ruta final falla, en vez de quedarse con otro fichero', async () => {
    const { downloads } = mockYtdlp();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sin-ruta-'));
    const file = path.join(dir, 'Otro.mp3');
    fs.writeFileSync(file, 'x');
    try {
      const result = downloadAudio(url, 'mp3');
      const rejected = expect(result).rejects.toThrow('No se encontró el fichero');
      await vi.waitFor(() => expect(downloads).toHaveLength(1));
      await exit(downloads[0], `[download] Destination: ${file}\n`, 0);
      await rejected;
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('si los datos preparados fallan, repite con el enlace sin avisar del error', async () => {
    const { downloads, argsList } = mockYtdlp();
    const phases: string[] = [];

    const result = downloadAudio(
      url,
      'mp3',
      (progress) => phases.push(progress.phase),
      undefined,
      undefined,
      'datos.json',
    );
    await vi.waitFor(() => expect(downloads).toHaveLength(1));
    await exit(downloads[0], '', 1);
    await vi.waitFor(() => expect(downloads).toHaveLength(2));

    expect(argsList[0]).toContain('datos.json');
    expect(argsList[1]).toContain(url);
    expect(phases).toEqual([]);

    await exit(downloads[1], '', 1);
    await expect(result).rejects.toThrow('Error al descargar');
    expect(phases).toEqual(['error']);
  });

  it('si no se puede renombrar al título limpio, la descarga vale con su nombre', async () => {
    const { downloads } = mockYtdlp();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'renombrado-'));
    const file = path.join(dir, 'Canción [jNQXAC9IVRw].mp3');
    fs.writeFileSync(file, 'x');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(fs, 'renameSync').mockImplementation(() => {
      throw new Error('EPERM');
    });
    try {
      const result = downloadAudio(url, 'mp3');
      await vi.waitFor(() => expect(downloads).toHaveLength(1));
      await exit(downloads[0], `pd-file:${file}\n`, 0);

      await expect(result).resolves.toMatchObject({ filepath: file, title: 'Canción' });
    } finally {
      vi.restoreAllMocks();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('cualquier otro fallo al cerrar rechaza la promesa', async () => {
    const { downloads } = mockYtdlp();
    vi.spyOn(fs, 'existsSync').mockImplementation(() => {
      throw new Error('EPERM');
    });
    try {
      const result = downloadAudio(url, 'mp3');
      const rejected = expect(result).rejects.toThrow('EPERM');
      await vi.waitFor(() => expect(downloads).toHaveLength(1));
      await exit(downloads[0], 'pd-file:cancion.mp3\n', 0);
      await rejected;
    } finally {
      vi.restoreAllMocks();
    }
  });
});
