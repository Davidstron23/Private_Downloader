import { describe, it, expect } from 'vitest';
import { formatsOfKind, kindOf, defaultFormat } from './formats';

describe('formatsOfKind', () => {
  it('devuelve solo los formatos de audio cuando el tipo es audio', () => {
    const values = formatsOfKind('audio').map((f) => f.value);
    expect(values).toEqual(['mp3', 'ogg', 'opus', 'm4a', 'flac', 'wav']);
  });
});

describe('formatsOfKind (vídeo)', () => {
  it('devuelve solo los formatos de vídeo cuando el tipo es vídeo', () => {
    const values = formatsOfKind('video').map((f) => f.value);
    expect(values).toEqual(['mp4', 'webm', 'mkv']);
  });
});

describe('kindOf', () => {
  it('distingue si un formato es de audio o de vídeo', () => {
    expect(kindOf('mkv')).toBe('video');
    expect(kindOf('mp3')).toBe('audio');
  });
});

describe('defaultFormat', () => {
  it('propone mp3 para audio y mp4 para vídeo', () => {
    expect(defaultFormat('audio')).toBe('mp3');
    expect(defaultFormat('video')).toBe('mp4');
  });
});
