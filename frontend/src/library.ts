// Lógica pura de búsqueda y filtrado de la biblioteca.

export type KindFilter = 'all' | 'audio' | 'video';

export interface LibraryFilters {
  query: string;
  kind: KindFilter;
  /** 'all' o un formato concreto (sin distinguir mayúsculas) */
  format: string;
}

interface Filterable {
  filename: string;
  kind: 'audio' | 'video';
  format: string;
}

// Minúsculas y sin diacríticos: 'Canción' -> 'cancion', 'ñandú' -> 'nandu'
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function filterLibrary<T extends Filterable>(files: T[], filters: LibraryFilters): T[] {
  const words = normalize(filters.query).split(/\s+/).filter(Boolean);
  const format = filters.format.toLowerCase();

  return files.filter((file) => {
    if (filters.kind !== 'all' && file.kind !== filters.kind) return false;
    if (format !== 'all' && file.format.toLowerCase() !== format) return false;
    const name = normalize(file.filename);
    return words.every((word) => name.includes(word));
  });
}

// Formatos presentes en la biblioteca (únicos, en minúsculas y ordenados)
export function availableFormats(
  files: { kind: 'audio' | 'video'; format: string }[],
  kind: KindFilter,
): string[] {
  const formats = files
    .filter((file) => kind === 'all' || file.kind === kind)
    .map((file) => file.format.toLowerCase());
  return [...new Set(formats)].sort();
}

// Ordenación y paginación de la biblioteca.

export type LibrarySort = 'newest' | 'oldest' | 'name-asc' | 'name-desc' | 'largest' | 'smallest';

export const PAGE_SIZES = [25, 50, 100] as const;

interface Sortable {
  filename: string;
  size: number;
  createdAt: string;
}

// Sin distinguir mayúsculas ni acentos, y con orden numérico ('Track 2' < 'Track 10')
const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

const byName = (a: Sortable, b: Sortable): number => collator.compare(a.filename, b.filename);

const comparators: Record<LibrarySort, (a: Sortable, b: Sortable) => number> = {
  newest: (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || byName(a, b),
  oldest: (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || byName(a, b),
  'name-asc': byName,
  'name-desc': (a, b) => byName(b, a),
  largest: (a, b) => b.size - a.size || byName(a, b),
  smallest: (a, b) => a.size - b.size || byName(a, b),
};

// Devuelve una copia ordenada; no modifica el array original
export function sortLibrary<T extends Sortable>(files: T[], sort: LibrarySort): T[] {
  return [...files].sort(comparators[sort]);
}

// La página se ajusta al rango válido [1, totalPages]
export function paginate<T>(
  items: T[],
  page: number,
  pageSize: number,
): { items: T[]; page: number; totalPages: number } {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const requested = Number.isFinite(page) ? Math.floor(page) : 1;
  const current = Math.min(Math.max(requested, 1), totalPages);
  const start = (current - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), page: current, totalPages };
}
