import { describe, expect, it } from 'vitest';
import path from 'path';
import { killTreeCommand, partialFiles } from './cancel';

describe('killTreeCommand', () => {
  it('en Windows usa taskkill sobre todo el árbol', () => {
    expect(killTreeCommand('win32', 123)).toEqual({
      command: 'taskkill',
      args: ['/PID', '123', '/T', '/F'],
    });
  });

  it('fuera de Windows no hace falta comando', () => {
    expect(killTreeCommand('linux', 123)).toBeNull();
  });
});

describe('partialFiles', () => {
  const none = (): string[] => [];

  it('incluye el fichero, .part, .ytdl y la variante .temp', () => {
    const p = path.join('a', 'Song.mp4');
    expect(partialFiles([p], none)).toEqual([
      p,
      `${p}.part`,
      `${p}.ytdl`,
      path.join('a', 'Song.temp.mp4'),
    ]);
  });

  it('añade los fragmentos .part-Frag del listado y ignora el resto', () => {
    const p = path.join('a', 'Song.mp4');
    const result = partialFiles([p], () => [
      'Song.mp4.part-Frag3',
      'Song.mp4.part-Frag4.part',
      'Otra.mp4.part-Frag1',
      'Song.mp4.txt',
    ]);
    expect(result).toContain(path.join('a', 'Song.mp4.part-Frag3'));
    expect(result).toContain(path.join('a', 'Song.mp4.part-Frag4.part'));
    expect(result).not.toContain(path.join('a', 'Otra.mp4.part-Frag1'));
    expect(result).not.toContain(path.join('a', 'Song.mp4.txt'));
  });

  it('no repite rutas', () => {
    const p = path.join('a', 'Song.mp4');
    const result = partialFiles([p, p], none);
    expect(result).toHaveLength(new Set(result).size);
    expect(result).toHaveLength(4);
  });
});
