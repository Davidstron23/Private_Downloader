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
