import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import http from 'http';
import { AddressInfo } from 'net';
import os from 'os';
import path from 'path';

// El arranque crea carpetas y mueve ficheros dentro de DOWNLOADS_DIR: que sea un temporal.
vi.mock('./downloader', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./downloader')>()),
  DOWNLOADS_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'descargas-')),
  downloadAudio: vi.fn(),
}));

// El arranque vacía TEMP_DIR: que no sea la de una app abierta ni la de las pruebas de prepare.ts.
vi.mock('./prepare', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./prepare')>()),
  TEMP_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'descargas-temp-')),
}));

vi.mock('./converter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./converter')>()),
  probeMedia: vi.fn(async () => ({ duration: null, format: null, streams: [] })),
  convertFile: vi.fn(),
}));

import { CancelledError } from './cancel';
import { convertFile, probeMedia } from './converter';
import { DOWNLOADS_DIR, downloadAudio } from './downloader';
import { TEMP_DIR } from './prepare';
import { startServer } from './server';

// fetch no deja cambiar la cabecera Host.
function statusOf(port: number, urlPath: string, headers: http.OutgoingHttpHeaders) {
  return new Promise<number | undefined>((resolve, reject) => {
    http
      .get({ host: '127.0.0.1', port, path: urlPath, headers }, (res) => {
        res.resume();
        resolve(res.statusCode);
      })
      .on('error', reject);
  });
}

// Imita un proceso que, al cancelarlo, tarda un poco en morir y limpiar.
function slowJob() {
  const job = { cleaned: false };
  const run = (signal?: AbortSignal) =>
    new Promise<never>((_, reject) => {
      signal?.addEventListener('abort', () =>
        setTimeout(() => {
          job.cleaned = true;
          reject(new CancelledError());
        }, 100),
      );
    });
  return { job, run };
}

describe('startServer', () => {
  let frontendDir: string;
  let close: (() => Promise<void>) | undefined;

  beforeEach(() => {
    frontendDir = fs.mkdtempSync(path.join(os.tmpdir(), 'frontend-'));
  });

  afterEach(async () => {
    await close?.();
    close = undefined;
    fs.rmSync(frontendDir, { recursive: true, force: true });
    fs.rmSync(DOWNLOADS_DIR, { recursive: true, force: true });
    fs.rmSync(TEMP_DIR, { recursive: true, force: true });
  });

  it('sirve la página compilada en la raíz', async () => {
    fs.writeFileSync(path.join(frontendDir, 'index.html'), '<h1>Página de prueba</h1>');

    const started = await startServer({ port: 0, frontendDir });
    close = started.close;

    const res = await fetch(`http://127.0.0.1:${started.port}/`);

    expect(res.status).toBe(200);
    expect(await res.text()).toBe('<h1>Página de prueba</h1>');
  });

  it('si el puerto está ocupado, arranca en otro libre', async () => {
    fs.writeFileSync(path.join(frontendDir, 'index.html'), '<h1>Página de prueba</h1>');
    const other = http.createServer();
    await new Promise<void>((resolve) => other.listen(0, '127.0.0.1', resolve));
    const busyPort = (other.address() as AddressInfo).port;

    try {
      const started = await startServer({ port: busyPort, frontendDir });
      close = started.close;

      expect(started.port).not.toBe(busyPort);
      expect((await fetch(`http://127.0.0.1:${started.port}/`)).status).toBe(200);
    } finally {
      other.close();
    }
  });

  it('solo escucha en este ordenador', async () => {
    const started = await startServer({ port: 0 });
    close = started.close;

    // 127.0.0.2 también es esta máquina, pero solo responde si se escucha en todas las interfaces.
    await expect(fetch(`http://127.0.0.2:${started.port}/api/files`)).rejects.toThrow();
  });

  it('rechaza las peticiones y los sockets que vienen de otra web', async () => {
    const started = await startServer({ port: 0 });
    close = started.close;
    const { port } = started;
    const socketPath = '/socket.io/?EIO=4&transport=polling';

    for (const urlPath of ['/api/files', socketPath]) {
      for (const origin of ['https://example.com', 'null', 'http://localhost.example.com']) {
        expect(await statusOf(port, urlPath, { origin }), `${urlPath} ${origin}`).toBe(403);
      }
      // Un dominio ajeno que resuelve a 127.0.0.1
      expect(await statusOf(port, urlPath, { host: `example.com:${port}` }), urlPath).toBe(403);

      expect(await statusOf(port, urlPath, {}), urlPath).toBe(200);
      for (const origin of [`http://127.0.0.1:${port}`, 'http://localhost:5173']) {
        expect(await statusOf(port, urlPath, { origin }), `${urlPath} ${origin}`).toBe(200);
      }
    }
  });

  it('manda el título y la duración en cuanto la descarga los conoce', async () => {
    vi.mocked(downloadAudio).mockImplementation(async (_u, _f, _onProgress, _signal, onInfo) => {
      onInfo?.({ title: 'Prueba', duration: 19 });
      return { filename: 'Prueba.mp3', path: 'Audio/Prueba.mp3', filepath: '', title: 'Prueba' };
    });
    const started = await startServer({ port: 0 });
    close = started.close;
    const messages: string[] = [];
    const ws = new WebSocket(`ws://127.0.0.1:${started.port}/socket.io/?EIO=4&transport=websocket`);
    ws.onopen = () => ws.send('40');
    ws.onmessage = ({ data }) => {
      messages.push(String(data));
      if (String(data).startsWith('40')) {
        ws.send('42["download:start",{"urls":["https://youtu.be/jNQXAC9IVRw"]}]');
      }
    };

    await vi.waitFor(() =>
      expect(messages).toContain(
        '42["download:info",{"url":"https://youtu.be/jNQXAC9IVRw","title":"Prueba","duration":19}]',
      ),
    );
  });

  it('al cerrar, espera a que se cancele la descarga en curso', async () => {
    const { job, run } = slowJob();
    vi.mocked(downloadAudio).mockImplementation((_url, _format, _onProgress, signal) =>
      run(signal),
    );
    const started = await startServer({ port: 0 });
    const ws = new WebSocket(`ws://127.0.0.1:${started.port}/socket.io/?EIO=4&transport=websocket`);
    ws.onopen = () => ws.send('40');
    ws.onmessage = ({ data }) => {
      if (String(data).startsWith('40')) {
        ws.send('42["download:start",{"urls":["https://youtu.be/jNQXAC9IVRw"]}]');
      }
    };
    await vi.waitFor(() => expect(downloadAudio).toHaveBeenCalled());

    await started.close();

    expect(job.cleaned).toBe(true);
  });

  it('al cerrar, espera a que se cancele la conversión en curso', async () => {
    const { job, run } = slowJob();
    vi.mocked(convertFile).mockImplementation((_in, _out, _format, _info, _onProgress, signal) =>
      run(signal),
    );
    const started = await startServer({ port: 0 });
    const body = new FormData();
    body.append('format', 'mp3');
    body.append('file', new Blob(['x']), 'prueba.wav');
    const request = fetch(`http://127.0.0.1:${started.port}/api/convert`, { method: 'POST', body })
      .then((res) => res.text())
      .catch(() => {});
    await vi.waitFor(() => expect(convertFile).toHaveBeenCalled());

    await started.close();

    expect(job.cleaned).toBe(true);
    await request;
  });

  const postWav = (port: number, name: string) => {
    const body = new FormData();
    body.append('format', 'mp3');
    body.append('file', new Blob(['x']), name);
    return fetch(`http://127.0.0.1:${port}/api/convert`, { method: 'POST', body }).then((res) =>
      res.text(),
    );
  };

  it('dos conversiones a la vez no eligen la misma salida, y el nombre se libera', async () => {
    const outputs: string[] = [];
    const fail: (() => void)[] = [];
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(convertFile).mockReset();
    vi.mocked(convertFile).mockImplementation(
      (_in, out) =>
        new Promise<void>((_, reject) => {
          outputs.push(path.basename(out));
          fail.push(() => reject(new Error('fallo')));
        }),
    );
    vi.mocked(probeMedia).mockRejectedValueOnce(new Error('sin ffprobe'));
    const started = await startServer({ port: 0 });
    close = started.close;

    await postWav(started.port, 'prueba.wav');
    const first = postWav(started.port, 'prueba.wav');
    await vi.waitFor(() => expect(outputs).toHaveLength(1));
    const second = postWav(started.port, 'Prueba.wav');
    await vi.waitFor(() => expect(outputs).toHaveLength(2));
    fail.forEach((f) => f());
    await Promise.all([first, second]);
    const third = postWav(started.port, 'prueba.wav');
    await vi.waitFor(() => expect(outputs).toHaveLength(3));
    fail[2]();
    await third;

    expect(outputs).toEqual(['prueba.mp3', 'Prueba (2).mp3', 'prueba.mp3']);
    vi.restoreAllMocks();
  });

  it('el porcentaje de una conversión nunca baja', async () => {
    vi.mocked(convertFile).mockReset();
    vi.mocked(convertFile).mockImplementation(async (_in, out, _format, _info, onProgress) => {
      for (const seconds of [5, 3, 7, 6]) onProgress?.(seconds);
      fs.writeFileSync(out, 'x');
    });
    vi.mocked(probeMedia).mockResolvedValueOnce({ duration: 10, format: null, streams: [] });
    const started = await startServer({ port: 0 });
    close = started.close;

    const events = (await postWav(started.port, 'prueba.wav'))
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));

    expect(events.filter((e) => e.type === 'progress').map((e) => e.percent)).toEqual([
      0, 50, 70, 100,
    ]);
  });

  const leaveTemp = (...names: string[]) => {
    for (const name of names) {
      fs.mkdirSync(path.dirname(path.join(TEMP_DIR, name)), { recursive: true });
      fs.writeFileSync(path.join(TEMP_DIR, name), 'x');
    }
  };

  it('al arrancar vacía los temporales, aunque Windows retenga alguno', async () => {
    leaveTemp('retenido', 'subida', 'info/datos.json');
    const rmSync = fs.rmSync;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(fs, 'rmSync').mockImplementation((target, options) => {
      if (String(target).endsWith('retenido')) throw new Error('EBUSY');
      rmSync(target, options);
    });
    try {
      const started = await startServer({ port: 0 });
      close = started.close;

      expect(fs.readdirSync(TEMP_DIR)).toEqual(['retenido']);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('si no llega a arrancar, no toca los temporales', async () => {
    leaveTemp('subida');
    const other = http.createServer();
    await new Promise<void>((resolve) => other.listen(0, '127.0.0.1', resolve));
    try {
      await expect(startServer({ port: (other.address() as AddressInfo).port })).rejects.toThrow();

      expect(fs.readdirSync(TEMP_DIR)).toEqual(['subida']);
    } finally {
      other.close();
    }
  });

  it('el borrado solo se hace por POST y health no manda textos', async () => {
    const started = await startServer({ port: 0 });
    close = started.close;
    const url = `http://127.0.0.1:${started.port}/api`;

    expect((await fetch(`${url}/files?path=Audio/a.mp3`, { method: 'DELETE' })).status).toBe(404);
    expect(await (await fetch(`${url}/health`)).json()).not.toHaveProperty('message');
  });
});
