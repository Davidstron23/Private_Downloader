import { spawn, ChildProcessWithoutNullStreams } from 'child_process';
import path from 'path';
import fs from 'fs';
import { cleanTitle, stripYoutubeId, uniqueFilename } from './filename';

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

export const DOWNLOADS_DIR: string = path.join(__dirname, '..', 'downloads');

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

interface YtdlpCommand {
  command: string;
  baseArgs: string[];
}

function getYtdlpCommand(): YtdlpCommand {
  return {
    command: 'python',
    baseArgs: ['-m', 'yt_dlp'],
  };
}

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

export function getVideoInfo(url: string): Promise<VideoInfo> {
  return new Promise((resolve, reject) => {
    const { command, baseArgs } = getYtdlpCommand();
    const args: string[] = [
      ...baseArgs,
      '--dump-json',
      '--no-download',
      '--no-warnings',
      '--no-playlist',
      url.trim(),
    ];

    const process: ChildProcessWithoutNullStreams = spawn(command, args, { windowsHide: true });

    let stdout = '';
    let stderr = '';

    const timeout = setTimeout(() => {
      process.kill();
      reject(new Error('Se agotó el tiempo al obtener la información del vídeo (15 s)'));
    }, 15000);

    process.stdout.on('data', (data: Buffer) => {
      stdout += data.toString();
    });
    process.stderr.on('data', (data: Buffer) => {
      stderr += data.toString();
    });

    process.on('close', (code: number | null) => {
      clearTimeout(timeout);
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

  const common: string[] = ['--newline', '--no-playlist', '-o', outputTemplate, url.trim()];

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

export function downloadAudio(
  url: string,
  format: string = 'mp3',
  onProgress: (progress: DownloadProgress) => void = () => {},
): Promise<DownloadResult> {
  return new Promise((resolve, reject) => {
    const formatConfig: FormatConfig | undefined = SUPPORTED_FORMATS[format];
    if (!formatConfig) {
      reject(new Error(`Formato no admitido: ${format}`));
      return;
    }

    const { command, baseArgs } = getYtdlpCommand();
    const args: string[] = [...baseArgs, ...buildDownloadArgs(url, format)];

    const ytdlp: ChildProcessWithoutNullStreams = spawn(command, args, { windowsHide: true });
    let lastFilename = '';
    let stderr = '';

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
        }

        const destMatch = line.match(/Destination:\s+(.+)/);
        if (destMatch) {
          lastFilename = destMatch[1].trim();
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
        reject(new Error('No se encuentra Python. Comprueba que está instalado y en el PATH.'));
      } else {
        reject(err);
      }
    });
  });
}

// ---- Check dependencies ----

export function checkDependencies(): Promise<DependencyStatus> {
  return new Promise((resolve) => {
    const { command, baseArgs } = getYtdlpCommand();
    const spawnOpts = { stdio: 'pipe' as const, windowsHide: true };

    const checkYtdlp = new Promise<boolean>((res) => {
      try {
        const p = spawn(command, [...baseArgs, '--version'], spawnOpts);
        p.on('close', (code: number | null) => res(code === 0));
        p.on('error', () => res(false));
      } catch {
        res(false);
      }
    });

    const checkFfmpeg = new Promise<boolean>((res) => {
      try {
        const p = spawn('ffmpeg', ['-version'], spawnOpts);
        p.on('close', (code: number | null) => res(code === 0));
        p.on('error', () => res(false));
      } catch {
        res(false);
      }
    });

    Promise.all([checkYtdlp, checkFfmpeg]).then(([ytdlp, ffmpeg]) => {
      resolve({ ytdlp, ffmpeg });
    });
  });
}
