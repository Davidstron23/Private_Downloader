import path from 'path';
import fs from 'fs';
import { uniqueFilename } from './filename';
import { FORMATS } from '../shared/formats';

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

export const LIBRARY_EXTENSIONS = FORMATS.map((f) => `.${f.value}`);

export function formatBytes(bytes: number): string {
  if (!(bytes > 0)) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  const value = parseFloat((bytes / Math.pow(k, i)).toFixed(2));
  return `${String(value).replace('.', ',')} ${sizes[i]}`;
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
    // path.join por fichero cuesta: `f` es un nombre suelto y no hay nada que normalizar
    const prefix = folderPath + path.sep;

    for (const f of fs.readdirSync(folderPath)) {
      const ext = path.extname(f);
      if (!LIBRARY_EXTENSIONS.includes(ext.toLowerCase())) continue;
      let stats: fs.Stats;
      try {
        stats = fs.statSync(prefix + f);
      } catch {
        continue; // borrado o renombrado entre listar y leer
      }
      files.push({
        filename: f,
        format: ext.slice(1).toUpperCase(),
        size: stats.size,
        sizeFormatted: formatBytes(stats.size),
        createdAt: stats.birthtime,
        path: `${folder}/${f}`,
        kind,
        source,
      });
    }
  }

  return files.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export function resolveLibraryPath(dir: string, relPath: string): string | null {
  if (!relPath || path.isAbsolute(relPath)) return null;

  const resolved = path.resolve(dir, relPath);
  const rel = path.relative(path.resolve(dir), resolved);
  if (!rel || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) return null;

  return resolved;
}

export interface BulkDeleteResult {
  deleted: string[];
  failed: { path: string; error: string }[];
}

export const MAX_BULK_PATHS = 1000;

// Valida el cuerpo del borrado múltiple: array de 1 a 1000 cadenas no vacías.
export function isValidPathList(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= MAX_BULK_PATHS &&
    value.every((p) => typeof p === 'string' && p !== '')
  );
}

// Borra varios ficheros de la biblioteca. Nunca se detiene en el primer error.
export function deleteLibraryFiles(dir: string, relPaths: string[]): BulkDeleteResult {
  const result: BulkDeleteResult = { deleted: [], failed: [] };

  for (const relPath of new Set(relPaths)) {
    const filepath = resolveLibraryPath(dir, relPath);
    if (!filepath || !LIBRARY_EXTENSIONS.includes(path.extname(filepath).toLowerCase())) {
      result.failed.push({ path: relPath, error: 'Access denied' });
      continue;
    }

    if (!fs.existsSync(filepath) || !fs.statSync(filepath).isFile()) {
      result.failed.push({ path: relPath, error: 'File not found' });
      continue;
    }

    try {
      fs.unlinkSync(filepath);
      result.deleted.push(relPath);
    } catch {
      result.failed.push({ path: relPath, error: 'Failed to delete file' });
    }
  }

  return result;
}

const VIDEO_EXTENSIONS = FORMATS.filter((f) => f.kind === 'video').map((f) => `.${f.value}`);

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
