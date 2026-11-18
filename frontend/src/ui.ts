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
