import { FORMATS, fileKind, CONVERTIBLE_EXTENSIONS } from '../../shared/formats';
import type { FormatKind, FormatOption } from '../../shared/formats';

export { FORMATS, fileKind, CONVERTIBLE_EXTENSIONS };
export type { FormatKind, FormatOption };

// Texto de la opción del selector: "MP3 (recomendado) — Universal…". La etiqueta va primero
// y se omite si la descripción ya la dice (p. ej. «Sin pérdida» en FLAC).
export function formatOptionLabel(format: FormatOption): string {
  const tag = format.tag;
  const redundant = tag !== null && format.desc.toLowerCase().includes(tag.toLowerCase());
  const name = tag && !redundant ? `${format.label} (${tag.toLowerCase()})` : format.label;
  return `${name} — ${format.desc}`;
}

export function formatsOfKind(kind: FormatKind): FormatOption[] {
  return FORMATS.filter((f) => f.kind === kind);
}

export function kindOf(format: string): FormatKind {
  return FORMATS.find((f) => f.value === format)?.kind ?? 'audio';
}

export function defaultFormat(kind: FormatKind): string {
  return formatsOfKind(kind)[0].value;
}

// Tipos de salida posibles según el fichero: un audio no puede pasar a vídeo,
// pero de un vídeo se puede extraer el audio.
export function allowedKindsFor(kind: FormatKind | null): FormatKind[] {
  return kind === 'audio' ? ['audio'] : ['audio', 'video'];
}

// Si el formato elegido no es del tipo del fichero, vuelve al formato por defecto del tipo.
export function formatForKind(format: string, kind: FormatKind): string {
  return kindOf(format) === kind ? format : defaultFormat(kind);
}

// La pista de extracción solo tiene sentido si el fichero es un vídeo y el destino sigue siendo vídeo.
export function showExtractHint(fileKind: FormatKind | null, outputKind: FormatKind): boolean {
  return fileKind === 'video' && outputKind === 'video';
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
