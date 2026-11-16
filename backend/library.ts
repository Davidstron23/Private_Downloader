import path from 'path';
import fs from 'fs';

export interface FileInfo {
  filename: string;
  format: string;
  size: number;
  sizeFormatted: string;
  createdAt: Date;
}

const LIBRARY_EXTENSIONS = [
  '.mp3',
  '.ogg',
  '.opus',
  '.m4a',
  '.wav',
  '.flac',
  '.mp4',
  '.webm',
  '.mkv',
];

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export function listLibraryFiles(dir: string): FileInfo[] {
  return fs
    .readdirSync(dir)
    .filter((f: string) => LIBRARY_EXTENSIONS.includes(path.extname(f).toLowerCase()))
    .map((f: string) => {
      const stats = fs.statSync(path.join(dir, f));
      return {
        filename: f,
        format: path.extname(f).replace('.', '').toUpperCase(),
        size: stats.size,
        sizeFormatted: formatBytes(stats.size),
        createdAt: stats.birthtime,
      };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
