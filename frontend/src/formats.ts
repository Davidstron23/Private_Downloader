import { FORMATS, fileKind, CONVERTIBLE_EXTENSIONS } from '../../shared/formats';
import type { FormatKind, FormatOption } from '../../shared/formats';

export { FORMATS, fileKind, CONVERTIBLE_EXTENSIONS };
export type { FormatKind, FormatOption };

export function formatsOfKind(kind: FormatKind): FormatOption[] {
  return FORMATS.filter((f) => f.kind === kind);
}

export function kindOf(format: string): FormatKind {
  return FORMATS.find((f) => f.value === format)?.kind ?? 'audio';
}

export function defaultFormat(kind: FormatKind): string {
  return formatsOfKind(kind)[0].value;
}

// Si el formato elegido no es del tipo del fichero, vuelve al formato por defecto del tipo.
export function formatForKind(format: string, kind: FormatKind): string {
  return kindOf(format) === kind ? format : defaultFormat(kind);
}

export interface FormatGroup {
  name: string;
  items: FormatOption[];
}

// Grupos del desplegable: el audio se divide en comprimido y sin pérdida; el vídeo es un solo grupo
export function formatGroups(kind: FormatKind): FormatGroup[] {
  const items = formatsOfKind(kind);
  if (kind === 'video') return [{ name: 'Vídeo', items }];
  return [
    { name: 'Comprimido', items: items.filter((f) => !f.lossless) },
    { name: 'Sin pérdida', items: items.filter((f) => f.lossless) },
  ];
}

// Nombre corto en monoespaciada: "OGG Vorbis" → "OGG"
export function formatShortLabel(format: FormatOption): string {
  return format.label.split(' ')[0];
}
