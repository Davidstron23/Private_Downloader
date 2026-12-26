import fs from 'fs';
import os from 'os';
import path from 'path';
import { randomUUID } from 'crypto';
import { writeInfoJson } from './downloader';
import { isValidYouTubeUrl } from '../shared/youtube';

// Las conversiones suben aquí su copia; el servidor vacía la carpeta al arrancar
export const TEMP_DIR = path.join(os.tmpdir(), 'private-downloader');
const INFO_DIR = path.join(TEMP_DIR, 'info');

const MAX_LINKS = 3;
const MAX_RUNNING = 2;
// Las direcciones que da YouTube caducan
const TTL_MS = 10 * 60 * 1000;

interface Entry {
  ac: AbortController;
  // Ruta del JSON de yt-dlp, o null si no se pudo preparar
  file: Promise<string | null>;
  expires: number;
}

// Pide a yt-dlp los datos de los enlaces antes de que se pulse Descargar. Nada de aquí avisa de
// errores: si algo falla, la descarga sigue el camino normal.
export function createPreparer(fetchInfo: typeof writeInfoJson = writeInfoJson) {
  const entries = new Map<string, Entry>();
  // Procesos sin terminar, también los ya cancelados: ocupan sitio hasta que mueren
  const running = new Set<Promise<unknown>>();
  let wanted: string[] = [];
  // Los de la cola en descarga no se cancelan aunque salgan de la lista
  let held: string[] = [];

  function start(url: string): void {
    const ac = new AbortController();
    const target = path.join(INFO_DIR, `${randomUUID()}.json`);
    const file: Promise<string | null> = fetchInfo(url, target, ac.signal)
      .then(
        () => target,
        () => null,
      )
      .finally(() => {
        running.delete(file);
        entry.expires = Date.now() + TTL_MS;
        pump();
      });
    const entry: Entry = { ac, file, expires: Infinity };
    running.add(file);
    entries.set(url, entry);
  }

  function pump(): void {
    for (const url of wanted) {
      if (running.size >= MAX_RUNNING) return;
      if (!entries.has(url)) start(url);
    }
  }

  // Cancela y borra lo que ya no está en la lista ni en la cola, y lo caducado
  function prune(): void {
    for (const [url, { ac, file, expires }] of entries) {
      if ((wanted.includes(url) || held.includes(url)) && expires > Date.now()) continue;
      entries.delete(url);
      ac.abort();
      // Si no se puede borrar, se queda hasta el próximo arranque
      void file.then((f) => f && fs.rmSync(f, { force: true })).catch(() => {});
    }
  }

  return {
    // La lista llega del cliente tal cual: se valida aquí
    update(urls: unknown): void {
      if (!Array.isArray(urls) || !urls.every((url) => typeof url === 'string')) return;
      wanted = [...new Set(urls.filter(isValidYouTubeUrl))].slice(0, MAX_LINKS);
      prune();
      pump();
    },

    hold(urls: string[]): void {
      held = urls;
      prune();
      pump();
    },

    // El JSON de un enlace, esperando si se está preparando. null: por el camino normal.
    async take(url: string, signal: AbortSignal): Promise<string | null> {
      prune();
      const entry = entries.get(url);
      if (!entry) {
        // Ya se va a descargar: prepararlo ahora sería pedir lo mismo dos veces
        wanted = wanted.filter((other) => other !== url);
        return null;
      }
      const cancelled = new Promise<null>((resolve) => {
        if (signal.aborted) resolve(null);
        signal.addEventListener('abort', () => resolve(null), { once: true });
      });
      const file = await Promise.race([entry.file, cancelled]);
      return file && fs.existsSync(file) ? file : null;
    },

    // Al desconectar o cerrar: mata los procesos y borra los temporales
    async close(): Promise<void> {
      const pending = [...running, ...[...entries.values()].map((entry) => entry.file)];
      wanted = [];
      held = [];
      prune();
      await Promise.all(pending);
    },
  };
}
