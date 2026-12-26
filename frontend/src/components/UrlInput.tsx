import { useState, DragEvent, ChangeEvent, KeyboardEvent, ReactNode } from 'react';
import { FileArrowUpIcon as FileArrowUp } from '@phosphor-icons/react/dist/csr/FileArrowUp';
import { WarningCircleIcon as WarningCircle } from '@phosphor-icons/react/dist/csr/WarningCircle';
import { classifyLinks, parseFileForUrls } from '../utils/fileParser';
import { CheckStroke } from './icons';
import { isSubmitShortcut, linkCounterParts } from '../ui';

interface UrlInputProps {
  urlText: string;
  onUrlTextChange: (text: string) => void;
  // Se llama con Ctrl+Enter / Cmd+Enter dentro del cuadro de enlaces
  onSubmitShortcut?: () => void;
  // Controles de arriba de la tarjeta (tipo y formato)
  children?: ReactNode;
  // Zona de acciones, a la derecha del selector de fichero
  actions?: ReactNode;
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

export default function UrlInput({
  urlText,
  onUrlTextChange,
  onSubmitShortcut,
  children,
  actions,
}: UrlInputProps) {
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

  const handleDrop = async (e: DragEvent<HTMLElement>): Promise<void> => {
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
  const handleDragLeave = (e: DragEvent<HTMLElement>): void => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragOver(false);
  };

  const { valid, invalid } = classifyLinks(urlText);
  const counter = linkCounterParts(valid.length, invalid.length);
  const invalidShown = invalid.slice(0, MAX_INVALID_SHOWN);
  const counterId = 'url-counter';
  const describedBy = [counterId, invalid.length > 0 ? 'url-invalid' : null]
    .filter(Boolean)
    .join(' ');

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (onSubmitShortcut && isSubmitShortcut(e.nativeEvent)) {
      e.preventDefault();
      onSubmitShortcut();
    }
  };

  return (
    <section
      aria-label="Nueva descarga"
      data-dragover={isDragOver}
      onDragOver={(e: DragEvent<HTMLElement>) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="card-surface"
    >
      {children}

      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <label htmlFor="url-input" className="label whitespace-nowrap">
            Enlaces de YouTube
          </label>
          <span id={counterId} aria-live="polite" className="text-[12.5px] text-muted">
            {counter.valid && <b className="font-medium text-accent">{counter.valid}</b>}
            {counter.valid && counter.invalid && ' · '}
            {counter.invalid && <span className="text-danger">{counter.invalid}</span>}
          </span>
        </div>

        <div className="well px-4 py-3.5">
          <textarea
            id="url-input"
            aria-describedby={describedBy}
            value={urlText}
            onChange={(e: ChangeEvent<HTMLTextAreaElement>) => onUrlTextChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`Pega aquí los enlaces de YouTube (uno por línea)…\n\nhttps://www.youtube.com/watch?v=...\nhttps://youtu.be/...\nhttps://music.youtube.com/watch?v=...`}
            rows={6}
            className="
                block w-full min-h-[120px] resize-y
                bg-transparent border-0 p-0
                font-data text-[13px] leading-[26px] text-ink
                placeholder:text-faint
                focus:outline-hidden
              "
          />
        </div>

        {invalid.length > 0 && (
          <p id="url-invalid" className="text-xs text-danger break-words">
            Estas líneas no son enlaces de YouTube y se ignorarán:{' '}
            <span className="font-data break-all">{invalidShown.map(truncate).join(' · ')}</span>
            {invalid.length > MAX_INVALID_SHOWN && ` y ${invalid.length - MAX_INVALID_SHOWN} más`}
          </p>
        )}

        <label className="inline-flex self-start min-h-11 cursor-pointer items-center gap-2 rounded-lg text-[13px] text-muted has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent hover:text-ink">
          <FileArrowUp size={17} weight="regular" aria-hidden="true" />
          <span className="underline decoration-edge-2 underline-offset-4">
            {isDragOver ? 'Suelta el fichero aquí' : 'o elige un fichero .csv, .xlsx o .xls'}
          </span>
          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={handleFileSelect}
            className="sr-only"
          />
        </label>
      </div>

      {fileInfo && (
        <div role="status" className="flex items-center gap-2 text-[13px] text-muted">
          <CheckStroke size={14} className="text-ok" />
          <span>
            <strong className="font-medium text-ink">{fileInfo.name}</strong>: {fileInfo.urlCount}{' '}
            {fileInfo.urlCount === 1 ? 'enlace encontrado' : 'enlaces encontrados'}
          </span>
        </div>
      )}

      {fileError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl bg-danger-soft px-3 py-2 text-[13px] text-danger"
        >
          <WarningCircle size={16} weight="regular" aria-hidden="true" className="flex-none" />
          {fileError}
        </div>
      )}

      <div className="flex justify-end">{actions}</div>
    </section>
  );
}
