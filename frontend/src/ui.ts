// Lógica pura de textos y estados de la interfaz.

// Por qué está deshabilitado el botón de descargar (null si no hace falta explicarlo)
export function downloadDisabledReason(state: {
  connected: boolean;
  validCount: number;
  downloading: boolean;
}): string | null {
  if (state.downloading) return null;
  if (!state.connected) return 'Sin conexión con el servidor';
  if (state.validCount === 0) return 'Pega al menos un enlace de YouTube';
  return null;
}

export function convertDisabledReason(state: {
  hasFile: boolean;
  converting: boolean;
}): string | null {
  if (state.converting || state.hasFile) return null;
  return 'Elige un fichero para convertir';
}

// Entero + espacio duro + "%", igual en todas las barras
export function formatPercent(percent: number): string {
  return `${Math.round(percent)}\u00a0%`;
}

export function bulkDeleteMessage(count: number): string {
  return count === 1 ? 'Se borró 1 fichero' : `Se borraron ${count} ficheros`;
}

export function selectAllLabel(count: number, totalPages: number): string {
  const base = `Seleccionar los ${count} resultados`;
  return totalPages > 1 ? `${base} (todas las páginas)` : base;
}

// Variante corta de selectAllLabel para pantallas estrechas
export function selectAllShortLabel(count: number): string {
  return `Seleccionar todo (${count})`;
}

export function selectedCountLabel(count: number): string {
  return count === 1 ? '1 seleccionado' : `${count} seleccionados`;
}

// La transición de la barra solo tiene sentido al avanzar; al retroceder (cambio de fase) salta
export function shouldAnimateBar(previous: number, next: number): boolean {
  return next >= previous;
}

// ¿Es Ctrl+Enter o Cmd+Enter (sin Alt ni Mayús) y no una composición de texto?
export function isSubmitShortcut(event: {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean;
}): boolean {
  if (event.key !== 'Enter' || event.isComposing) return false;
  if (event.shiftKey || event.altKey) return false;
  return Boolean(event.ctrlKey || event.metaKey);
}

// Textos del contador de enlaces; null en la parte que no hay que mostrar
export function linkCounterParts(
  valid: number,
  invalid: number,
): { valid: string | null; invalid: string | null } {
  return {
    valid: valid > 0 ? `${valid} ${valid === 1 ? 'enlace válido' : 'enlaces válidos'}` : null,
    invalid:
      invalid > 0 ? `${invalid} ${invalid === 1 ? 'no reconocido' : 'no reconocidos'}` : null,
  };
}

export type StatusTone = 'connecting' | 'checking' | 'ok' | 'error';

export interface StatusPillState {
  tone: StatusTone;
  label: string;
  ytdlp: boolean;
  ffmpeg: boolean;
  // Conectado pero el servidor aún no ha contestado a /api/health
  checking: boolean;
}

// Qué enseña la pastilla de estado: conectando, todo bien o algo falla (conexión o dependencias)
export function statusPillState(
  connected: boolean,
  serverStatus: { dependencies: { ytdlp: boolean; ffmpeg: boolean } } | null,
): StatusPillState {
  if (!serverStatus) {
    if (connected) {
      return { tone: 'checking', label: 'Conectado', ytdlp: false, ffmpeg: false, checking: true };
    }
    return {
      tone: 'connecting',
      label: 'Conectando con el servidor…',
      ytdlp: false,
      ffmpeg: false,
      checking: false,
    };
  }
  const deps = serverStatus.dependencies || { ytdlp: false, ffmpeg: false };
  const ytdlp = Boolean(deps.ytdlp);
  const ffmpeg = Boolean(deps.ffmpeg);
  return {
    tone: connected && ytdlp && ffmpeg ? 'ok' : 'error',
    label: connected ? 'Conectado' : 'Desconectado',
    ytdlp,
    ffmpeg,
    checking: false,
  };
}
