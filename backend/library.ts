import path from 'path';
import fs from 'fs';
import { uniqueFilename } from './filename';

export interface FileInfo {
  filename: string;
  format: string;
  size: number;
  sizeFormatted: string;
  createdAt: Date;
  path: string;
  kind: 'audio' | 'video';
  source: 'download' | 'conversion';
}

export const LIBRARY_EXTENSIONS = [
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

const KIND_FOLDERS: {
  folder: string;
  kind: 'audio' | 'video';
  source: 'download' | 'conversion';
}[] = [
  { folder: 'Audio', kind: 'audio', source: 'download' },
  { folder: 'Video', kind: 'video', source: 'download' },
  { folder: 'Converted/Audio', kind: 'audio', source: 'conversion' },
  { folder: 'Converted/Video', kind: 'video', source: 'conversion' },
];

export function listLibraryFiles(dir: string): FileInfo[] {
  const files: FileInfo[] = [];

  for (const { folder, kind, source } of KIND_FOLDERS) {
    const folderPath = path.join(dir, folder);
    if (!fs.existsSync(folderPath)) continue;

    for (const f of fs.readdirSync(folderPath)) {
      if (!LIBRARY_EXTENSIONS.includes(path.extname(f).toLowerCase())) continue;
      const stats = fs.statSync(path.join(folderPath, f));
      files.push({
        filename: f,
        format: path.extname(f).replace('.', '').toUpperCase(),
        size: stats.size,
        sizeFormatted: formatBytes(stats.size),
        createdAt: stats.birthtime,
        path: `${folder}/${f}`,
        kind,
        source,
      });
    }
  }

  return files.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function resolveLibraryPath(dir: string, relPath: string): string | null {
  if (!relPath || path.isAbsolute(relPath)) return null;

  const resolved = path.resolve(dir, relPath);
  const rel = path.relative(path.resolve(dir), resolved);
  if (!rel || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) return null;

  return resolved;
}

const VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mkv'];

// Mueve a Audio/ o Video/ los ficheros de versiones antiguas que están sueltos en `dir`.
export function migrateRootFiles(dir: string): number {
  let moved = 0;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!LIBRARY_EXTENSIONS.includes(ext)) continue;

    const target = path.join(dir, VIDEO_EXTENSIONS.includes(ext) ? 'Video' : 'Audio');
    fs.mkdirSync(target, { recursive: true });

    const base = path.basename(entry.name, path.extname(entry.name));
    const newName = uniqueFilename(target, base, path.extname(entry.name));
    fs.renameSync(path.join(dir, entry.name), path.join(target, newName));
    moved++;
  }

  return moved;
}
