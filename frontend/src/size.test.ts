import { describe, it, expect } from 'vitest';
import { formatSize } from './size';

describe('formatSize', () => {
  it('usa B para tamaños pequeños', () => {
    expect(formatSize(0)).toBe('0 B');
    expect(formatSize(1)).toBe('1 B');
    expect(formatSize(512)).toBe('512 B');
  });

  it('pasa a KB, MB y GB con hasta dos decimales', () => {
    expect(formatSize(1024)).toBe('1 KB');
    expect(formatSize(1536)).toBe('1,5 KB');
    expect(formatSize(5.25 * 1024 * 1024)).toBe('5,25 MB');
    expect(formatSize(1024 ** 3)).toBe('1 GB');
  });

  it('no se sale de la última unidad', () => {
    expect(formatSize(1024 ** 4)).toBe('1024 GB');
  });
});
