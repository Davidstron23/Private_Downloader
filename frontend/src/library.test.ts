import { describe, it, expect } from 'vitest';
import { normalize, filterLibrary, availableFormats } from './library';

const files = [
  { filename: 'Bad Bunny - Tití (Live).mp3', kind: 'audio' as const, format: 'mp3' },
  { filename: 'Canción del ñandú.flac', kind: 'audio' as const, format: 'flac' },
  { filename: 'Concierto en directo.mp4', kind: 'video' as const, format: 'mp4' },
  { filename: 'Bad Bunny entrevista.webm', kind: 'video' as const, format: 'webm' },
  { filename: 'Otra canción.mp3', kind: 'audio' as const, format: 'MP3' },
];

const none = { query: '', kind: 'all' as const, format: 'all' };

describe('normalize', () => {
  it('pasa a minúsculas y quita acentos', () => {
    expect(normalize('Canción')).toBe('cancion');
  });

  it('convierte la ñ en n', () => {
    expect(normalize('ñandú')).toBe('nandu');
  });
});

describe('filterLibrary', () => {
  it('sin filtros devuelve todo', () => {
    expect(filterLibrary(files, none)).toEqual(files);
  });

  it('busca sin distinguir mayúsculas ni acentos', () => {
    const res = filterLibrary(files, { ...none, query: 'CANCION' });
    expect(res.map((f) => f.filename)).toEqual(['Canción del ñandú.flac', 'Otra canción.mp3']);
    expect(filterLibrary(files, { ...none, query: 'nandu' })).toHaveLength(1);
  });

  it('busca varias palabras en cualquier orden', () => {
    const res = filterLibrary(files, { ...none, query: 'bad bunny live' });
    expect(res.map((f) => f.filename)).toEqual(['Bad Bunny - Tití (Live).mp3']);
    expect(filterLibrary(files, { ...none, query: 'live bunny' })).toHaveLength(1);
  });

  it('una búsqueda de solo espacios no filtra', () => {
    expect(filterLibrary(files, { ...none, query: '   ' })).toEqual(files);
  });

  it('filtra por tipo', () => {
    const res = filterLibrary(files, { ...none, kind: 'video' });
    expect(res.map((f) => f.format)).toEqual(['mp4', 'webm']);
  });

  it('filtra por formato sin distinguir mayúsculas', () => {
    const res = filterLibrary(files, { ...none, format: 'mp3' });
    expect(res).toHaveLength(2);
  });

  it('combina búsqueda, tipo y formato', () => {
    const res = filterLibrary(files, { query: 'bunny', kind: 'audio', format: 'mp3' });
    expect(res.map((f) => f.filename)).toEqual(['Bad Bunny - Tití (Live).mp3']);
  });

  it('conserva el orden original', () => {
    const res = filterLibrary(files, { ...none, query: 'bunny' });
    expect(res.map((f) => f.filename)).toEqual([
      'Bad Bunny - Tití (Live).mp3',
      'Bad Bunny entrevista.webm',
    ]);
  });
});

describe('availableFormats', () => {
  it('devuelve formatos únicos y ordenados', () => {
    expect(availableFormats(files, 'all')).toEqual(['flac', 'mp3', 'mp4', 'webm']);
  });

  it('se limita al tipo indicado', () => {
    expect(availableFormats(files, 'video')).toEqual(['mp4', 'webm']);
    expect(availableFormats(files, 'audio')).toEqual(['flac', 'mp3']);
  });

  it('con la biblioteca vacía devuelve una lista vacía', () => {
    expect(availableFormats([], 'all')).toEqual([]);
  });
});
