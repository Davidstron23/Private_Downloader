import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import { uniqueFilename } from './filename';
import { CancelledError } from './cancel';
import { FORMATS, FormatKind } from '../shared/formats';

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
  // veryfast tarda menos de la mitad que medium y la diferencia de calidad no se aprecia
  // yuv420p: con 10 bits o RGB saldría High 10 o 4:4:4, que muchos reproductores no abren
  mp4: ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p'],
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

// H.264 en la tarjeta NVIDIA: casi el doble de rápido que x264 veryfast y con algo más de calidad.
const NVENC_MP4 = [
  '-c:v',
  'h264_nvenc',
  '-preset',
  'p4',
  '-cq',
  '25',
  '-b:v',
  '0',
  '-pix_fmt',
  'yuv420p',
];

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

const is8bit420 = (s: StreamInfo): boolean => s.pixFmt === 'yuv420p' || s.pixFmt === 'yuvj420p';

const isEvenSize = ({ width, height }: StreamInfo): boolean =>
  width !== undefined && height !== undefined && width % 2 === 0 && height % 2 === 0;

// x264 y NVENC en 4:2:0 no admiten medidas impares: se recorta un píxel como mucho
const CROP_TO_EVEN = ['-vf', 'crop=trunc(iw/2)*2:trunc(ih/2)*2'];

const COPY_VIDEO: Record<string, (stream: StreamInfo) => boolean> = {
  mp4: (s) => s.codec === 'h264' && is8bit420(s),
  webm: (s) => ['vp8', 'vp9', 'av1'].includes(s.codec),
};

export function formatKind(format: string): FormatKind | undefined {
  return FORMATS.find((f) => f.value === format)?.kind;
}

export function canConvert(input: FormatKind, output: FormatKind): boolean {
  return !(input === 'audio' && output === 'video');
}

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
  width?: number;
  height?: number;
}

export interface MediaInfo {
  duration: number | null;
  format: string | null;
  streams: StreamInfo[];
}

// Sin datos del fichero: todo se recodifica, salvo en mkv, que copia igual.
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
  nvenc = false,
): string[] {
  const isAudio = formatKind(format) === 'audio';
  // El vídeo de un AVI no trae marcas de tiempo fiables: no se puede copiar, ni siquiera a mkv
  const isAvi = info.format === 'avi';
  const toH264 = format === 'mp4' || (format === 'mkv' && isAvi);
  const crop = toH264 && !allFit(info, 'video', isEvenSize) ? CROP_TO_EVEN : [];
  const h264 = nvenc ? NVENC_MP4 : VIDEO_ENCODE.mp4;
  const video = [...(toH264 ? h264 : (VIDEO_ENCODE[format] ?? [])), ...crop];
  let codecs: string[];
  if (format === 'mkv') {
    // mkv no admite mov_text, el subtítulo propio de mp4
    const movText = info.streams.some((s) => s.codec === 'mov_text');
    codecs = ['-c', 'copy', ...(isAvi ? video : []), ...(movText ? ['-c:s', 'srt'] : [])];
  } else {
    const copyAudio = allFit(info, 'audio', (s) => COPY_AUDIO[format]?.includes(s.codec) ?? false);
    const copyVideo = !isAudio && !isAvi && allFit(info, 'video', (s) => COPY_VIDEO[format](s));
    codecs = [
      ...(isAudio ? [] : copyVideo ? ['-c:v', 'copy'] : video),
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

export function conversionOutputName(
  originalName: string,
  format: string,
  dir: string,
  isTaken?: (name: string) => boolean,
): string {
  const base = path.basename(originalName, path.extname(originalName));
  return uniqueFilename(dir, base, `.${format}`, isTaken);
}

export function isSameFormat(originalName: string, format: string): boolean {
  return path.extname(originalName).toLowerCase() === `.${format}`;
}

export const CONVERT_FORMATS = FORMATS.map((f) => f.value);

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

// Salida de `ffmpeg -i`: solo cuentan las líneas con su sangrado exacto, los metadatos van más adentro.
export function parseProbe(stderr: string): MediaInfo {
  // sin la bandera m: con ella ^ también casaría tras un U+2028 escrito en los metadatos
  const lines = stderr.split(/\r?\n/);
  const find = (re: RegExp) => lines.map((line) => re.exec(line)).find((match) => match !== null);
  const format = find(/^Input #0, (\S+), from '/)?.[1];
  if (!format) return NO_INFO;
  const time = find(/^ {2}Duration: (\d+):(\d+):(\d+\.\d+),/);
  const duration = time ? Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3]) : 0;
  const streams = lines.flatMap((line): StreamInfo[] => {
    const stream =
      /^ {2}Stream #0:\d+.*?: (Video|Audio|Subtitle|Data|Attachment|Unknown): (.*)/.exec(line);
    if (!stream) return [];
    const type = stream[1].toLowerCase();
    // sin los paréntesis (perfil, etiqueta, color) quedan códec, píxel y medidas separados por comas
    const [head, ...parts] = stream[2].replace(/\([^()]*\)/g, '').split(', ');
    const name = head.trim().split(' ')[0];
    const codec = name === 'none' ? '' : name;
    if (type !== 'video') return [{ type, codec, pixFmt: null }];
    const pixFmt = /^[a-z]\w*$/.test(parts[0] ?? '') && parts[0] !== 'none' ? parts[0] : null;
    const size = parts.map((part) => /^(\d+)x(\d+)\b/.exec(part)).find((match) => match !== null);
    return [
      { type, codec, pixFmt, width: size && Number(size[1]), height: size && Number(size[2]) },
    ];
  });
  return { duration: duration > 0 ? duration : null, format, streams };
}

// Nunca rechaza: sin datos se convierte igual. Sin salida, ffmpeg acaba siempre con error.
export function probeMedia(input: string): Promise<MediaInfo> {
  return new Promise((resolve) => {
    const proc = spawn('ffmpeg', ['-hide_banner', '-nostdin', '-i', input], { windowsHide: true });
    // se decodifica al final para no partir un carácter entre dos trozos
    const chunks: Buffer[] = [];
    proc.stderr.on('data', (chunk: Buffer) => chunks.push(chunk));
    proc.on('error', () => resolve(NO_INFO));
    proc.on('close', () => resolve(parseProbe(Buffer.concat(chunks).toString())));
  });
}

// Si hay que recodificar el vídeo a H.264 se prueba la tarjeta y, si falla por lo que sea, x264.
// El fallo no se recuerda: puede deberse al fichero, y sin tarjeta se detecta en décimas de segundo.
export async function convertFile(
  input: string,
  output: string,
  format: string,
  info: MediaInfo,
  onProgress?: (seconds: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  const software = buildConvertArgs(input, output, format, info);
  const hardware = buildConvertArgs(input, output, format, info, true);
  // Si la salida ya existe no se prueba la tarjeta: con -n el reintento fallaría igual.
  if (!hardware.includes('h264_nvenc') || fs.existsSync(output)) {
    return runFfmpeg(software, output, onProgress, signal);
  }
  let reached = 0;
  try {
    await runFfmpeg(
      hardware,
      output,
      (seconds) => {
        reached = seconds;
        onProgress?.(seconds);
      },
      signal,
    );
  } catch (err) {
    if (err instanceof CancelledError || err instanceof MissingAudioError) throw err;
    console.error('NVENC no ha podido convertir, se reintenta con x264');
    // el reintento empieza de cero: se calla hasta pasar lo ya avisado para que la barra no retroceda
    await runFfmpeg(
      software,
      output,
      (seconds) => {
        if (seconds > reached) onProgress?.(seconds);
      },
      signal,
    );
  }
}

function runFfmpeg(
  args: string[],
  output: string,
  onProgress?: (seconds: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new CancelledError());
    // Solo se borra lo que escriba esta ejecución: con -n lo que ya estaba sigue intacto
    const existed = fs.existsSync(output);
    const proc = spawn('ffmpeg', args, { windowsHide: true });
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
      if ((aborted || code !== 0) && !existed) {
        try {
          fs.rmSync(output, { force: true });
        } catch {
          // best effort
        }
      }
      if (aborted) return reject(new CancelledError());
      if (code === 0) return resolve();
      console.error(`ffmpeg terminó con código ${code}:
${stderr}`);
      if (isMissingAudioError(stderr)) return reject(new MissingAudioError());
      reject(new Error('No se pudo convertir el fichero'));
    });
  });
}
