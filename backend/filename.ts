import fs from 'fs';
import path from 'path';

// Palabras que, solas o combinadas, hacen de una etiqueta entre ( ) o [ ] relleno sin valor.
const FILLER_WORDS =
  'official|oficial|music|video|vídeo|videoclip|audio|lyric|lyrics|letra|visualizer|hd|hq|4k';

// Un paréntesis o corchete cuyo contenido son solo palabras de relleno: "(Official HD Video)".
const FILLER_TAG = new RegExp(
  `\\s*[(\\[]\\s*(?:(?:${FILLER_WORDS})(?:\\s+|(?=[)\\]])))+[)\\]]`,
  'gi',
);

const TRAILING_SEPARATOR = /\s*[-–—|]+\s*$/;

export function cleanTitle(title: string): string {
  const cleaned = title
    .replace(FILLER_TAG, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .replace(TRAILING_SEPARATOR, '');

  return cleaned || title;
}

// yt-dlp añade al final " [<id>]", con un id de 11 caracteres.
const YOUTUBE_ID_SUFFIX = /\s\[[\w-]{11}\]$/;

export function stripYoutubeId(basename: string): string {
  return basename.replace(YOUTUBE_ID_SUFFIX, '');
}

// Devuelve un nombre de fichero libre en `dir`: "base.ext", "base (2).ext", "base (3).ext"...
export function uniqueFilename(
  dir: string,
  base: string,
  ext: string,
  isTaken: (name: string) => boolean = () => false,
): string {
  let candidate = `${base}${ext}`;
  for (let n = 2; fs.existsSync(path.join(dir, candidate)) || isTaken(candidate); n++) {
    candidate = `${base} (${n})${ext}`;
  }
  return candidate;
}
