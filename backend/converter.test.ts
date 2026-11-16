import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  buildConvertArgs,
  conversionOutputName,
  formatKind,
  inputKind,
  isSameFormat,
  canConvert,
  outputSubdir,
  isMissingAudioError,
} from './converter';

describe('canConvert', () => {
  it('permite audio a audio, vídeo a vídeo y vídeo a audio, pero no audio a vídeo', () => {
    expect(canConvert('audio', 'audio')).toBe(true);
    expect(canConvert('video', 'video')).toBe(true);
    expect(canConvert('video', 'audio')).toBe(true);
    expect(canConvert('audio', 'video')).toBe(false);
  });
});

describe('outputSubdir', () => {
  it('depende del tipo del formato de salida', () => {
    expect(outputSubdir('mp3')).toBe('Converted/Audio');
    expect(outputSubdir('flac')).toBe('Converted/Audio');
    expect(outputSubdir('mp4')).toBe('Converted/Video');
    expect(outputSubdir('mkv')).toBe('Converted/Video');
  });
});

describe('isMissingAudioError', () => {
  it('detecta que el vídeo no tiene pista de audio', () => {
    expect(isMissingAudioError('Output file #0 does not contain any stream')).toBe(true);
    expect(isMissingAudioError('Output file does not contain any stream')).toBe(true);
  });

  it('es false para otros errores', () => {
    expect(isMissingAudioError('Invalid data found when processing input')).toBe(false);
    expect(isMissingAudioError('')).toBe(false);
  });
});

describe('buildConvertArgs (vídeo a audio)', () => {
  it('añade -vn al extraer el audio de un vídeo', () => {
    expect(buildConvertArgs('in.mp4', 'out.mp3', 'mp3')).toContain('-vn');
  });
});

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

describe('buildConvertArgs (vídeo)', () => {
  it('mp4 usa x264 y aac con faststart y sin -vn', () => {
    const args = buildConvertArgs('in.mkv', 'out.mp4', 'mp4');
    expect(args).not.toContain('-vn');
    expect(args).toContain('libx264');
    expect(args).toContain('aac');
    expect(args).toContain('+faststart');
    expect(args.slice(0, 3)).toEqual(['-n', '-i', 'in.mkv']);
    expect(args[args.length - 1]).toBe('out.mp4');
  });

  it('webm usa VP9 y opus', () => {
    const args = buildConvertArgs('in.mp4', 'out.webm', 'webm');
    expect(args).not.toContain('-vn');
    expect(args).toContain('libvpx-vp9');
    expect(args).toContain('libopus');
  });

  it('mkv copia los flujos sin recodificar', () => {
    const args = buildConvertArgs('in.mp4', 'out.mkv', 'mkv');
    expect(args).not.toContain('-vn');
    expect(args.slice(args.indexOf('-c'), args.indexOf('-c') + 2)).toEqual(['-c', 'copy']);
  });
});

describe('inputKind', () => {
  it('distingue audio y vídeo sin importar mayúsculas', () => {
    for (const name of ['a.mp3', 'a.WAV', 'a.flac', 'a.m4a', 'a.ogg', 'a.opus', 'a.aac', 'a.Wma']) {
      expect(inputKind(name), name).toBe('audio');
    }
    for (const name of ['a.mp4', 'a.WEBM', 'a.mkv', 'a.mov', 'a.avi', 'a.m4v', 'a.wmv', 'a.Flv']) {
      expect(inputKind(name), name).toBe('video');
    }
  });

  it('devuelve null para lo demás', () => {
    for (const name of ['a.txt', 'a.exe', 'mp3', 'mp4']) {
      expect(inputKind(name), name).toBeNull();
    }
  });
});

describe('formatKind', () => {
  it('clasifica los formatos de salida', () => {
    expect(formatKind('mp3')).toBe('audio');
    expect(formatKind('wav')).toBe('audio');
    expect(formatKind('mp4')).toBe('video');
    expect(formatKind('webm')).toBe('video');
    expect(formatKind('mkv')).toBe('video');
    expect(formatKind('xyz')).toBeUndefined();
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

  it('funciona con formatos de vídeo', () => {
    expect(conversionOutputName('Clip.mov', 'mp4', dir)).toBe('Clip.mp4');
    fs.writeFileSync(path.join(dir, 'Clip.mp4'), 'x');
    expect(conversionOutputName('Clip.mov', 'mp4', dir)).toBe('Clip (2).mp4');
  });
});

describe('isSameFormat', () => {
  it('es true cuando la extensión de entrada ya es la del destino', () => {
    expect(isSameFormat('a.MP3', 'mp3')).toBe(true);
    expect(isSameFormat('a.ogg', 'ogg')).toBe(true);
    expect(isSameFormat('a.wav', 'mp3')).toBe(false);
    expect(isSameFormat('a.MP4', 'mp4')).toBe(true);
    expect(isSameFormat('a.mkv', 'mp4')).toBe(false);
  });
});
