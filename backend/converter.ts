import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import { uniqueFilename } from './filename';
import { CancelledError } from './cancel';

// Opciones para recodificar cada tipo de flujo; mp4 y webm llevan vídeo y audio.
const AUDIO_ENCODE: Record<string, string[]> = {
  mp3: ['-c:a', 'libmp3lame', '-q:a', '0'],
  ogg: ['-c:a', 'libvorbis', '-q:a', '6'],
  opus: ['-c:a', 'libopus', '-b:a', '192k'],
  m4a: ['-c:a', 'aac', '-b:a', '256k'],
  flac: ['-c:a', 'flac'],
  wav: ['-c:a', 'pcm_s16le'],
  mp4: ['-c:a', 'aac', '-b:a', '192k'],
  webm: ['-c:a', 'libopus', '-b:a', '160k'],
};

const VIDEO_ENCODE: Record<string, string[]> = {
  mp4: ['-c:v', 'libx264', '-preset', 'medium', '-crf', '20'],
  // realtime con cpu-used 6 es mucho más rápido que good; a cambio el fichero pesa algo más
  webm: [
    '-c:v',
    'libvpx-vp9',
    '-crf',
    '32',
    '-b:v',
    '0',
    '-deadline',
    'realtime',
    '-cpu-used',
    '6',
    '-row-mt',
    '1',
  ],
};

// Opciones del contenedor, valen se copie o se recodifique.
const CONTAINER_OPTIONS: Record<string, string[]> = {
  mp4: ['-movflags', '+faststart'],
};

// Códecs que el destino admite tal cual; si no encajan, se recodifica.
const COPY_AUDIO: Record<string, string[]> = {
  mp3: ['mp3'],
  ogg: ['vorbis'],
  opus: ['opus'],
  m4a: ['aac'],
  flac: ['flac'],
  mp4: ['aac'],
  webm: ['opus', 'vorbis'],
};

const COPY_VIDEO: Record<string, (stream: StreamInfo) => boolean> = {
  mp4: (s) => s.codec === 'h264' && (s.pixFmt === 'yuv420p' || s.pixFmt === 'yuvj420p'),
  webm: (s) => ['vp8', 'vp9', 'av1'].includes(s.codec),
};

export type MediaKind = 'audio' | 'video';

const AUDIO_FORMATS = ['mp3', 'ogg', 'opus', 'm4a', 'flac', 'wav'];
const VIDEO_FORMATS = ['mp4', 'webm', 'mkv'];

export function formatKind(format: string): MediaKind | undefined {
  if (AUDIO_FORMATS.includes(format)) return 'audio';
  if (VIDEO_FORMATS.includes(format)) return 'video';
  return undefined;
}

// De un vídeo se puede extraer el audio, pero un audio no se convierte en vídeo.
export function canConvert(input: MediaKind, output: MediaKind): boolean {
  return !(input === 'audio' && output === 'video');
}

// Subcarpeta de descargas según el tipo del formato de salida.
export function outputSubdir(format: string): string {
  return formatKind(format) === 'audio' ? 'Converted/Audio' : 'Converted/Video';
}

// ffmpeg no produce salida cuando el vídeo no tiene pista de audio y se pide solo audio.
export function isMissingAudioError(stderr: string): boolean {
  return /does not contain any stream/i.test(stderr);
}

export class MissingAudioError extends Error {
  constructor() {
    super('El vídeo no tiene pista de audio');
    this.name = 'MissingAudioError';
  }
}

export interface StreamInfo {
  type: string;
  codec: string;
  pixFmt: string | null;
}

export interface MediaInfo {
  duration: number | null;
  format: string | null;
  streams: StreamInfo[];
}

// Sin datos de ffprobe: no se copia nada y todo se recodifica.
export const NO_INFO: MediaInfo = { duration: null, format: null, streams: [] };

// ffmpeg elige un solo flujo de cada tipo por su cuenta: solo se copia si todos los de ese tipo encajan.
function allFit(info: MediaInfo, type: string, fits: (stream: StreamInfo) => boolean): boolean {
  const streams = info.streams.filter((s) => s.type === type);
  return streams.length > 0 && streams.every(fits);
}

// -vn (solo en salidas de audio) descarta vídeo y carátulas; -n nunca sobrescribe.
// -progress pipe:1 emite el avance como clave=valor por stdout.
export function buildConvertArgs(
  input: string,
  output: string,
  format: string,
  info: MediaInfo = NO_INFO,
): string[] {
  const isAudio = formatKind(format) === 'audio';
  let codecs: string[];
  if (format === 'mkv') {
    codecs = ['-c', 'copy'];
  } else {
    const copyAudio = allFit(info, 'audio', (s) => COPY_AUDIO[format]?.includes(s.codec) ?? false);
    // H.264 en AVI no tiene marcas de tiempo fiables, así que ahí el vídeo siempre se recodifica
    const copyVideo =
      !isAudio && info.format !== 'avi' && allFit(info, 'video', (s) => COPY_VIDEO[format](s));
    codecs = [
      ...(isAudio ? [] : copyVideo ? ['-c:v', 'copy'] : VIDEO_ENCODE[format]),
      ...(copyAudio ? ['-c:a', 'copy'] : AUDIO_ENCODE[format]),
      ...(CONTAINER_OPTIONS[format] ?? []),
    ];
  }
  return [
    '-n',
    '-i',
    input,
    ...(isAudio ? ['-vn'] : []),
    ...codecs,
    '-progress',
    'pipe:1',
    '-nostats',
    output,
  ];
}

const AUDIO_EXTENSIONS = ['.mp3', '.wav', '.flac', '.m4a', '.ogg', '.opus', '.aac', '.wma'];
const VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mkv', '.mov', '.avi', '.m4v', '.wmv', '.flv'];

export function inputKind(filename: string): MediaKind | null {
  const ext = path.extname(filename).toLowerCase();
  if (AUDIO_EXTENSIONS.includes(ext)) return 'audio';
  if (VIDEO_EXTENSIONS.includes(ext)) return 'video';
  return null;
}

// En SUPPORTED_FORMATS la extensión de ogg es 'vorbis' (cosa de yt-dlp): aquí va la real.
const OUTPUT_EXTENSIONS: Record<string, string> = {
  mp3: '.mp3',
  ogg: '.ogg',
  opus: '.opus',
  m4a: '.m4a',
  flac: '.flac',
  wav: '.wav',
  mp4: '.mp4',
  webm: '.webm',
  mkv: '.mkv',
};

export function conversionOutputName(originalName: string, format: string, dir: string): string {
  const base = path.basename(originalName, path.extname(originalName));
  return uniqueFilename(dir, base, OUTPUT_EXTENSIONS[format]);
}

export function isSameFormat(originalName: string, format: string): boolean {
  return path.extname(originalName).toLowerCase() === OUTPUT_EXTENSIONS[format];
}

export const CONVERT_FORMATS = Object.keys(OUTPUT_EXTENSIONS);

// Último out_time_us (microsegundos) de un bloque de salida de -progress, en segundos.
export function parseProgressTime(text: string): number | null {
  const matches = [...text.matchAll(/^out_time_us=(.*)$/gm)];
  if (matches.length === 0) return null;
  const value = Number(matches[matches.length - 1][1].trim());
  if (matches[matches.length - 1][1].trim() === '' || !Number.isFinite(value)) return null;
  return value / 1e6;
}

export function progressPercent(seconds: number, duration: number | null): number | null {
  if (duration === null || !Number.isFinite(duration) || duration <= 0) return null;
  return Math.min(100, Math.max(0, Math.round((seconds / duration) * 100)));
}

// JSON de ffprobe: duración, contenedor y códec de cada flujo. Cualquier otra cosa equivale a no tener datos.
export function parseProbe(stdout: string): MediaInfo {
  let data: { format?: Record<string, unknown>; streams?: unknown };
  try {
    data = JSON.parse(stdout);
  } catch {
    return NO_INFO;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return NO_INFO;
  const duration = Number(data.format?.duration);
  const streams = Array.isArray(data.streams) ? data.streams : [];
  return {
    duration: Number.isFinite(duration) && duration > 0 ? duration : null,
    format: typeof data.format?.format_name === 'string' ? data.format.format_name : null,
    streams: streams
      .filter((s) => typeof s === 'object' && s !== null)
      .map((s) => ({
        type: typeof s.codec_type === 'string' ? s.codec_type : '',
        // un códec que ffprobe no reconoce no trae nombre, pero el flujo sigue existiendo
        codec: typeof s.codec_name === 'string' ? s.codec_name : '',
        pixFmt: typeof s.pix_fmt === 'string' ? s.pix_fmt : null,
      })),
  };
}

// Nunca rechaza: si ffprobe falla, no hay duración ni flujos y se recodifica todo.
export function probeMedia(input: string): Promise<MediaInfo> {
  return new Promise((resolve) => {
    const proc = spawn(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration,format_name:stream=codec_type,codec_name,pix_fmt',
        '-of',
        'json',
        input,
      ],
      { windowsHide: true },
    );
    let stdout = '';
    proc.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    proc.on('error', () => resolve(NO_INFO));
    proc.on('close', (code) => resolve(code === 0 ? parseProbe(stdout) : NO_INFO));
  });
}

export function convertFile(
  input: string,
  output: string,
  format: string,
  info: MediaInfo,
  onProgress?: (seconds: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new CancelledError());
    const proc = spawn('ffmpeg', buildConvertArgs(input, output, format, info), {
      windowsHide: true,
    });
    let aborted = false;
    const onAbort = (): void => {
      aborted = true;
      proc.kill();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    let stderr = '';
    let pending = '';
    proc.stdout.on('data', (chunk: Buffer) => {
      pending += chunk.toString();
      const end = pending.lastIndexOf('\n');
      if (end === -1) return;
      const complete = pending.slice(0, end + 1);
      pending = pending.slice(end + 1);
      const seconds = parseProgressTime(complete);
      if (seconds !== null) onProgress?.(seconds);
    });
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-4000);
    });
    proc.on('error', (err) => {
      console.error('ffmpeg no se pudo ejecutar:', err.message);
      reject(new Error('No se pudo convertir el fichero'));
    });
    proc.on('close', (code) => {
      signal?.removeEventListener('abort', onAbort);
      if (aborted) {
        try {
          fs.rmSync(output, { force: true });
        } catch {
          // best effort
        }
        return reject(new CancelledError());
      }
      if (code === 0) return resolve();
      console.error(`ffmpeg terminó con código ${code}:
${stderr}`);
      if (isMissingAudioError(stderr)) return reject(new MissingAudioError());
      reject(new Error('No se pudo convertir el fichero'));
    });
  });
}
