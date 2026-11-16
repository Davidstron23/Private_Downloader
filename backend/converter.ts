import { spawn } from 'child_process';
import path from 'path';
import { uniqueFilename } from './filename';

const CODEC_OPTIONS: Record<string, string[]> = {
  mp3: ['-c:a', 'libmp3lame', '-q:a', '0'],
  ogg: ['-c:a', 'libvorbis', '-q:a', '6'],
  opus: ['-c:a', 'libopus', '-b:a', '192k'],
  m4a: ['-c:a', 'aac', '-b:a', '256k'],
  flac: ['-c:a', 'flac'],
  wav: ['-c:a', 'pcm_s16le'],
  mp4: [
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    '20',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
  ],
  webm: [
    '-c:v',
    'libvpx-vp9',
    '-crf',
    '32',
    '-b:v',
    '0',
    '-deadline',
    'good',
    '-cpu-used',
    '4',
    '-row-mt',
    '1',
    '-c:a',
    'libopus',
    '-b:a',
    '160k',
  ],
  mkv: ['-c', 'copy'],
};

export type MediaKind = 'audio' | 'video';

const AUDIO_FORMATS = ['mp3', 'ogg', 'opus', 'm4a', 'flac', 'wav'];

export function formatKind(format: string): MediaKind | undefined {
  if (AUDIO_FORMATS.includes(format)) return 'audio';
  if (format in CODEC_OPTIONS) return 'video';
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

// -vn (solo en salidas de audio) descarta vídeo y carátulas; -n nunca sobrescribe.
export function buildConvertArgs(input: string, output: string, format: string): string[] {
  const noVideo = formatKind(format) === 'audio' ? ['-vn'] : [];
  return ['-n', '-i', input, ...noVideo, ...CODEC_OPTIONS[format], output];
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

export function convertFile(input: string, output: string, format: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', buildConvertArgs(input, output, format), { windowsHide: true });
    let stderr = '';
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-4000);
    });
    proc.on('error', (err) => {
      console.error('ffmpeg no se pudo ejecutar:', err.message);
      reject(new Error('No se pudo convertir el fichero'));
    });
    proc.on('close', (code) => {
      if (code === 0) return resolve();
      console.error(`ffmpeg terminó con código ${code}:
${stderr}`);
      if (isMissingAudioError(stderr)) return reject(new MissingAudioError());
      reject(new Error('No se pudo convertir el fichero'));
    });
  });
}
