import { spawn, ChildProcessWithoutNullStreams } from 'child_process';
import path from 'path';
import fs from 'fs';
import readline from 'readline';
import { cleanTitle, stripYoutubeId, uniqueFilename } from './filename';
import { CancelledError, killTree, partialFiles } from './cancel';
import { formatKind } from './converter';
import type { FormatKind } from '../shared/formats';

// ---- Types ----

export interface VideoInfo {
  title: string;
  duration: number;
}

export interface DownloadProgress {
  phase: 'downloading' | 'converting' | 'complete' | 'error';
  percent: number;
  speed?: string;
  eta?: string;
  size?: string;
  filename?: string;
  path?: string;
  error?: string;
}

export interface DownloadResult {
  filename: string;
  path: string;
  filepath: string;
  title: string;
}

export interface DependencyStatus {
  ytdlp: boolean;
  ffmpeg: boolean;
}

// ---- Config ----

export const DOWNLOADS_DIR: string =
  process.env.DOWNLOADS_DIR || path.join(__dirname, '..', 'downloads');

// Lo único propio de yt-dlp: --audio-format llama vorbis a ogg y mp4 y webm tienen su selector.
// mkv usa el selector de reserva.
const AUDIO_FORMAT_NAMES: Record<string, string> = { ogg: 'vorbis' };
const VIDEO_SELECTORS: Record<string, string> = {
  mp4: 'bv*[vcodec^=avc1]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b',
  webm: 'bv*[ext=webm]+ba[ext=webm]/b[ext=webm]/bv*+ba/b',
};

function downloadKind(format: string): FormatKind {
  const kind = formatKind(format);
  if (!kind) throw new Error(`Formato no admitido: ${format}`);
  return kind;
}

if (!fs.existsSync(DOWNLOADS_DIR)) {
  fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
}

function kindDir(kind: FormatKind): string {
  return path.join(DOWNLOADS_DIR, kind === 'video' ? 'Video' : 'Audio');
}

// ---- yt-dlp command ----

// Ejecutable suelto de yt-dlp: el del PATH o el que indique YTDLP_PATH (p. ej. el empaquetado con la app).
export function ytdlpCommand(env: NodeJS.ProcessEnv = process.env): string {
  return env.YTDLP_PATH?.trim() || 'yt-dlp';
}

// YouTube exige ejecutar JavaScript. El propio Node hace de motor y, en la app, lo hace Electron,
// que con ELECTRON_RUN_AS_NODE se comporta como Node: así no hay que instalar otro programa.
// --no-js-runtimes descarta deno, que yt-dlp prefiere si está instalado: todos los equipos usan el
// mismo motor, y en las pruebas fue más rápido.
const JS_RUNTIME_ARGS = ['--no-js-runtimes', '--js-runtimes', `node:${process.execPath}`];
const YTDLP_SPAWN_OPTIONS = {
  windowsHide: true,
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
};

// Lanza "<comando> --version": true si termina bien, false si falla o tarda demasiado.
function probeCommand(command: string): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(ok);
    };
    let child: ChildProcessWithoutNullStreams | undefined;
    const timer = setTimeout(() => {
      child?.kill();
      finish(false);
    }, 15000);
    try {
      child = spawn(command, ['--version'], { stdio: 'pipe', windowsHide: true });
      child.on('close', (code: number | null) => finish(code === 0));
      child.on('error', () => finish(false));
    } catch {
      finish(false);
    }
  });
}

// Solo se guarda el acierto: si falla se vuelve a leer YTDLP_PATH y a probar en la siguiente llamada,
// así instalarlo o cambiar la ruta con la app abierta funciona sin reiniciar. Las llamadas
// simultáneas comparten la misma prueba en curso.
export function createYtdlpResolver(
  probe: (command: string) => Promise<boolean>,
  getCommand: () => string = () => ytdlpCommand(),
): () => Promise<string | null> {
  let cached: string | null = null;
  let inFlight: Promise<string | null> | null = null;
  return () => {
    const command = getCommand();
    if (cached === command) return Promise.resolve(cached);
    inFlight ??= probe(command)
      .then((ok) => {
        if (ok) cached = command;
        return ok ? command : null;
      })
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  };
}

export const resolveYtdlpCommand = createYtdlpResolver(probeCommand);

const YTDLP_MISSING_MESSAGE =
  'yt-dlp no está instalado. Descarga el ejecutable de yt-dlp y ponlo en el PATH, o indica su ruta en la variable YTDLP_PATH.';

// ---- Video info ----

// Guarda en `file` los datos del vídeo, para descargarlo luego sin volver a consultarlos.
export async function writeInfoJson(url: string, file: string, signal: AbortSignal): Promise<void> {
  const command = await resolveYtdlpCommand();
  if (!command) throw new Error(YTDLP_MISSING_MESSAGE);
  // Con límite de tiempo: la descarga puede quedarse esperando a esto
  const limit = AbortSignal.any([signal, AbortSignal.timeout(20000)]);
  const json = await new Promise<string>((resolve, reject) => {
    // Ya cancelado, el aviso de abajo no llegaría y el proceso quedaría suelto
    limit.throwIfAborted();
    const args = [
      ...JS_RUNTIME_ARGS,
      '--dump-single-json',
      '--no-warnings',
      '--encoding',
      'utf-8',
      '--no-playlist',
      url.trim(),
    ];
    const ytdlp: ChildProcessWithoutNullStreams = spawn(command, args, YTDLP_SPAWN_OPTIONS);
    const onAbort = (): void => killTree(ytdlp);
    limit.addEventListener('abort', onAbort, { once: true });
    const chunks: Buffer[] = [];
    ytdlp.stdout.on('data', (data: Buffer) => chunks.push(data));
    ytdlp.stderr.resume();
    ytdlp.on('error', reject);
    ytdlp.on('close', (code: number | null) => {
      limit.removeEventListener('abort', onAbort);
      if (code === 0 && !limit.aborted) resolve(Buffer.concat(chunks).toString());
      else reject(new Error('No se pudo preparar el enlace'));
    });
  });
  await fs.promises.mkdir(path.dirname(file), { recursive: true });
  await fs.promises.writeFile(file, json);
}

// ---- Download arguments ----

// Marca la línea con el título y la duración que yt-dlp imprime justo antes de bajar.
const INFO_PREFIX = 'pd-info:';

export function buildDownloadArgs(
  url: string,
  format: string,
  infoFile: string | null = null,
): string[] {
  const kind = downloadKind(format);
  const outputTemplate: string = path.join(kindDir(kind), '%(title)s [%(id)s].%(ext)s');

  // UTF-8 forzado: en Windows la consola no lo es y las rutas con tildes llegarían rotas
  const common: string[] = [
    ...JS_RUNTIME_ARGS,
    '--newline',
    '--encoding',
    'utf-8',
    '--no-playlist',
    // --print deja a yt-dlp mudo y sin descargar: las tres primeras opciones lo deshacen
    '--no-simulate',
    '--no-quiet',
    '--progress',
    '--print',
    `before_dl:${INFO_PREFIX}%(.{title,duration})j`,
    '-o',
    outputTemplate,
    // Con los datos ya guardados no se pasa el enlace: se descargaría dos veces
    ...(infoFile ? ['--load-info-json', infoFile] : [url.trim()]),
  ];

  if (kind === 'video') {
    return [
      '--no-warnings',
      '-f',
      VIDEO_SELECTORS[format] ?? 'bv*+ba/b',
      '--merge-output-format',
      format,
      ...common,
    ];
  }

  return [
    '--no-warnings',
    '-x',
    '--audio-format',
    AUDIO_FORMAT_NAMES[format] ?? format,
    '--audio-quality',
    '0',
    ...common,
  ];
}

// ---- Main download ----

export async function downloadAudio(
  url: string,
  format: string = 'mp3',
  onProgress: (progress: DownloadProgress) => void = () => {},
  signal?: AbortSignal,
  onInfo: (info: VideoInfo) => void = () => {},
  infoFile: string | null = null,
): Promise<DownloadResult> {
  const kind = downloadKind(format);

  if (signal?.aborted) throw new CancelledError();

  const command = await resolveYtdlpCommand();
  if (!command) throw new Error(YTDLP_MISSING_MESSAGE);
  if (signal?.aborted) throw new CancelledError();

  return new Promise((resolve, reject) => {
    const args: string[] = buildDownloadArgs(url, format, infoFile);

    const ytdlp: ChildProcessWithoutNullStreams = spawn(command, args, YTDLP_SPAWN_OPTIONS);
    let lastFilename = '';
    let stderr = '';
    // Rutas que yt-dlp está escribiendo, para borrarlas si se cancela
    const written: string[] = [];
    let aborted = false;
    const onAbort = (): void => {
      aborted = true;
      killTree(ytdlp);
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    // Por líneas enteras: un trozo de stdout puede cortar una por la mitad
    readline.createInterface({ input: ytdlp.stdout }).on('line', (line: string) => {
      if (line.startsWith(INFO_PREFIX)) {
        try {
          onInfo(JSON.parse(line.slice(INFO_PREFIX.length)));
        } catch {
          // Sin título se descarga igual
        }
        // El título no se mira más: podría parecer una de las líneas de abajo
        return;
      }

      const progressMatch = line.match(
        /\[download\]\s+([\d.]+)%\s+of\s+~?([\d.]+\w+)\s+at\s+([\d.]+\w+\/s)\s+ETA\s+([\d:]+)/,
      );

      if (progressMatch) {
        onProgress({
          phase: 'downloading',
          percent: parseFloat(progressMatch[1]),
          size: progressMatch[2],
          speed: progressMatch[3],
          eta: progressMatch[4],
        });
      }

      if (line.includes('[ExtractAudio]') || line.includes('[Merger]')) {
        onProgress({ phase: 'converting', percent: 99 });
      }

      const mergeMatch = line.match(/\[Merger\] Merging formats into "(.+)"/);
      if (mergeMatch) {
        lastFilename = mergeMatch[1].trim();
        written.push(lastFilename);
      }

      const destMatch = line.match(/Destination:\s+(.+)/);
      if (destMatch) {
        lastFilename = destMatch[1].trim();
        written.push(lastFilename);
      }

      const alreadyMatch = line.match(/\[download\]\s+(.+)\s+has already been downloaded/);
      if (alreadyMatch) {
        lastFilename = alreadyMatch[1].trim();
      }
    });

    ytdlp.stderr.on('data', (data: Buffer) => {
      stderr += data.toString();
    });

    const onClose = (code: number | null): void => {
      signal?.removeEventListener('abort', onAbort);
      // Con el proceso ya cerrado (Windows bloquea los ficheros abiertos) se borran los restos
      if (aborted) {
        const listDir = (dir: string): string[] => {
          try {
            return fs.readdirSync(dir);
          } catch {
            return [];
          }
        };
        for (const p of partialFiles(written, listDir)) {
          try {
            fs.rmSync(p, { force: true });
          } catch {
            // best effort
          }
        }
        reject(new CancelledError());
        return;
      }
      // Datos preparados caducados o rotos: se repite por el camino normal sin avisar
      if (code !== 0 && infoFile) {
        try {
          fs.rmSync(infoFile, { force: true });
        } catch {
          // best effort
        }
        resolve(downloadAudio(url, format, onProgress, signal, onInfo));
        return;
      }
      if (code !== 0) {
        onProgress({ phase: 'error', percent: 0, error: stderr });
        reject(new Error(`Error al descargar: ${stderr}`));
        return;
      }

      const kindFolder: string = kindDir(kind);
      let filepath: string = lastFilename;
      const expectedExt: string = format === 'ogg' ? '.ogg' : `.${format}`;

      if (!filepath || !fs.existsSync(filepath)) {
        const files = fs
          .readdirSync(kindFolder)
          .filter((f: string) => {
            const ext = path.extname(f).toLowerCase();
            if (format === 'ogg') return ext === '.ogg' || ext === '.vorbis';
            return ext === expectedExt;
          })
          .map((f: string) => ({
            name: f,
            path: path.join(kindFolder, f),
            mtime: fs.statSync(path.join(kindFolder, f)).mtime,
          }))
          .sort((a, b) => b.mtime.getTime() - a.mtime.getTime());

        if (files.length > 0) {
          filepath = files[0].path;
        }
      }

      if (!filepath || !fs.existsSync(filepath)) {
        reject(new Error('No se encontró el fichero tras la descarga'));
        return;
      }

      const ext: string = path.extname(filepath);
      const currentName: string = path.basename(filepath);
      const title: string = cleanTitle(stripYoutubeId(path.basename(filepath, ext)));

      if (title + ext !== currentName) {
        const dir: string = path.dirname(filepath);
        const newName: string = uniqueFilename(dir, title, ext);
        const newPath: string = path.join(dir, newName);
        try {
          fs.renameSync(filepath, newPath);
          filepath = newPath;
        } catch (err) {
          // La descarga ya es válida: el antivirus puede retener el fichero un momento
          console.error('No se pudo renombrar la descarga:', err);
        }
      }

      const filename: string = path.basename(filepath);
      const relPath: string = path.relative(DOWNLOADS_DIR, filepath).split(path.sep).join('/');
      onProgress({ phase: 'complete', percent: 100, filename, path: relPath });
      resolve({ filename, path: relPath, filepath, title });
    };

    ytdlp.on('close', (code: number | null) => {
      // Una excepción dentro de un evento no rechaza la promesa sola y la cola se quedaría colgada
      try {
        onClose(code);
      } catch (err) {
        reject(err);
      }
    });

    ytdlp.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'ENOENT') {
        reject(
          new Error(`No se encontró "${command}". Comprueba que está instalado y en el PATH.`),
        );
      } else {
        reject(err);
      }
    });
  });
}

// ---- Check dependencies ----

export async function checkDependencies(): Promise<DependencyStatus> {
  const checkFfmpeg = new Promise<boolean>((res) => {
    try {
      const p = spawn('ffmpeg', ['-version'], { stdio: 'pipe', windowsHide: true });
      p.on('close', (code: number | null) => res(code === 0));
      p.on('error', () => res(false));
    } catch {
      res(false);
    }
  });

  const [ytdlp, ffmpeg] = await Promise.all([resolveYtdlpCommand(), checkFfmpeg]);
  return { ytdlp: ytdlp !== null, ffmpeg };
}
