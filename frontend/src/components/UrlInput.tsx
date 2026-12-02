import { useState, DragEvent, ChangeEvent } from 'react';
import { classifyLinks, parseFileForUrls } from '../utils/fileParser';

interface UrlInputProps {
  urlText: string;
  onUrlTextChange: (text: string) => void;
}

interface FileInfoState {
  name: string;
  urlCount: number;
}

// Cuántas líneas no reconocidas se enseñan y cuánto se recortan las largas
const MAX_INVALID_SHOWN = 3;
const MAX_INVALID_LENGTH = 60;

function truncate(line: string): string {
  return line.length > MAX_INVALID_LENGTH ? `${line.slice(0, MAX_INVALID_LENGTH)}…` : line;
}

export default function UrlInput({ urlText, onUrlTextChange }: UrlInputProps) {
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [fileInfo, setFileInfo] = useState<FileInfoState | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const processFile = async (file: File): Promise<void> => {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!ext || !['csv', 'xlsx', 'xls'].includes(ext)) {
      setFileError('Solo se admiten ficheros CSV y Excel');
      return;
    }

    try {
      const urls = await parseFileForUrls(file);
      setFileInfo({ name: file.name, urlCount: urls.length });
      setFileError(null);

      if (urls.length > 0) {
        const currentUrls = urlText.trim();
        const newText = currentUrls ? currentUrls + '\n' + urls.join('\n') : urls.join('\n');
        onUrlTextChange(newText);
      } else {
        setFileError('No se han encontrado enlaces de YouTube en el fichero');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo leer el fichero';
      setFileError(message);
    }
  };

  const handleDrop = async (e: DragEvent<HTMLLabelElement>): Promise<void> => {
    e.preventDefault();
    setIsDragOver(false);
    setFileError(null);
    const file = e.dataTransfer.files[0];
    if (file) await processFile(file);
  };

  const handleFileSelect = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    setFileError(null);
    const file = e.target.files?.[0];
    if (file) await processFile(file);
    e.target.value = '';
  };

  // Al pasar sobre un hijo del área no se considera que se haya salido de ella
  const handleDragLeave = (e: DragEvent<HTMLLabelElement>): void => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragOver(false);
  };

  const { valid, invalid } = classifyLinks(urlText);
  const invalidShown = invalid.slice(0, MAX_INVALID_SHOWN);
  const counterId = 'url-counter';
  const describedBy = [counterId, invalid.length > 0 ? 'url-invalid' : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="url-input"
            className="text-xs font-display text-slate-700 dark:text-zinc-400 uppercase tracking-wider font-semibold"
          >
            Enlaces de YouTube
          </label>
          <span
            id={counterId}
            aria-live="polite"
            className="text-xs font-display text-accent-800 dark:text-accent-400 font-bold"
          >
            {valid.length > 0 &&
              `${valid.length} ${valid.length === 1 ? 'enlace válido' : 'enlaces válidos'}`}
            {valid.length > 0 && invalid.length > 0 && ' · '}
            {invalid.length > 0 && (
              <span className="text-red-800 dark:text-red-400">
                {invalid.length} no reconocidos
              </span>
            )}
          </span>
        </div>

        <textarea
          id="url-input"
          aria-describedby={describedBy}
          value={urlText}
          onChange={(e: ChangeEvent<HTMLTextAreaElement>) => onUrlTextChange(e.target.value)}
          placeholder={`Pega aquí los enlaces de YouTube (uno por línea)…\n\nhttps://www.youtube.com/watch?v=...\nhttps://youtu.be/...\nhttps://music.youtube.com/watch?v=...`}
          rows={6}
          className="
          w-full
          bg-white dark:bg-surface-800
          border-2 border-surface-light-500 dark:border dark:border-surface-700
          rounded-lg px-4 py-3 text-sm
          text-slate-900 dark:text-zinc-200
          font-mono
          placeholder:text-slate-600 dark:placeholder:text-zinc-400
          focus:outline-none
          focus:border-accent-600 dark:focus:border-accent-500/50
          focus:ring-2 focus:ring-accent-400 dark:focus:ring-accent-500/60
          resize-y min-h-[120px]
          transition-[border-color,box-shadow] duration-150
          shadow-sm
        "
        />

        {invalid.length > 0 && (
          <p id="url-invalid" className="text-xs text-red-800 dark:text-red-400 break-all">
            Estas líneas no son enlaces de YouTube y se ignorarán:{' '}
            <span className="font-mono">{invalidShown.map(truncate).join(' · ')}</span>
            {invalid.length > MAX_INVALID_SHOWN && ` y ${invalid.length - MAX_INVALID_SHOWN} más`}
          </p>
        )}
      </div>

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
                <span className="sm:hidden">Toca para elegir un fichero CSV o Excel</span>
                <span className="hidden sm:inline">
                  Arrastra un fichero CSV o Excel, o haz clic para elegirlo
                </span>
              </>
            )}
          </p>
          <p className="hidden sm:block text-xs text-slate-600 dark:text-zinc-400 mt-1">
            Admite .csv, .xlsx y .xls. Los enlaces se extraen automáticamente
          </p>
        </div>

        <input
          type="file"
          accept=".csv,.xlsx,.xls"
          onChange={handleFileSelect}
          className="sr-only"
        />
      </label>

      {fileInfo && (
        <div
          role="status"
          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-accent-50 dark:bg-accent-500/5 border-2 border-accent-600/40 dark:border dark:border-accent-500/20 text-sm"
        >
          <svg
            aria-hidden="true"
            className="w-4 h-4 text-accent-700 dark:text-accent-500"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          <span className="text-accent-800 dark:text-accent-400/80">
            <strong>{fileInfo.name}</strong>: {fileInfo.urlCount}{' '}
            {fileInfo.urlCount === 1 ? 'enlace encontrado' : 'enlaces encontrados'}
          </span>
        </div>
      )}

      {fileError && (
        <div
          role="alert"
          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-100 dark:bg-danger/5 border-2 border-red-600 dark:border dark:border-danger/20 text-sm text-red-800 dark:text-red-400"
        >
          <svg
            aria-hidden="true"
            className="w-4 h-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          {fileError}
        </div>
      )}
    </div>
  );
}
