import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { createPreparer } from './prepare';

const [a, b, c, d] = ['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc', 'ddddddddddd'].map(
  (id) => `https://youtu.be/${id}`,
);

interface Call {
  url: string;
  file: string;
  signal: AbortSignal;
  ok: () => void;
  fail: () => void;
}

// Imita a yt-dlp: cada preparación acaba cuando lo dice el test, o al cancelarla.
function setup() {
  const calls: Call[] = [];
  const preparer = createPreparer(
    (url, file, signal) =>
      new Promise<void>((resolve, reject) => {
        const ok = (): void => {
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, '{}');
          resolve();
        };
        const fail = (): void => reject(new Error('fallo'));
        signal.addEventListener('abort', fail);
        calls.push({ url, file, signal, ok, fail });
      }),
  );
  const urls = (): string[] => calls.map((call) => call.url);
  return { preparer, calls, urls };
}

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const signal = new AbortController().signal;

describe('createPreparer', () => {
  let preparer: ReturnType<typeof createPreparer>;

  afterEach(async () => {
    await preparer.close();
    vi.useRealTimers();
  });

  it('prepara los 3 primeros enlaces válidos, de 2 en 2 y sin repetir', async () => {
    const s = setup();
    preparer = s.preparer;

    preparer.update(['https://example.com/x', a, a, b, c, d]);
    preparer.update([a, b, c, d]);
    expect(s.urls()).toEqual([a, b]);

    s.calls[0].ok();
    await tick();
    expect(s.urls()).toEqual([a, b, c]);
  });

  it('ignora lo que no es una lista de cadenas', () => {
    const s = setup();
    preparer = s.preparer;

    for (const urls of [undefined, a, [a, 1]]) preparer.update(urls);

    expect(s.calls).toHaveLength(0);
  });

  it('cancela y borra lo que sale de la lista', async () => {
    const s = setup();
    preparer = s.preparer;
    preparer.update([a, b]);
    s.calls[0].ok();
    await tick();

    preparer.update([]);
    await tick();

    expect(s.calls[1].signal.aborted).toBe(true);
    expect(fs.existsSync(s.calls[0].file)).toBe(false);
  });

  it('al descargar espera a la preparación en marcha, aunque la lista se vacíe', async () => {
    const s = setup();
    preparer = s.preparer;
    preparer.update([a]);
    preparer.hold([a]);
    preparer.update([]);

    const file = preparer.take(a, signal);
    s.calls[0].ok();

    expect(await file).toBe(s.calls[0].file);
    expect(s.calls).toHaveLength(1);
  });

  it('al acabar la cola borra lo que ya no está en la lista', async () => {
    const s = setup();
    preparer = s.preparer;
    preparer.update([a]);
    s.calls[0].ok();
    preparer.hold([a]);
    preparer.update([]);
    await tick();
    expect(fs.existsSync(s.calls[0].file)).toBe(true);

    preparer.hold([]);
    await tick();

    expect(fs.existsSync(s.calls[0].file)).toBe(false);
  });

  it('si falla o no está preparado, no da fichero ni lo vuelve a intentar', async () => {
    const s = setup();
    preparer = s.preparer;
    preparer.update([a]);
    s.calls[0].fail();
    preparer.update([a]);

    expect(await preparer.take(a, signal)).toBeNull();
    expect(await preparer.take(b, signal)).toBeNull();
    expect(s.calls).toHaveLength(1);
  });

  it('al cancelar la descarga deja de esperar', async () => {
    const s = setup();
    preparer = s.preparer;
    preparer.update([a]);
    const ac = new AbortController();

    const file = preparer.take(a, ac.signal);
    ac.abort();

    expect(await file).toBeNull();
  });

  it('lo preparado caduca a los 10 minutos', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const s = setup();
    preparer = s.preparer;
    preparer.update([a]);
    s.calls[0].ok();
    await tick();

    vi.advanceTimersByTime(10 * 60 * 1000);

    expect(await preparer.take(a, signal)).toBeNull();
  });

  it('al cerrar cancela los procesos y borra los temporales', async () => {
    const s = setup();
    preparer = s.preparer;
    preparer.update([a, b]);
    s.calls[0].ok();
    await tick();

    await preparer.close();

    expect(s.calls[1].signal.aborted).toBe(true);
    expect(fs.existsSync(s.calls[0].file)).toBe(false);
  });
});
