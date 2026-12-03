export type ConvertEvent =
  | { type: 'progress'; percent: number | null }
  | { type: 'done'; filename: string; path: string; size: number; sizeFormatted: string }
  | { type: 'error'; error: string };

// Parsea las líneas completas de un buffer NDJSON y devuelve la parte final incompleta.
export function parseNdjson(buffer: string): { events: unknown[]; rest: string } {
  const lines = buffer.split('\n');
  const rest = lines.pop() ?? '';
  const events: unknown[] = [];
  for (const line of lines) {
    if (line.trim() === '') continue;
    try {
      events.push(JSON.parse(line));
    } catch {
      // línea corrupta: se descarta
    }
  }
  return { events, rest };
}
