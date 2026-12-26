import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  deleteLibraryFiles,
  isValidPathList,
  listLibraryFiles,
  migrateRootFiles,
  resolveLibraryPath,
} from './library';
import { formatBytes } from '../shared/size';

function write(dir: string, rel: string): void {
  const full = path.join(dir, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, 'x');
}

// La fecha de creación tiene poca resolución: esperamos un poco entre ficheros.
function pause(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

describe('listLibraryFiles', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'biblioteca-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('la biblioteca incluye los MP4 junto a los audios', () => {
    for (const name of ['Audio/cancion.mp3', 'Video/video.mp4', 'Audio/notas.txt']) {
      write(dir, name);
    }
    write(dir, 'Video/video.f137.mp4.part');

    const files = listLibraryFiles(dir);

    expect(files.map((f) => f.filename).sort()).toEqual(['cancion.mp3', 'video.mp4']);
    expect(files.find((f) => f.filename === 'video.mp4')?.format).toBe('MP4');
  });

  it('la biblioteca incluye los WebM y MKV', () => {
    for (const name of ['Video/clip.webm', 'Video/pelicula.mkv', 'Video/clip.f248.webm.part']) {
      write(dir, name);
    }

    const files = listLibraryFiles(dir);

    expect(files.map((f) => f.filename).sort()).toEqual(['clip.webm', 'pelicula.mkv']);
    expect(files.find((f) => f.filename === 'clip.webm')?.format).toBe('WEBM');
    expect(files.find((f) => f.filename === 'pelicula.mkv')?.format).toBe('MKV');
  });

  it('lista los ficheros de Audio y Video con su ruta relativa y su tipo', () => {
    write(dir, 'Audio/x.mp3');
    write(dir, 'Video/y.mp4');

    const files = listLibraryFiles(dir);

    const audio = files.find((f) => f.filename === 'x.mp3');
    const video = files.find((f) => f.filename === 'y.mp4');
    expect(audio?.path).toBe('Audio/x.mp3');
    expect(audio?.kind).toBe('audio');
    expect(video?.path).toBe('Video/y.mp4');
    expect(video?.kind).toBe('video');
    expect(audio?.source).toBe('download');
    expect(video?.source).toBe('download');
  });

  it('lista también las conversiones con su origen', () => {
    write(dir, 'Converted/Audio/x.mp3');
    write(dir, 'Converted/Video/y.mp4');

    const files = listLibraryFiles(dir);

    const audio = files.find((f) => f.filename === 'x.mp3');
    const video = files.find((f) => f.filename === 'y.mp4');
    expect(audio).toMatchObject({
      path: 'Converted/Audio/x.mp3',
      kind: 'audio',
      source: 'conversion',
    });
    expect(video).toMatchObject({
      path: 'Converted/Video/y.mp4',
      kind: 'video',
      source: 'conversion',
    });
  });

  it('ordena los ficheros de los más nuevos a los más antiguos entre carpetas', () => {
    write(dir, 'Audio/viejo.mp3');
    pause(50);
    write(dir, 'Audio/medio.mp3');
    pause(50);
    write(dir, 'Video/nuevo.mp4');

    const files = listLibraryFiles(dir);

    expect(files.map((f) => f.filename)).toEqual(['nuevo.mp4', 'medio.mp3', 'viejo.mp3']);
  });

  it('omite el fichero que desaparece entre listar y leer sus datos', () => {
    write(dir, 'Audio/queda.mp3');
    write(dir, 'Audio/borrado.mp3');
    const statSync = fs.statSync;
    const spy = vi.spyOn(fs, 'statSync').mockImplementation(((file: string) => {
      if (file.endsWith('borrado.mp3')) throw Object.assign(new Error(), { code: 'ENOENT' });
      return statSync(file);
    }) as typeof fs.statSync);

    const files = listLibraryFiles(dir);
    spy.mockRestore();

    expect(files.map((f) => f.filename)).toEqual(['queda.mp3']);
  });

  it('no falla si las carpetas Audio o Video no existen', () => {
    expect(listLibraryFiles(dir)).toEqual([]);

    write(dir, 'Audio/x.mp3');
    expect(listLibraryFiles(dir).map((f) => f.path)).toEqual(['Audio/x.mp3']);
  });
});

describe('resolveLibraryPath', () => {
  const dir = path.join(os.tmpdir(), 'biblioteca-ruta');

  it('devuelve la ruta absoluta de un fichero dentro de la biblioteca', () => {
    expect(resolveLibraryPath(dir, 'Audio/x.mp3')).toBe(path.join(dir, 'Audio', 'x.mp3'));
  });

  it('rechaza las rutas que salen de la biblioteca', () => {
    const rutas = [
      '../x',
      'Audio/../../x',
      `../${path.basename(dir)}-otra/x`,
      path.resolve(os.tmpdir(), 'x.mp3'),
    ];
    for (const ruta of rutas) {
      expect(resolveLibraryPath(dir, ruta), ruta).toBeNull();
    }
  });
});

describe('migrateRootFiles', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'migracion-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('mueve los ficheros sueltos a Audio o Video según su extensión', () => {
    for (const name of ['a.mp3', 'b.flac', 'c.mp4', 'd.webm', 'e.mkv']) {
      fs.writeFileSync(path.join(dir, name), 'x');
    }

    const moved = migrateRootFiles(dir);

    expect(moved).toBe(5);
    expect(fs.readdirSync(path.join(dir, 'Audio')).sort()).toEqual(['a.mp3', 'b.flac']);
    expect(fs.readdirSync(path.join(dir, 'Video')).sort()).toEqual(['c.mp4', 'd.webm', 'e.mkv']);
    expect(fs.existsSync(path.join(dir, 'a.mp3'))).toBe(false);
  });

  it('deja intactos los ficheros que no son de la biblioteca', () => {
    fs.writeFileSync(path.join(dir, 'video.f137.mp4.part'), 'x');
    fs.writeFileSync(path.join(dir, 'lista.csv'), 'x');

    expect(migrateRootFiles(dir)).toBe(0);
    expect(fs.readdirSync(dir).sort()).toEqual(['lista.csv', 'video.f137.mp4.part']);
  });

  it('no sobrescribe un fichero que ya existe en la carpeta de destino', () => {
    fs.mkdirSync(path.join(dir, 'Audio'));
    fs.writeFileSync(path.join(dir, 'Audio', 'a.mp3'), 'viejo');
    fs.writeFileSync(path.join(dir, 'a.mp3'), 'nuevo');

    expect(migrateRootFiles(dir)).toBe(1);
    expect(fs.readFileSync(path.join(dir, 'Audio', 'a.mp3'), 'utf8')).toBe('viejo');
    expect(fs.readFileSync(path.join(dir, 'Audio', 'a (2).mp3'), 'utf8')).toBe('nuevo');
  });
});

describe('deleteLibraryFiles', () => {
  let dir: string;
  let outside: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'borrado-'));
    outside = fs.mkdtempSync(path.join(os.tmpdir(), 'borrado-fuera-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  });

  it('borra varios ficheros y devuelve sus rutas', () => {
    write(dir, 'Audio/a.mp3');
    write(dir, 'Video/b.mp4');

    const result = deleteLibraryFiles(dir, ['Audio/a.mp3', 'Video/b.mp4']);

    expect(result).toEqual({ deleted: ['Audio/a.mp3', 'Video/b.mp4'], failed: [] });
    expect(fs.existsSync(path.join(dir, 'Audio', 'a.mp3'))).toBe(false);
    expect(fs.existsSync(path.join(dir, 'Video', 'b.mp4'))).toBe(false);
  });

  it('un fichero que no existe va a failed y los demás se borran igualmente', () => {
    write(dir, 'Audio/a.mp3');

    const result = deleteLibraryFiles(dir, ['Audio/falta.mp3', 'Audio/a.mp3']);

    expect(result.deleted).toEqual(['Audio/a.mp3']);
    expect(result.failed).toEqual([{ path: 'Audio/falta.mp3', error: 'File not found' }]);
    expect(fs.existsSync(path.join(dir, 'Audio', 'a.mp3'))).toBe(false);
  });

  it('rechaza rutas fuera de la biblioteca sin tocar el disco', () => {
    const fuera = path.join(outside, 'secreto.mp3');
    fs.writeFileSync(fuera, 'x');

    const result = deleteLibraryFiles(dir, [`../${path.basename(outside)}/secreto.mp3`, fuera]);

    expect(result.deleted).toEqual([]);
    expect(result.failed.map((f) => f.error)).toEqual(['Access denied', 'Access denied']);
    expect(fs.existsSync(fuera)).toBe(true);
  });

  it('rechaza las extensiones que no son de la biblioteca', () => {
    write(dir, 'Audio/notas.txt');

    const result = deleteLibraryFiles(dir, ['Audio/notas.txt']);

    expect(result.deleted).toEqual([]);
    expect(result.failed).toEqual([{ path: 'Audio/notas.txt', error: 'Access denied' }]);
    expect(fs.existsSync(path.join(dir, 'Audio', 'notas.txt'))).toBe(true);
  });

  it('una ruta repetida se procesa una sola vez', () => {
    write(dir, 'Audio/a.mp3');

    const result = deleteLibraryFiles(dir, ['Audio/a.mp3', 'Audio/a.mp3']);

    expect(result).toEqual({ deleted: ['Audio/a.mp3'], failed: [] });
  });
});

describe('isValidPathList', () => {
  it('acepta un array de cadenas no vacías', () => {
    expect(isValidPathList(['Audio/a.mp3', 'Video/b.mp4'])).toBe(true);
  });

  it('rechaza un array vacío', () => {
    expect(isValidPathList([])).toBe(false);
  });

  it('rechaza más de 1000 rutas pero acepta exactamente 1000', () => {
    expect(isValidPathList(Array(1000).fill('a.mp3'))).toBe(true);
    expect(isValidPathList(Array(1001).fill('a.mp3'))).toBe(false);
  });

  it('rechaza lo que no es un array', () => {
    expect(isValidPathList('Audio/a.mp3')).toBe(false);
    expect(isValidPathList(undefined)).toBe(false);
    expect(isValidPathList({ length: 1 })).toBe(false);
  });

  it('rechaza elementos que no son cadenas o están vacíos', () => {
    expect(isValidPathList(['a.mp3', 5])).toBe(false);
    expect(isValidPathList(['a.mp3', ''])).toBe(false);
  });
});

describe('formatBytes', () => {
  it('usa B para tamaños pequeños', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1)).toBe('1 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1023)).toBe('1023 B');
  });

  it('pasa a KB, MB y GB con hasta dos decimales', () => {
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(1536)).toBe('1,5 KB');
    expect(formatBytes(1024 * 1024)).toBe('1 MB');
    expect(formatBytes(5.25 * 1024 * 1024)).toBe('5,25 MB');
    expect(formatBytes(1024 ** 3)).toBe('1 GB');
  });

  it('no se sale de la última unidad', () => {
    expect(formatBytes(1024 ** 4)).toBe('1024 GB');
  });
});
