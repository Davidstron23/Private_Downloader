import { describe, it, expect } from 'vitest';
import {
  normalize,
  filterLibrary,
  availableFormats,
  sortLibrary,
  paginate,
  toggleSelected,
  selectionState,
  setAllSelected,
  libraryCounterText,
  relativeDate,
  pageWindow,
  libraryRangeText,
  PAGE_SIZES,
} from './library';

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

const f = (filename: string, size = 1, createdAt = '2024-01-01T00:00:00Z') => ({
  filename,
  size,
  createdAt,
});
const names = (list: { filename: string }[]) => list.map((x) => x.filename);

describe('sortLibrary', () => {
  const dated = [
    f('b', 1, '2024-02-01T00:00:00Z'),
    f('c', 1, '2024-03-01T00:00:00Z'),
    f('a', 1, '2024-01-01T00:00:00Z'),
  ];

  it('ordena por más recientes', () => {
    expect(names(sortLibrary(dated, 'newest'))).toEqual(['c', 'b', 'a']);
  });

  it('ordena por más antiguos', () => {
    expect(names(sortLibrary(dated, 'oldest'))).toEqual(['a', 'b', 'c']);
  });

  it('ordena por nombre A-Z sin distinguir mayúsculas ni acentos', () => {
    const res = sortLibrary([f('banana'), f('Arbol'), f('árbol'), f('Cesta')], 'name-asc');
    const list = names(res);
    expect(Math.abs(list.indexOf('árbol') - list.indexOf('Arbol'))).toBe(1);
    expect(list.indexOf('árbol')).toBeLessThan(list.indexOf('banana'));
    expect(list.indexOf('Arbol')).toBeLessThan(list.indexOf('banana'));
    expect(list.slice(2)).toEqual(['banana', 'Cesta']);
  });

  it('ordena numéricamente: Track 2 antes que Track 10', () => {
    const res = sortLibrary([f('Track 10'), f('Track 2'), f('Track 1')], 'name-asc');
    expect(names(res)).toEqual(['Track 1', 'Track 2', 'Track 10']);
  });

  it('ordena por nombre Z-A', () => {
    expect(names(sortLibrary([f('a'), f('c'), f('b')], 'name-desc'))).toEqual(['c', 'b', 'a']);
  });

  it('ordena por más grandes y más pequeños', () => {
    const sized = [f('a', 5), f('b', 50), f('c', 1)];
    expect(names(sortLibrary(sized, 'largest'))).toEqual(['b', 'a', 'c']);
    expect(names(sortLibrary(sized, 'smallest'))).toEqual(['c', 'a', 'b']);
  });

  it('no modifica el array original', () => {
    const input = [f('b'), f('a')];
    const copy = [...input];
    const res = sortLibrary(input, 'name-asc');
    expect(input).toEqual(copy);
    expect(res).not.toBe(input);
  });

  it('desempata por nombre ascendente', () => {
    const sameSize = [f('b', 5), f('a', 5), f('c', 5)];
    expect(names(sortLibrary(sameSize, 'largest'))).toEqual(['a', 'b', 'c']);
    expect(names(sortLibrary(sameSize, 'smallest'))).toEqual(['a', 'b', 'c']);
    const sameDate = [f('b'), f('a'), f('c')];
    expect(names(sortLibrary(sameDate, 'newest'))).toEqual(['a', 'b', 'c']);
    expect(names(sortLibrary(sameDate, 'oldest'))).toEqual(['a', 'b', 'c']);
  });
});

describe('paginate', () => {
  const items = Array.from({ length: 12 }, (_, i) => i + 1);

  it('devuelve la primera página', () => {
    expect(paginate(items, 1, 5)).toEqual({ items: [1, 2, 3, 4, 5], page: 1, totalPages: 3 });
  });

  it('devuelve una página intermedia', () => {
    expect(paginate(items, 2, 5)).toEqual({ items: [6, 7, 8, 9, 10], page: 2, totalPages: 3 });
  });

  it('la última página puede ser parcial', () => {
    expect(paginate(items, 3, 5)).toEqual({ items: [11, 12], page: 3, totalPages: 3 });
  });

  it('una página por encima del total se ajusta a la última', () => {
    expect(paginate(items, 99, 5).page).toBe(3);
    expect(paginate(items, 99, 5).items).toEqual([11, 12]);
  });

  it('página 0 o negativa se ajusta a 1', () => {
    expect(paginate(items, 0, 5).page).toBe(1);
    expect(paginate(items, -4, 5).page).toBe(1);
  });

  it('NaN y decimales se tratan con sensatez', () => {
    expect(paginate(items, NaN, 5).page).toBe(1);
    expect(paginate(items, 2.7, 5).page).toBe(2);
  });

  it('lista vacía: página 1, una página y sin elementos', () => {
    expect(paginate([], 1, 5)).toEqual({ items: [], page: 1, totalPages: 1 });
  });

  it('pageSize mayor que la lista: una sola página con todo', () => {
    expect(paginate(items, 1, 100)).toEqual({ items, page: 1, totalPages: 1 });
  });
});

describe('toggleSelected', () => {
  it('añade una ruta que no estaba seleccionada', () => {
    expect(toggleSelected(new Set(['a']), 'b')).toEqual(new Set(['a', 'b']));
  });

  it('quita una ruta que ya estaba seleccionada', () => {
    expect(toggleSelected(new Set(['a', 'b']), 'a')).toEqual(new Set(['b']));
  });

  it('no modifica el conjunto original', () => {
    const original = new Set(['a']);
    const result = toggleSelected(original, 'b');
    expect(result).not.toBe(original);
    expect([...original]).toEqual(['a']);
  });
});

describe('selectionState', () => {
  it('es none si no hay ninguno visible seleccionado', () => {
    expect(selectionState(new Set(), ['a', 'b'])).toBe('none');
  });

  it('es some si solo hay algunos visibles seleccionados', () => {
    expect(selectionState(new Set(['a']), ['a', 'b'])).toBe('some');
  });

  it('es all si están todos los visibles seleccionados', () => {
    expect(selectionState(new Set(['a', 'b']), ['a', 'b'])).toBe('all');
  });

  it('es none si no hay ficheros visibles', () => {
    expect(selectionState(new Set(['a']), [])).toBe('none');
  });

  it('no cuenta los seleccionados que no están visibles', () => {
    expect(selectionState(new Set(['x']), ['a', 'b'])).toBe('none');
    expect(selectionState(new Set(['a', 'x']), ['a'])).toBe('all');
  });
});

describe('setAllSelected', () => {
  it('añade todos los visibles y conserva los demás', () => {
    expect(setAllSelected(new Set(['x']), ['a', 'b'], true)).toEqual(new Set(['x', 'a', 'b']));
  });

  it('quita solo los visibles y conserva los demás', () => {
    expect(setAllSelected(new Set(['x', 'a', 'b']), ['a', 'b'], false)).toEqual(new Set(['x']));
  });

  it('no modifica el conjunto original', () => {
    const original = new Set(['a']);
    setAllSelected(original, ['b'], true);
    expect([...original]).toEqual(['a']);
  });
});

describe('libraryCounterText', () => {
  it('sin filtrar (o sin quitar nada) muestra solo el total', () => {
    expect(libraryCounterText(111, 111)).toBe('111 ficheros');
    expect(libraryCounterText(0, 0)).toBe('0 ficheros');
  });

  it('usa el singular con un solo fichero', () => {
    expect(libraryCounterText(1, 1)).toBe('1 fichero');
  });

  it('si el filtro quita ficheros muestra N de M', () => {
    expect(libraryCounterText(3, 111)).toBe('3 de 111 ficheros');
    expect(libraryCounterText(0, 111)).toBe('0 de 111 ficheros');
    expect(libraryCounterText(0, 1)).toBe('0 de 1 fichero');
  });
});

describe('PAGE_SIZES', () => {
  it('ofrece 15, 30 y 60 por página', () => {
    expect([...PAGE_SIZES]).toEqual([15, 30, 60]);
  });
});

describe('relativeDate', () => {
  const now = new Date(2026, 10, 24, 15, 0, 0); // 24-nov-2026, por la tarde
  const daysAgo = (n: number, hour = 23): string =>
    new Date(2026, 10, 24 - n, hour, 30).toISOString();

  it('hoy y ayer cuentan por día natural, no por 24 horas', () => {
    expect(relativeDate(new Date(2026, 10, 24, 0, 5).toISOString(), now)).toBe('hoy');
    expect(relativeDate(daysAgo(1), now)).toBe('ayer');
    expect(relativeDate(daysAgo(1, 0), now)).toBe('ayer');
  });

  it('de 2 a 6 días usa días', () => {
    expect(relativeDate(daysAgo(2), now)).toBe('hace 2 días');
    expect(relativeDate(daysAgo(6), now)).toBe('hace 6 días');
  });

  it('de 7 a 29 días usa semanas, con singular', () => {
    expect(relativeDate(daysAgo(7), now)).toBe('hace 1 semana');
    expect(relativeDate(daysAgo(14), now)).toBe('hace 2 semanas');
    expect(relativeDate(daysAgo(29), now)).toBe('hace 4 semanas');
  });

  it('de 30 a 364 días usa meses, con singular', () => {
    expect(relativeDate(daysAgo(30), now)).toBe('hace 1 mes');
    expect(relativeDate(daysAgo(75), now)).toBe('hace 2 meses');
    expect(relativeDate(daysAgo(364), now)).toBe('hace 12 meses');
  });

  it('a partir de un año usa años, con singular', () => {
    expect(relativeDate(daysAgo(365), now)).toBe('hace 1 año');
    expect(relativeDate(daysAgo(800), now)).toBe('hace 2 años');
  });

  it('una fecha futura cuenta como hoy y una inválida da cadena vacía', () => {
    expect(relativeDate(new Date(2026, 10, 26).toISOString(), now)).toBe('hoy');
    expect(relativeDate('no-es-una-fecha', now)).toBe('');
  });
});

describe('pageWindow', () => {
  it('con pocas páginas las muestra todas', () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(2, 3)).toEqual([1, 2, 3]);
    expect(pageWindow(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('cerca del principio abre elipsis solo al final', () => {
    expect(pageWindow(1, 12)).toEqual([1, 2, 3, 4, 5, 'gap', 12]);
    expect(pageWindow(4, 12)).toEqual([1, 2, 3, 4, 5, 'gap', 12]);
  });

  it('en medio abre elipsis a ambos lados', () => {
    expect(pageWindow(5, 12)).toEqual([1, 'gap', 4, 5, 6, 'gap', 12]);
    expect(pageWindow(6, 12)).toEqual([1, 'gap', 5, 6, 7, 'gap', 12]);
  });

  it('cerca del final abre elipsis solo al principio', () => {
    expect(pageWindow(9, 12)).toEqual([1, 'gap', 8, 9, 10, 11, 12]);
    expect(pageWindow(12, 12)).toEqual([1, 'gap', 8, 9, 10, 11, 12]);
  });

  it('ajusta una página fuera de rango', () => {
    expect(pageWindow(99, 12)).toEqual([1, 'gap', 8, 9, 10, 11, 12]);
    expect(pageWindow(0, 12)).toEqual([1, 2, 3, 4, 5, 'gap', 12]);
  });
});

describe('libraryRangeText', () => {
  it('muestra el rango de la página', () => {
    expect(libraryRangeText(1, 15, 24)).toBe('1–15 de 24');
    expect(libraryRangeText(2, 15, 24)).toBe('16–24 de 24');
  });

  it('sin resultados muestra 0 de 0', () => {
    expect(libraryRangeText(1, 15, 0)).toBe('0 de 0');
  });
});
