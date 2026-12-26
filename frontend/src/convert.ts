import { FormatGroup, FormatKind, formatGroups, formatShortLabel } from './formats';
import { formatBytes } from '../../shared/size';
import type { ListboxGroup } from './components/Listbox';

export type ConvertPhase = 'idle' | 'uploading' | 'converting';

// Progreso total de la línea: subir ocupa 0–50 % y convertir 50–100 %.
// null si el porcentaje de la fase se desconoce (la barra se queda donde estaba).
export function totalProgress(phase: ConvertPhase, percent: number | null): number | null {
  if (phase === 'idle') return 0;
  if (percent === null) return null;
  const p = Math.min(100, Math.max(0, percent));
  return phase === 'uploading' ? p / 2 : 50 + p / 2;
}

interface StatusInput {
  phase: ConvertPhase;
  percent: number | null;
  sourceKind: FormatKind;
  targetKind: FormatKind;
}

// Texto de estado bajo la línea de conversión
export function convertStatusText({ phase, percent, sourceKind, targetKind }: StatusInput): string {
  if (phase === 'idle') {
    return sourceKind === 'video' && targetKind === 'audio'
      ? 'Se guardará solo el audio'
      : 'Preparado para convertir';
  }
  const base = phase === 'uploading' ? 'Subiendo…' : 'Convirtiendo…';
  return percent === null ? base : `${base} ${Math.round(percent)}\u00a0%`;
}

export function toListbox(groups: FormatGroup[]): ListboxGroup[] {
  return groups.map((g) => ({
    name: g.name,
    options: g.items.map((f) => ({
      value: f.value,
      label: formatShortLabel(f),
      description: f.desc,
      tag: f.tag,
    })),
  }));
}

// Grupos del selector "Convertir a" según el tipo del fichero de origen
export function convertGroups(sourceKind: FormatKind): ListboxGroup[] {
  if (sourceKind === 'audio') return toListbox(formatGroups('audio'));
  const [video] = formatGroups('video');
  const audio = formatGroups('audio').flatMap((g) => g.items);
  return toListbox([video, { name: 'Solo el audio', items: audio }]);
}

// "Concierto.mp4" → "MP4"; sin extensión, cadena vacía
export function fileExtension(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot === -1 ? '' : filename.slice(dot + 1).toUpperCase();
}

// Partes de la línea "MP4 · 48,2 MB": la extensión va en monoespaciada
export function fileMetaText(
  filename: string,
  bytes: number | null,
): { ext: string; size: string | null } {
  return { ext: fileExtension(filename), size: bytes === null ? null : formatBytes(bytes) };
}
