import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { listLibraryFiles } from './library';

describe('listLibraryFiles', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'biblioteca-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('la biblioteca incluye los MP4 junto a los audios', () => {
    for (const name of ['cancion.mp3', 'video.mp4', 'notas.txt', 'video.f137.mp4.part']) {
      fs.writeFileSync(path.join(dir, name), 'x');
    }

    const files = listLibraryFiles(dir);

    expect(files.map((f) => f.filename).sort()).toEqual(['cancion.mp3', 'video.mp4']);
    expect(files.find((f) => f.filename === 'video.mp4')?.format).toBe('MP4');
  });

  it('la biblioteca incluye los WebM y MKV', () => {
    for (const name of ['clip.webm', 'pelicula.mkv', 'clip.f248.webm.part']) {
      fs.writeFileSync(path.join(dir, name), 'x');
    }

    const files = listLibraryFiles(dir);

    expect(files.map((f) => f.filename).sort()).toEqual(['clip.webm', 'pelicula.mkv']);
    expect(files.find((f) => f.filename === 'clip.webm')?.format).toBe('WEBM');
    expect(files.find((f) => f.filename === 'pelicula.mkv')?.format).toBe('MKV');
  });
});
