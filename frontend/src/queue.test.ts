import { describe, expect, it } from 'vitest';
import { markCancelled } from './queue';
import type { DownloadItem } from './hooks/useSocket';

const item = (phase: DownloadItem['phase']): DownloadItem => ({ url: phase, phase, percent: 40 });

describe('markCancelled', () => {
  it('pasa a cancelado lo que estaba en curso o en espera', () => {
    const items = new Map<string, DownloadItem>(
      (['pending', 'starting', 'downloading', 'converting'] as const).map((p) => [p, item(p)]),
    );
    for (const value of markCancelled(items).values()) expect(value.phase).toBe('cancelled');
  });

  it('deja intactos los completados, con error o no válidos', () => {
    const items = new Map<string, DownloadItem>(
      (['complete', 'error', 'invalid'] as const).map((p) => [p, item(p)]),
    );
    const result = markCancelled(items);
    for (const [key, value] of result) expect(value).toBe(items.get(key));
  });

  it('devuelve un Map nuevo sin modificar el original', () => {
    const items = new Map<string, DownloadItem>([['a', item('downloading')]]);
    const result = markCancelled(items);
    expect(result).not.toBe(items);
    expect(items.get('a')?.phase).toBe('downloading');
  });
});
