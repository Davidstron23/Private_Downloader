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
}));

import { DOWNLOADS_DIR } from './downloader';
import { startServer } from './server';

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
  });

  it('sirve la página compilada en la raíz', async () => {
    fs.writeFileSync(path.join(frontendDir, 'index.html'), '<h1>Página de prueba</h1>');

    const started = await startServer({ port: 0, frontendDir });
    close = started.close;

    const res = await fetch(`http://localhost:${started.port}/`);

    expect(res.status).toBe(200);
    expect(await res.text()).toBe('<h1>Página de prueba</h1>');
  });

  it('si el puerto está ocupado, arranca en otro libre', async () => {
    fs.writeFileSync(path.join(frontendDir, 'index.html'), '<h1>Página de prueba</h1>');
    const other = http.createServer();
    await new Promise<void>((resolve) => other.listen(0, resolve));
    const busyPort = (other.address() as AddressInfo).port;

    try {
      const started = await startServer({ port: busyPort, frontendDir });
      close = started.close;

      expect(started.port).not.toBe(busyPort);
      expect((await fetch(`http://localhost:${started.port}/`)).status).toBe(200);
    } finally {
      other.close();
    }
  });
});
