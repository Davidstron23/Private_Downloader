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
};

// -vn descarta vídeo y carátulas; -n nunca sobrescribe.
export function buildConvertArgs(input: string, output: string, format: string): string[] {
  return ['-n', '-i', input, '-vn', ...CODEC_OPTIONS[format], output];
}

const INPUT_EXTENSIONS = ['.mp3', '.wav', '.flac', '.m4a', '.ogg', '.opus', '.aac', '.wma'];

export function isConvertibleAudio(filename: string): boolean {
  return INPUT_EXTENSIONS.includes(path.extname(filename).toLowerCase());
}

// En SUPPORTED_FORMATS la extensión de ogg es 'vorbis' (cosa de yt-dlp): aquí va la real.
const OUTPUT_EXTENSIONS: Record<string, string> = {
  mp3: '.mp3',
  ogg: '.ogg',
  opus: '.opus',
  m4a: '.m4a',
  flac: '.flac',
  wav: '.wav',
};

export function conversionOutputName(originalName: string, format: string, dir: string): string {
  const base = path.basename(originalName, path.extname(originalName));
  return uniqueFilename(dir, base, OUTPUT_EXTENSIONS[format]);
}

export function isSameFormat(originalName: string, format: string): boolean {
  return path.extname(originalName).toLowerCase() === OUTPUT_EXTENSIONS[format];
}

export const CONVERT_FORMATS = Object.keys(OUTPUT_EXTENSIONS);

export function convertAudio(input: string, output: string, format: string): Promise<void> {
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
      reject(new Error('No se pudo convertir el fichero'));
    });
  });
}
