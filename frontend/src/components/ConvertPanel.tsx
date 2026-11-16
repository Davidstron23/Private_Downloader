import { useRef, useState, DragEvent, ChangeEvent } from 'react';
import { CONVERTIBLE_EXTENSIONS, fileKind, formatForKind, formatsOfKind } from '../formats';
import type { FormatKind } from '../formats';

interface ConvertPanelProps {
  onConverted: () => void;
}

interface ConvertResult {
  filename: string;
  path: string;
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ConvertPanel({ onConverted }: ConvertPanelProps) {
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<string>('mp3');
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [isConverting, setIsConverting] = useState<boolean>(false);
  const [result, setResult] = useState<ConvertResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const handleDrop = (e: DragEvent<HTMLDivElement>): void => {
    e.preventDefault();
    setIsDragOver(false);
    chooseFile(e.dataTransfer.files[0]);
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>): void => {
    chooseFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleConvert = async (): Promise<void> => {
    if (!file) return;
    setIsConverting(true);
    setError(null);
    setResult(null);

    const body = new FormData();
    body.append('format', format);
    body.append('file', file);

    try {
      const res = await fetch('/api/convert', { method: 'POST', body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? 'No se pudo convertir el fichero');
      } else {
        setResult(data as ConvertResult);
        onConverted();
      }
    } catch {
      setError('No se pudo conectar con el servidor');
    } finally {
      setIsConverting(false);
    }
  };

  const kind: FormatKind = file ? (fileKind(file.name) ?? 'audio') : 'audio';
  const canConvert = file !== null && !isConverting;

  return (
    <div className="flex flex-col gap-5">
      <div
        onDragOver={(e: DragEvent<HTMLDivElement>) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`
          relative flex flex-col items-center justify-center gap-2
          border-2 border-dashed rounded-lg py-8 px-4
          cursor-pointer transition-all duration-200
          ${
            isDragOver
              ? 'border-accent-600 dark:border-accent-500 bg-accent-200 dark:bg-accent-500/5 scale-[1.01]'
              : 'border-surface-light-500 dark:border-surface-700 hover:border-accent-500 dark:hover:border-surface-600 bg-slate-50 dark:bg-surface-900/50'
          }
        `}
      >
        <svg
          className={`w-8 h-8 ${isDragOver ? 'text-accent-600 dark:text-accent-400' : 'text-slate-500 dark:text-zinc-600'} transition-colors`}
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
            {isDragOver
              ? 'Suelta el fichero aquí'
              : 'Arrastra un audio o un vídeo, o haz clic para elegirlo'}
          </p>
          <p className="text-xs text-slate-600 dark:text-zinc-600 mt-1">
            {CONVERTIBLE_EXTENSIONS.join(', ')}
          </p>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept={CONVERTIBLE_EXTENSIONS.join(',')}
          onChange={handleFileSelect}
          className="hidden"
        />
      </div>

      {file && (
        <p className="text-sm text-slate-800 dark:text-zinc-300 break-all">
          <strong>{file.name}</strong> · {formatSize(file.size)}
        </p>
      )}

      <div className="flex flex-col gap-2">
        <label
          htmlFor="convert-format"
          className="text-xs font-display text-slate-700 dark:text-zinc-500 uppercase tracking-wider font-semibold"
        >
          Formato de destino
        </label>
        <select
          id="convert-format"
          value={format}
          onChange={(e) => setFormat(e.target.value)}
          className="
            w-full bg-white dark:bg-surface-800
            border-2 border-surface-light-500 dark:border dark:border-surface-700
            rounded-lg px-4 py-3 text-sm text-slate-900 dark:text-zinc-200
            focus:outline-none focus:border-accent-600 dark:focus:border-accent-500/50
            focus:ring-2 focus:ring-accent-400 dark:focus:ring-accent-500/20
          "
        >
          {formatsOfKind(kind).map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <button
          type="button"
          onClick={handleConvert}
          disabled={!canConvert}
          className={`
            w-full sm:w-auto px-6 py-3 rounded-lg
            font-display font-bold text-sm uppercase tracking-wider
            transition-all duration-300
            ${
              canConvert
                ? 'bg-accent-500 text-slate-950 hover:bg-accent-400 glow-accent-strong hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-accent-500/30'
                : 'bg-surface-light-400 dark:bg-surface-700 text-slate-500 dark:text-zinc-500 cursor-not-allowed'
            }
          `}
        >
          {isConverting ? 'Convirtiendo…' : 'Convertir'}
        </button>
      </div>

      {result && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 rounded-lg bg-accent-200 dark:bg-accent-500/5 border-2 border-accent-600 dark:border dark:border-accent-500/20 text-sm text-accent-800 dark:text-accent-400/80">
          <span>
            Convertido: <strong className="break-all">{result.filename}</strong>
          </span>
          <a
            href={`/api/download?path=${encodeURIComponent(result.path)}`}
            className="underline font-semibold"
          >
            Descargar
          </a>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-100 dark:bg-danger/5 border-2 border-red-600 dark:border dark:border-danger/20 text-sm text-red-800 dark:text-danger/80"
        >
          {error}
        </div>
      )}
    </div>
  );
}
