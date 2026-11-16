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
    tag: 'Recommended',
    kind: 'audio',
  },
  {
    value: 'ogg',
    label: 'OGG Vorbis',
    desc: 'Popular en videojuegos y mods',
    tag: 'For mods',
    kind: 'audio',
  },
  { value: 'opus', label: 'Opus', desc: 'Moderno, mejor calidad/tamaño', tag: null, kind: 'audio' },
  { value: 'm4a', label: 'M4A (AAC)', desc: 'Formato Apple/iTunes', tag: null, kind: 'audio' },
  {
    value: 'flac',
    label: 'FLAC',
    desc: 'Sin pérdida, archivos grandes',
    tag: 'Lossless',
    kind: 'audio',
  },
  {
    value: 'wav',
    label: 'WAV',
    desc: 'Sin comprimir, máxima calidad',
    tag: 'Lossless',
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

export function formatsOfKind(kind: FormatKind): FormatOption[] {
  return FORMATS.filter((f) => f.kind === kind);
}

export function kindOf(format: string): FormatKind {
  return FORMATS.find((f) => f.value === format)?.kind ?? 'audio';
}

export function defaultFormat(kind: FormatKind): string {
  return formatsOfKind(kind)[0].value;
}
