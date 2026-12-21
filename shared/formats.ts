// Lo usan el backend y el frontend: así los dos hablan de los mismos formatos de salida.
export type FormatKind = 'audio' | 'video';

export interface FormatOption {
  value: string;
  label: string;
  desc: string;
  tag: string | null;
  kind: FormatKind;
  lossless?: true;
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
    lossless: true,
  },
  {
    value: 'wav',
    label: 'WAV',
    desc: 'Sin comprimir, máxima calidad',
    tag: null,
    kind: 'audio',
    lossless: true,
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
