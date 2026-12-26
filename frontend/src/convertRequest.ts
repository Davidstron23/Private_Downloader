import type { ConvertPhase } from './convert';
import { ConvertEvent, parseNdjson } from './ndjson';
import { invalidateLibrary } from './libraryCache';

export interface ConvertResult {
  filename: string;
  path: string;
  sizeFormatted: string;
}

interface ConvertCallbacks {
  onProgress: (phase: ConvertPhase, percent: number | null) => void;
  // El fichero ya está subido y el servidor empieza a convertir
  onUploaded: () => void;
  // De estos tres finales llega uno solo
  onDone: (result: ConvertResult) => void;
  onError: (message: string) => void;
  onCancel: () => void;
}

// Sube el fichero a /api/convert y sigue la conversión; devuelve la función que la cancela
export function requestConversion(file: File, format: string, on: ConvertCallbacks): () => void {
  const body = new FormData();
  body.append('format', format);
  body.append('file', file);

  const xhr = new XMLHttpRequest();
  xhr.open('POST', '/api/convert');

  // Para que onabort no cuente la cancelación como error
  let cancelled = false;
  let finished = false;
  // Lo ya parseado de responseText
  let consumed = 0;

  const finish = (notify: () => void): void => {
    if (finished) return;
    finished = true;
    // También al fallar o cancelar: el servidor borra la salida a medias, que pudo llegar a listarse
    invalidateLibrary();
    notify();
  };
  const fail = (message: string): void => finish(() => on.onError(message));

  const isStream = (): boolean =>
    xhr.status === 200 && (xhr.getResponseHeader('Content-Type') ?? '').includes('ndjson');

  const processStream = (): void => {
    const chunk = xhr.responseText.slice(consumed);
    const { events, rest } = parseNdjson(chunk);
    consumed += chunk.length - rest.length;
    for (const raw of events) {
      const event = raw as ConvertEvent;
      if (event.type === 'progress') on.onProgress('converting', event.percent);
      else if (event.type === 'done')
        finish(() =>
          on.onDone({
            filename: event.filename,
            path: event.path,
            sizeFormatted: event.sizeFormatted,
          }),
        );
      else if (event.type === 'error') fail(event.error);
    }
  };

  xhr.upload.onprogress = (e: ProgressEvent) => {
    on.onProgress('uploading', e.lengthComputable ? Math.round((e.loaded / e.total) * 100) : null);
  };
  xhr.upload.onload = () => on.onUploaded();
  xhr.onprogress = () => {
    if (isStream()) processStream();
  };
  xhr.onload = () => {
    if (xhr.status !== 200) {
      let message = 'No se pudo convertir el fichero';
      try {
        message = JSON.parse(xhr.responseText).error ?? message;
      } catch {
        // cuerpo no JSON: mensaje genérico
      }
      fail(message);
      return;
    }
    if (isStream()) processStream();
    fail('La conversión se interrumpió');
  };
  xhr.onerror = () => fail('No se pudo conectar con el servidor');
  xhr.onabort = () => {
    if (cancelled) finish(on.onCancel);
    else fail('No se pudo conectar con el servidor');
  };

  xhr.send(body);

  return () => {
    cancelled = true;
    xhr.abort();
  };
}
