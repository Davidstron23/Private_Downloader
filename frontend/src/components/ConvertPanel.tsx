import { useState, DragEvent, ChangeEvent } from 'react';
import {
  CONVERTIBLE_EXTENSIONS,
  allowedKindsFor,
  fileKind,
  formatForKind,
  kindOf,
  showExtractHint,
} from '../formats';
import { ConvertEvent, parseNdjson } from '../ndjson';
import { formatSize } from '../size';
import { convertDisabledReason } from '../ui';
import FormatSelector from './FormatSelector';
import ProgressBar from './ProgressBar';

interface ConvertPanelProps {
  onConverted: () => void;
}

interface ConvertResult {
  filename: string;
  path: string;
}

export default function ConvertPanel({ onConverted }: ConvertPanelProps) {
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<string>('mp3');
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [phase, setPhase] = useState<'idle' | 'uploading' | 'converting'>('idle');
  const [percent, setPercent] = useState<number | null>(null);
  const [result, setResult] = useState<ConvertResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const chooseFile = (chosen: File | undefined): void => {
    if (!chosen) return;
    setResult(null);
    const kind = fileKind(chosen.name);
    if (kind === null) {
      setFile(null);
      setError('Solo se pueden convertir ficheros de audio o vídeo');
      return;
    }
    setError(null);
    setFile(chosen);
    setFormat((current) => formatForKind(current, kind));
  };

  const removeFile = (): void => {
    setFile(null);
    setResult(null);
    setError(null);
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>): void => {
    e.preventDefault();
    setIsDragOver(false);
    chooseFile(e.dataTransfer.files[0]);
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>): void => {
    chooseFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleConvert = (): void => {
    if (!file) return;
    setPhase('uploading');
    setPercent(0);
    setError(null);
    setResult(null);

    const body = new FormData();
    body.append('format', format);
    body.append('file', file);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/convert');

    // done y error se tratan una sola vez; consumed marca lo ya parseado de responseText.
    let finished = false;
    let consumed = 0;
    const finish = (message: string | null, done?: ConvertResult): void => {
      if (finished) return;
      finished = true;
      if (done) {
        setResult(done);
        onConverted();
      }
      if (message) setError(message);
      setPhase('idle');
    };

    const isStream = (): boolean =>
      xhr.status === 200 && (xhr.getResponseHeader('Content-Type') ?? '').includes('ndjson');

    const processStream = (): void => {
      const chunk = xhr.responseText.slice(consumed);
      const { events, rest } = parseNdjson(chunk);
      consumed += chunk.length - rest.length;
      for (const raw of events) {
        const event = raw as ConvertEvent;
        if (event.type === 'progress') setPercent(event.percent);
        else if (event.type === 'done')
          finish(null, { filename: event.filename, path: event.path });
        else if (event.type === 'error') finish(event.error);
      }
    };

    xhr.upload.onprogress = (e: ProgressEvent) => {
      setPhase('uploading');
      setPercent(e.lengthComputable ? Math.round((e.loaded / e.total) * 100) : null);
    };
    xhr.upload.onload = () => {
      setPhase('converting');
      setPercent(null);
    };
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
        finish(message);
        return;
      }
      if (isStream()) processStream();
      finish('La conversión se interrumpió');
    };
    xhr.onerror = () => finish('No se pudo conectar con el servidor');
    xhr.onabort = () => finish('No se pudo conectar con el servidor');

    xhr.send(body);
  };

  // Al pasar sobre un hijo del área no se considera que se haya salido de ella
  const handleDragLeave = (e: DragEvent<HTMLLabelElement>): void => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragOver(false);
  };

  const selectedKind = file ? fileKind(file.name) : null;
  const isConverting = phase !== 'idle';
  const canConvert = file !== null && !isConverting;
  const disabledReason = convertDisabledReason({
    hasFile: file !== null,
    converting: isConverting,
  });

  return (
    <div className="flex flex-col gap-5">
      <label
        onDragOver={(e: DragEvent<HTMLLabelElement>) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`
          relative flex flex-col items-center justify-center gap-2
          border-2 border-dashed rounded-lg py-4 sm:py-6 px-4
          cursor-pointer transition-colors duration-150
          focus-within:ring-2 focus-within:ring-accent-500 focus-within:ring-offset-2 dark:focus-within:ring-offset-surface-900
          ${
            isDragOver
              ? 'border-accent-600 dark:border-accent-500 bg-accent-200 dark:bg-accent-500/5'
              : 'border-surface-light-500 dark:border-surface-700 hover:border-accent-500 dark:hover:border-surface-600 bg-slate-50 dark:bg-surface-900/50'
          }
        `}
      >
        <svg
          aria-hidden="true"
          className={`w-8 h-8 ${isDragOver ? 'text-accent-600 dark:text-accent-400' : 'text-slate-600 dark:text-zinc-400'} transition-colors`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
          />
        </svg>
        <div className="text-center">
          <p
            className={`text-sm font-medium ${isDragOver ? 'text-accent-700 dark:text-accent-400' : 'text-slate-700 dark:text-zinc-400'}`}
          >
            {isDragOver ? (
              'Suelta el fichero aquí'
            ) : (
              <>
                <span className="sm:hidden">
                  {file ? 'Cambiar fichero' : 'Toca para elegir un audio o un vídeo'}
                </span>
                <span className="hidden sm:inline">
                  {file
                    ? 'Cambiar fichero (arrastra otro o haz clic para elegirlo)'
                    : 'Arrastra un audio o un vídeo (también para extraer su audio), o haz clic para elegirlo'}
                </span>
              </>
            )}
          </p>
          <p className="hidden sm:block text-xs text-slate-600 dark:text-zinc-400 mt-1">
            {CONVERTIBLE_EXTENSIONS.join(', ')}
          </p>
        </div>
        <input
          type="file"
          accept={CONVERTIBLE_EXTENSIONS.join(',')}
          onChange={handleFileSelect}
          className="sr-only"
        />
      </label>

      {file && (
        <div className="flex items-center gap-3 px-3 py-2 rounded-lg bg-white dark:bg-surface-800 border-2 border-surface-light-500 dark:border dark:border-surface-700 text-sm">
          <span
            className="min-w-0 flex-1 truncate font-medium text-slate-900 dark:text-zinc-200"
            title={file.name}
          >
            {file.name}
          </span>
          <span className="shrink-0 text-xs text-slate-600 dark:text-zinc-400 tabular-nums">
            {formatSize(file.size)}
          </span>
          <button
            type="button"
            aria-label="Quitar fichero"
            onClick={removeFile}
            disabled={isConverting}
            className="shrink-0 min-h-11 sm:min-h-0 px-3 sm:py-1.5 rounded-lg text-sm font-semibold text-slate-800 dark:text-zinc-300 border-2 border-surface-light-500 dark:border dark:border-surface-700 hover:bg-surface-light-200 dark:hover:bg-surface-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-surface-900 transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.97] disabled:active:scale-100 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Quitar
          </button>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <FormatSelector
          format={format}
          onChange={setFormat}
          label="Formato de destino"
          selectId="convert-format"
          allowedKinds={allowedKindsFor(selectedKind)}
        />
        {showExtractHint(selectedKind, kindOf(format)) && (
          <p className="text-xs text-slate-600 dark:text-zinc-400">
            Elige un formato de audio para extraer solo el sonido del vídeo.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <button
          type="button"
          onClick={handleConvert}
          disabled={!canConvert}
          aria-busy={isConverting}
          aria-describedby={disabledReason ? 'convert-reason' : undefined}
          className={`
            w-full sm:w-auto px-6 py-3 rounded-lg
            focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-surface-900
            font-display font-bold text-sm uppercase tracking-wider
            transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out
            active:scale-[0.97] disabled:active:scale-100
            ${
              canConvert
                ? 'bg-accent-500 text-slate-950 hover:bg-accent-400 glow-accent-strong shadow-lg shadow-accent-500/30'
                : 'bg-surface-light-400 dark:bg-surface-700 text-slate-700 dark:text-zinc-400 cursor-not-allowed'
            }
          `}
        >
          Convertir
        </button>
        {disabledReason && (
          <p id="convert-reason" className="text-xs text-slate-600 dark:text-zinc-400">
            {disabledReason}
          </p>
        )}
      </div>

      {isConverting && (
        <ProgressBar
          label={phase === 'uploading' ? 'Subiendo…' : 'Convirtiendo…'}
          percent={percent}
        />
      )}

      {result && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 rounded-lg bg-accent-50 dark:bg-accent-500/5 border-2 border-accent-600/40 dark:border dark:border-accent-500/20 text-sm text-accent-800 dark:text-accent-400/80"
        >
          <span>
            Convertido: <strong className="break-all">{result.filename}</strong>
          </span>
          <a
            href={`/api/download?path=${encodeURIComponent(result.path)}`}
            download
            className="
              inline-flex items-center justify-center gap-1.5 min-h-11 sm:min-h-0 px-3 sm:py-1.5 rounded-md
              bg-accent-200 dark:bg-accent-500/10
              text-accent-800 dark:text-accent-500
              text-xs font-display font-semibold
              hover:bg-accent-300 dark:hover:bg-accent-500/20
              transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.97] border border-accent-500 dark:border-transparent
              focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-surface-900
            "
          >
            <svg
              aria-hidden="true"
              className="w-3.5 h-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
              />
            </svg>
            Guardar fichero
          </a>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-100 dark:bg-danger/5 border-2 border-red-600 dark:border dark:border-danger/20 text-sm text-red-800 dark:text-red-400"
        >
          {error}
        </div>
      )}
    </div>
  );
}
