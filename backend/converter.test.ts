import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  buildConvertArgs,
  conversionOutputName,
  isConvertibleAudio,
  isSameFormat,
} from './converter';

describe('buildConvertArgs', () => {
  it('convierte a MP3 sin vídeo y con la salida al final', () => {
    const args = buildConvertArgs('in.wav', 'out.mp3', 'mp3');

    expect(args.slice(args.indexOf('-i'), args.indexOf('-i') + 2)).toEqual(['-i', 'in.wav']);
    expect(args).toContain('-vn');
    expect(args.slice(args.indexOf('-c:a'), args.indexOf('-c:a') + 2)).toEqual([
      '-c:a',
      'libmp3lame',
    ]);
    expect(args.slice(args.indexOf('-q:a'), args.indexOf('-q:a') + 2)).toEqual(['-q:a', '0']);
    expect(args).toContain('-n');
    expect(args).not.toContain('-y');
    expect(args[args.length - 1]).toBe('out.mp3');
  });
});

describe('buildConvertArgs (códecs)', () => {
  it('cada formato usa su códec y su calidad', () => {
    const esperado: Record<string, string[]> = {
      ogg: ['-c:a', 'libvorbis', '-q:a', '6'],
      opus: ['-c:a', 'libopus', '-b:a', '192k'],
      m4a: ['-c:a', 'aac', '-b:a', '256k'],
      flac: ['-c:a', 'flac'],
      wav: ['-c:a', 'pcm_s16le'],
    };
    for (const [format, opciones] of Object.entries(esperado)) {
      const args = buildConvertArgs('in.mp3', 'out', format);
      const inicio = args.indexOf('-c:a');
      expect(args.slice(inicio, inicio + opciones.length), format).toEqual(opciones);
      expect(args[args.length - 1]).toBe('out');
    }
  });
});

describe('isConvertibleAudio', () => {
  it('acepta los audios conocidos sin importar mayúsculas y rechaza el resto', () => {
    for (const name of ['a.mp3', 'a.WAV', 'a.flac', 'a.m4a', 'a.ogg', 'a.opus', 'a.aac', 'a.Wma']) {
      expect(isConvertibleAudio(name), name).toBe(true);
    }
    for (const name of ['a.txt', 'a.exe', 'a.mp4', 'mp3']) {
      expect(isConvertibleAudio(name), name).toBe(false);
    }
  });
});

describe('conversionOutputName', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'conversion-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('cambia la extensión y añade (2) si el nombre ya existe', () => {
    expect(conversionOutputName('Mi canción.wav', 'mp3', dir)).toBe('Mi canción.mp3');

    fs.writeFileSync(path.join(dir, 'Mi canción.mp3'), 'x');
    expect(conversionOutputName('Mi canción.wav', 'mp3', dir)).toBe('Mi canción (2).mp3');
  });

  it('usa .ogg para el formato ogg', () => {
    expect(conversionOutputName('a.mp3', 'ogg', dir)).toBe('a.ogg');
  });
});

describe('isSameFormat', () => {
  it('es true cuando la extensión de entrada ya es la del destino', () => {
    expect(isSameFormat('a.MP3', 'mp3')).toBe(true);
    expect(isSameFormat('a.ogg', 'ogg')).toBe(true);
    expect(isSameFormat('a.wav', 'mp3')).toBe(false);
  });
});
