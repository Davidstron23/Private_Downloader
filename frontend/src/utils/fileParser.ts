const YOUTUBE_URL_REGEX =
  /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|music\.youtube\.com\/watch\?v=)[\w-]+(?:&[\w-]+=[\w-]+)*/g;

export function parseFileForUrls(file: File): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = async (event: ProgressEvent<FileReader>) => {
      try {
        const result = event.target?.result;
        if (!result) {
          reject(new Error('No se pudo leer el fichero'));
          return;
        }

        // xlsx es pesado: se carga en un chunk aparte solo al elegir un fichero.
        const XLSX = await import('xlsx');
        const data = new Uint8Array(result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows: unknown[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });

        const urls: string[] = [];
        for (const row of rows) {
          for (const cell of row) {
            if (typeof cell === 'string') {
              const matches = cell.match(YOUTUBE_URL_REGEX);
              if (matches) {
                urls.push(...matches);
              }
            }
          }
        }

        const unique = [...new Set(urls)];
        resolve(unique);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Error desconocido';
        reject(new Error(`No se pudo procesar el fichero: ${message}`));
      }
    };

    reader.onerror = () => reject(new Error('No se pudo leer el fichero'));
    reader.readAsArrayBuffer(file);
  });
}

export function isValidYouTubeUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const patterns: RegExp[] = [
    /^(https?:\/\/)?(www\.)?youtube\.com\/watch\?v=[\w-]+(&[\w-]+=[\w-]+)*/,
    /^(https?:\/\/)?(www\.)?youtu\.be\/[\w-]+(\?[\w-]+=[\w-]+(&[\w-]+=[\w-]+)*)*/,
    /^(https?:\/\/)?(www\.)?youtube\.com\/shorts\/[\w-]+/,
    /^(https?:\/\/)?music\.youtube\.com\/watch\?v=[\w-]+(&[\w-]+=[\w-]+)*/,
  ];
  return patterns.some((pattern) => pattern.test(url.trim()));
}

// Clasifica el texto línea a línea: válidos (sin duplicados) y lo que no se reconoce.
// Una línea puede traer varios enlaces separados por comas o espacios.
export function classifyLinks(text: string): { valid: string[]; invalid: string[] } {
  if (!text || typeof text !== 'string') return { valid: [], invalid: [] };
  const valid = new Set<string>();
  const invalid: string[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const tokens = line.split(/[,\s]+/).filter(Boolean);
    const good = tokens.filter((t) => isValidYouTubeUrl(t));
    if (good.length === 0) {
      invalid.push(line);
      continue;
    }
    good.forEach((t) => valid.add(t));
    tokens.filter((t) => !isValidYouTubeUrl(t)).forEach((t) => invalid.push(t));
  }
  return { valid: [...valid], invalid };
}

export function parseTextForUrls(text: string): string[] {
  return classifyLinks(text).valid;
}

export function formatDuration(seconds: number | null): string {
  if (!seconds) return '--:--';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m}:${s.toString().padStart(2, '0')}`;
}
