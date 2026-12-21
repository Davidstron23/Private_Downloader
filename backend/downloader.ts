import { spawn, ChildProcessWithoutNullStreams } from 'child_process';
import path from 'path';
import fs from 'fs';
import { cleanTitle, stripYoutubeId, uniqueFilename } from './filename';
import { CancelledError, killTree, partialFiles } from './cancel';

// ---- Types ----

export interface FormatConfig {
  label: string;
  extension: string;
  description: string;
  lossy: boolean;
  kind: 'audio' | 'video';
  videoSelector?: string;
}

export interface VideoInfo {
  title: string;
  duration: number;
  thumbnail: string;
  uploader: string;
  id: string;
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

export const SUPPORTED_FORMATS: Record<string, FormatConfig> = {
  mp3: {
    label: 'MP3',
    extension: 'mp3',
    description: 'El más compatible. Funciona en todo.',
    lossy: true,
    kind: 'audio',
  },
  ogg: {
    label: 'OGG Vorbis',
    extension: 'vorbis',
    description: 'Popular en videojuegos y mods.',
    lossy: true,
    kind: 'audio',
  },
  opus: {
    label: 'Opus',
    extension: 'opus',
    description: 'El más moderno y eficiente.',
    lossy: true,
    kind: 'audio',
  },
  m4a: {
    label: 'M4A (AAC)',
    extension: 'm4a',
    description: 'Formato Apple/iTunes.',
    lossy: true,
    kind: 'audio',
  },
  wav: {
    label: 'WAV',
    extension: 'wav',
    description: 'Sin compresión. Archivos grandes, calidad perfecta.',
    lossy: false,
    kind: 'audio',
  },
  flac: {
    label: 'FLAC',
    extension: 'flac',
    description: 'Compresión sin pérdida. Como un ZIP para audio.',
    lossy: false,
    kind: 'audio',
  },
  mp4: {
    label: 'MP4',
    extension: 'mp4',
    description: 'Vídeo con imagen y sonido. Se reproduce en cualquier sitio.',
    lossy: true,
    kind: 'video',
    videoSelector: 'bv*[vcodec^=avc1]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b',
  },
  webm: {
    label: 'WebM',
    extension: 'webm',
    description: 'Vídeo en el formato nativo de YouTube (VP9 + Opus).',
    lossy: true,
    kind: 'video',
    videoSelector: 'bv*[ext=webm]+ba[ext=webm]/b[ext=webm]/bv*+ba/b',
  },
  mkv: {
    label: 'MKV',
    extension: 'mkv',
    description: 'Vídeo con la mejor calidad disponible. Ideal para editar o archivar.',
    lossy: true,
    kind: 'video',
    videoSelector: 'bv*+ba/b',
  },
};

if (!fs.existsSync(DOWNLOADS_DIR)) {
  fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
}

function kindDir(kind: 'audio' | 'video'): string {
  return path.join(DOWNLOADS_DIR, kind === 'video' ? 'Video' : 'Audio');
}

// ---- yt-dlp command ----

// Ejecutable suelto de yt-dlp: el del PATH o el que indique YTDLP_PATH (p. ej. el empaquetado con la app).
export function ytdlpCommand(env: NodeJS.ProcessEnv = process.env): string {
  return env.YTDLP_PATH?.trim() || 'yt-dlp';
}

// YouTube exige ejecutar JavaScript. El propio Node hace de motor y, en la app, lo hace Electron,
// que con ELECTRON_RUN_AS_NODE se comporta como Node: así no hay que instalar otro programa.
const JS_RUNTIME_ARGS = ['--js-runtimes', `node:${process.execPath}`];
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

// ---- Validation ----

export function isValidYouTubeUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;

  const patterns: RegExp[] = [
    /^(https?:\/\/)?(www\.)?youtube\.com\/watch\?v=[\w-]+(&[\w-]+=[\w-]+)*/,
    /^(https?:\/\/)?(www\.)?youtu\.be\/[\w-]+(\?[\w-]+=[\w-]+(&[\w-]+=[\w-]+)*)*/,
    /^(https?:\/\/)?(www\.)?youtube\.com\/shorts\/[\w-]+/,
    /^(https?:\/\/)?music\.youtube\.com\/watch\?v=[\w-]+(&[\w-]+=[\w-]+)*/,
  ];

  return patterns.some((pattern) => pattern.test(url.trim()));
}

// ---- Video info ----

export async function getVideoInfo(url: string, signal?: AbortSignal): Promise<VideoInfo> {
  const command = await resolveYtdlpCommand();
  if (!command) throw new Error(YTDLP_MISSING_MESSAGE);
  if (signal?.aborted) throw new CancelledError();
  return new Promise((resolve, reject) => {
    const args: string[] = [
      ...JS_RUNTIME_ARGS,
      '--dump-json',
      '--no-download',
      '--no-warnings',
      '--no-playlist',
      url.trim(),
    ];

    const process: ChildProcessWithoutNullStreams = spawn(command, args, YTDLP_SPAWN_OPTIONS);

    let stdout = '';
    let stderr = '';

    const timeout = setTimeout(() => {
      killTree(process);
      reject(new Error('Se agotó el tiempo al obtener la información del vídeo (15 s)'));
    }, 15000);

    const onAbort = (): void => killTree(process);
    signal?.addEventListener('abort', onAbort, { once: true });

    process.stdout.on('data', (data: Buffer) => {
      stdout += data.toString();
    });
    process.stderr.on('data', (data: Buffer) => {
      stderr += data.toString();
    });

    process.on('close', (code: number | null) => {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', onAbort);
      if (code !== 0) {
        reject(new Error(`No se pudo obtener la información del vídeo: ${stderr}`));
        return;
      }
      try {
        const info = JSON.parse(stdout);
        resolve({
          title: info.title,
          duration: info.duration,
          thumbnail: info.thumbnail,
          uploader: info.uploader,
          id: info.id,
        });
      } catch {
        reject(new Error('No se pudo leer la información del vídeo'));
      }
    });
  });
}

// ---- Download arguments ----

export function buildDownloadArgs(url: string, format: string): string[] {
  const formatConfig: FormatConfig = SUPPORTED_FORMATS[format];
  const outputTemplate: string = path.join(
    kindDir(formatConfig.kind),
    '%(title)s [%(id)s].%(ext)s',
  );

  // UTF-8 forzado: en Windows la consola no lo es y las rutas con tildes llegarían rotas
  const common: string[] = [
    ...JS_RUNTIME_ARGS,
    '--newline',
    '--encoding',
    'utf-8',
    '--no-playlist',
    '-o',
    outputTemplate,
    url.trim(),
  ];

  if (formatConfig.kind === 'video') {
    return [
      '--no-warnings',
      '-f',
      formatConfig.videoSelector ?? 'bv*+ba/b',
      '--merge-output-format',
      formatConfig.extension,
      ...common,
    ];
  }

  return [
    '--no-warnings',
    '-x',
    '--audio-format',
    formatConfig.extension,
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
): Promise<DownloadResult> {
  const formatConfig: FormatConfig | undefined = SUPPORTED_FORMATS[format];
  if (!formatConfig) {
    throw new Error(`Formato no admitido: ${format}`);
  }

  if (signal?.aborted) throw new CancelledError();

  const command = await resolveYtdlpCommand();
  if (!command) throw new Error(YTDLP_MISSING_MESSAGE);
  if (signal?.aborted) throw new CancelledError();

  return new Promise((resolve, reject) => {
    const args: string[] = buildDownloadArgs(url, format);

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

    ytdlp.stdout.on('data', (data: Buffer) => {
      const lines: string[] = data.toString().split('\n');

      for (const line of lines) {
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
      }
    });

    ytdlp.stderr.on('data', (data: Buffer) => {
      stderr += data.toString();
    });

    ytdlp.on('close', (code: number | null) => {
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
      if (code !== 0) {
        onProgress({ phase: 'error', percent: 0, error: stderr });
        reject(new Error(`Error al descargar: ${stderr}`));
        return;
      }

      const kindFolder: string = kindDir(formatConfig.kind);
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
        fs.renameSync(filepath, newPath);
        filepath = newPath;
      }

      const filename: string = path.basename(filepath);
      const relPath: string = path.relative(DOWNLOADS_DIR, filepath).split(path.sep).join('/');
      onProgress({ phase: 'complete', percent: 100, filename, path: relPath });
      resolve({ filename, path: relPath, filepath, title });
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
