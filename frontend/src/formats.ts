export type FormatKind = 'audio' | 'video';

export interface FormatOption {
  value: string;
  label: string;
  desc: string;
  tag: string | null;
  kind: FormatKind;
}

export const FORMATS: FormatOption[] = [
  {
    value: 'mp3',
    label: 'MP3',
    desc: 'Universal, funciona en todo',
    tag: 'Recomendado',
    kind: 'audio',
  },
  {
    value: 'ogg',
    label: 'OGG Vorbis',
    desc: 'Popular en videojuegos y mods',
    tag: 'Para mods',
    kind: 'audio',
  },
  { value: 'opus', label: 'Opus', desc: 'Moderno, mejor calidad/tamaño', tag: null, kind: 'audio' },
  { value: 'm4a', label: 'M4A (AAC)', desc: 'Formato Apple/iTunes', tag: null, kind: 'audio' },
  {
    value: 'flac',
    label: 'FLAC',
    desc: 'Sin pérdida, archivos grandes',
    tag: null,
    kind: 'audio',
  },
  {
    value: 'wav',
    label: 'WAV',
    desc: 'Sin comprimir, máxima calidad',
    tag: null,
    kind: 'audio',
  },
  { value: 'mp4', label: 'MP4', desc: 'Vídeo con imagen y sonido', tag: null, kind: 'video' },
  { value: 'webm', label: 'WebM', desc: 'Formato nativo de YouTube', tag: null, kind: 'video' },
  {
    value: 'mkv',
    label: 'MKV',
    desc: 'Máxima calidad, ideal para editar',
    tag: null,
    kind: 'video',
  },
];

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

const AUDIO_EXTENSIONS = ['.mp3', '.wav', '.flac', '.m4a', '.ogg', '.opus', '.aac', '.wma'];
const VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mkv', '.mov', '.avi', '.m4v', '.wmv', '.flv'];

export const CONVERTIBLE_EXTENSIONS = [...AUDIO_EXTENSIONS, ...VIDEO_EXTENSIONS];

// Tipo de un fichero a convertir según su extensión; null si no se puede convertir.
export function fileKind(filename: string): FormatKind | null {
  const dot = filename.lastIndexOf('.');
  if (dot === -1) return null;
  const ext = filename.slice(dot).toLowerCase();
  if (AUDIO_EXTENSIONS.includes(ext)) return 'audio';
  if (VIDEO_EXTENSIONS.includes(ext)) return 'video';
  return null;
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
const LOSSLESS = new Set(['flac', 'wav']);

export function formatGroups(kind: FormatKind): FormatGroup[] {
  const items = formatsOfKind(kind);
  if (kind === 'video') return [{ name: 'Vídeo', items }];
  return [
    { name: 'Comprimido', items: items.filter((f) => !LOSSLESS.has(f.value)) },
    { name: 'Sin pérdida', items: items.filter((f) => LOSSLESS.has(f.value)) },
  ];
}

// Nombre corto en monoespaciada: "OGG Vorbis" → "OGG"
export function formatShortLabel(format: FormatOption): string {
  return format.label.split(' ')[0];
}
