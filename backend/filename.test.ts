import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { cleanTitle, stripYoutubeId, uniqueFilename } from './filename';

describe('cleanTitle', () => {
  it('quita "(Official Video)" y "[Official Music Video]" sin importar mayúsculas', () => {
    expect(cleanTitle('Artista - Canción (official video)')).toBe('Artista - Canción');
    expect(cleanTitle('Artista - Canción [Official Music Video]')).toBe('Artista - Canción');
    expect(cleanTitle('Artista - Canción (OFFICIAL HD VIDEO)')).toBe('Artista - Canción');
  });

  it('quita las etiquetas en castellano', () => {
    for (const tag of ['(Video Oficial)', '(Vídeo Oficial)', '(Audio Oficial)', '(Letra)']) {
      expect(cleanTitle(`Artista - Canción ${tag}`)).toBe('Artista - Canción');
    }
  });

  it('respeta los paréntesis informativos', () => {
    for (const title of [
      'Canción (feat. Otro)',
      'Canción (Live)',
      'Canción (Remix)',
      'Canción (Acoustic)',
    ]) {
      expect(cleanTitle(title)).toBe(title);
    }
  });

  it('no deja espacios dobles ni separadores colgando', () => {
    expect(cleanTitle('Artista - (Official Audio)')).toBe('Artista');
    expect(cleanTitle('Canción  (Lyrics)  ')).toBe('Canción');
    expect(cleanTitle('Artista | [Official Video]')).toBe('Artista');
    expect(cleanTitle('Artista – (Letra)')).toBe('Artista');
    expect(cleanTitle('Artista (Official Video) (feat. Otro)')).toBe('Artista (feat. Otro)');
    expect(cleanTitle('Artista  -  Canción')).toBe('Artista - Canción');
  });

  it('si el título entero es una etiqueta, devuelve el original', () => {
    expect(cleanTitle('(Official Video)')).toBe('(Official Video)');
    expect(cleanTitle('[Letra]')).toBe('[Letra]');
  });
});

describe('stripYoutubeId', () => {
  it('quita el " [ID]" del final y no toca los nombres sin ID', () => {
    expect(stripYoutubeId('Me at the zoo [jNQXAC9IVRw]')).toBe('Me at the zoo');
    expect(stripYoutubeId('Canción [a-B_c1D2e3F]')).toBe('Canción');
    expect(stripYoutubeId('Me at the zoo')).toBe('Me at the zoo');
    expect(stripYoutubeId('Song [Live]')).toBe('Song [Live]');
  });
});

describe('uniqueFilename', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nombres-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('devuelve el nombre tal cual si está libre', () => {
    expect(uniqueFilename(dir, 'Canción', '.mp3')).toBe('Canción.mp3');
  });

  it('añade " (2)" si el nombre ya existe', () => {
    fs.writeFileSync(path.join(dir, 'Canción.mp3'), 'x');

    expect(uniqueFilename(dir, 'Canción', '.mp3')).toBe('Canción (2).mp3');
  });

  it('sigue con " (3)" si " (2)" también está ocupado', () => {
    for (const name of ['Canción.mp3', 'Canción (2).mp3']) {
      fs.writeFileSync(path.join(dir, name), 'x');
    }

    expect(uniqueFilename(dir, 'Canción', '.mp3')).toBe('Canción (3).mp3');
  });
});
