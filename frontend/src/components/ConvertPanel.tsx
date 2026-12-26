import { useEffect, useMemo, useRef, useState, DragEvent, ChangeEvent } from 'react';
import { DownloadSimpleIcon as DownloadSimple } from '@phosphor-icons/react/dist/csr/DownloadSimple';
import { FileArrowUpIcon as FileArrowUp } from '@phosphor-icons/react/dist/csr/FileArrowUp';
import { FilmStripIcon as FilmStrip } from '@phosphor-icons/react/dist/csr/FilmStrip';
import { WaveformIcon as Waveform } from '@phosphor-icons/react/dist/csr/Waveform';
import { XIcon as X } from '@phosphor-icons/react/dist/csr/X';
import {
  CONVERTIBLE_EXTENSIONS,
  FORMATS,
  fileKind,
  formatForKind,
  formatShortLabel,
  kindOf,
} from '../formats';
import {
  ConvertPhase,
  convertGroups,
  convertStatusText,
  fileExtension,
  fileMetaText,
  totalProgress,
} from '../convert';
import { ConvertEvent, parseNdjson } from '../ndjson';
import { invalidateLibrary } from '../libraryCache';
import ActionButton from './ActionButton';
import Listbox from './Listbox';

interface ConvertPanelProps {
  onConverted: () => void;
  // Avisa a la cabecera de si hay una conversión en curso
  onBusyChange?: (busy: boolean) => void;
}

interface ConvertResult {
  filename: string;
  path: string;
  sizeFormatted: string;
}

export default function ConvertPanel({ onConverted, onBusyChange }: ConvertPanelProps) {
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<string>('mp3');
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [phase, setPhase] = useState<ConvertPhase>('idle');
  const [percent, setPercent] = useState<number | null>(null);
  // Progreso total de la línea (0-100); con porcentaje desconocido se queda donde estaba
  const [progress, setProgress] = useState<number>(0);
  const [result, setResult] = useState<ConvertResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  // Se pone a true al cancelar para que onabort no lo cuente como error
  const cancelledRef = useRef<boolean>(false);

  const chooseFile = (chosen: File | undefined): void => {
    if (!chosen) return;
    setResult(null);
    setProgress(0);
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
    if (phase !== 'idle') return;
    setFile(null);
    setProgress(0);
    setResult(null);
    setError(null);
  };

  const handleDrop = (e: DragEvent<HTMLElement>): void => {
    e.preventDefault();
    setIsDragOver(false);
    chooseFile(e.dataTransfer.files[0]);
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>): void => {
    chooseFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleConvert = (): void => {
    if (!file || phase !== 'idle') return;
    setPhase('uploading');
    setPercent(0);
    setProgress(0);
    setError(null);
    setResult(null);

    const body = new FormData();
    body.append('format', format);
    body.append('file', file);

    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    cancelledRef.current = false;
    xhr.open('POST', '/api/convert');

    // done y error se tratan una sola vez; consumed marca lo ya parseado de responseText.
    let finished = false;
    let consumed = 0;
    const finish = (message: string | null, done?: ConvertResult): void => {
      if (finished) return;
      finished = true;
      // También con error: el servidor borra la salida a medias, que pudo llegar a listarse
      invalidateLibrary();
      if (done) {
        setProgress(100);
        setResult(done);
        onConverted();
      }
      if (message) setError(message);
      setPhase('idle');
    };

    // Guarda el porcentaje de la fase y el progreso total; con null conserva el ancho actual
    const report = (current: ConvertPhase, value: number | null): void => {
      setPercent(value);
      const total = totalProgress(current, value);
      if (total !== null) setProgress(total);
    };

    const isStream = (): boolean =>
      xhr.status === 200 && (xhr.getResponseHeader('Content-Type') ?? '').includes('ndjson');

    const processStream = (): void => {
      const chunk = xhr.responseText.slice(consumed);
      const { events, rest } = parseNdjson(chunk);
      consumed += chunk.length - rest.length;
      for (const raw of events) {
        const event = raw as ConvertEvent;
        if (event.type === 'progress') report('converting', event.percent);
        else if (event.type === 'done')
          finish(null, {
            filename: event.filename,
            path: event.path,
            sizeFormatted: event.sizeFormatted,
          });
        else if (event.type === 'error') finish(event.error);
      }
    };

    xhr.upload.onprogress = (e: ProgressEvent) => {
      setPhase('uploading');
      report('uploading', e.lengthComputable ? Math.round((e.loaded / e.total) * 100) : null);
    };
    xhr.upload.onload = () => {
      setPhase('converting');
      report('converting', null);
      setProgress(50);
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
    xhr.onabort = () => {
      if (cancelledRef.current) {
        // Cancelada por el usuario: vuelve a reposo sin error y conserva el fichero
        finished = true;
        invalidateLibrary();
        setProgress(0);
        setPercent(null);
        setPhase('idle');
        return;
      }
      finish('No se pudo conectar con el servidor');
    };

    xhr.send(body);
  };

  const handleCancelConvert = (): void => {
    cancelledRef.current = true;
    xhrRef.current?.abort();
  };

  // Al pasar sobre un hijo del área no se considera que se haya salido de ella
  const handleDragLeave = (e: DragEvent<HTMLElement>): void => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragOver(false);
  };
  const handleDragOver = (e: DragEvent<HTMLElement>): void => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const sourceKind = file ? fileKind(file.name) : null;
  const isConverting = phase !== 'idle';
  useEffect(() => {
    onBusyChange?.(isConverting);
    return () => onBusyChange?.(false);
  }, [isConverting, onBusyChange]);
  const groups = useMemo(() => convertGroups(sourceKind ?? 'video'), [sourceKind]);
  const targetKind = kindOf(format);
  const hasOutcome = result !== null || error !== null;
  const targetLabel = formatShortLabel(FORMATS.find((f) => f.value === format) ?? FORMATS[0]);
  const meta = file ? fileMetaText(file.name, file.size) : null;
  const status = convertStatusText({
    phase,
    percent,
    sourceKind: sourceKind ?? 'audio',
    targetKind,
  });

  const errorRow = error && (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-[14px] rounded-2xl bg-danger-soft py-3 pl-[14px] pr-3"
    >
      <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-card text-danger">
        <X size={17} aria-hidden="true" />
      </span>
      <div className="flex min-w-[180px] flex-1 flex-col gap-[3px]">
        <span className="text-[14.5px] font-medium text-ink">No se pudo convertir el fichero</span>
        <span className="text-[12.5px] text-muted">{error}</span>
      </div>
      {file && (
        <button type="button" className="ghost text-ink!" onClick={handleConvert}>
          Reintentar
        </button>
      )}
    </div>
  );

  if (!file) {
    return (
      <div className="flex flex-col gap-4">
        <label
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`cv-slot flex min-h-[240px] w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-[18px] bg-well px-6 py-7 text-center ${isDragOver ? 'is-over' : ''}`}
        >
          <span className="cv-slot-ic grid h-14 w-14 place-items-center rounded-2xl bg-soft text-accent">
            <FileArrowUp size={26} aria-hidden="true" />
          </span>
          <span className="text-[15.5px] font-medium text-ink">
            {isDragOver ? (
              'Suelta el fichero aquí'
            ) : (
              <>
                <span className="cv-mouse">Arrastra un audio o un vídeo</span>
                <span className="cv-touch">Toca para elegir un audio o un vídeo</span>
              </>
            )}
          </span>
          <span className="max-w-[420px] text-[13px] leading-normal text-muted">
            <span className="cv-mouse">o pulsa para elegirlo. </span>
            Si es un vídeo, también puedes quedarte solo con el audio.
          </span>
          <span className="font-data text-[11.5px] text-faint">
            {CONVERTIBLE_EXTENSIONS.map((ext) => ext.slice(1)).join(' · ')}
          </span>
          <input
            type="file"
            accept={CONVERTIBLE_EXTENSIONS.join(',')}
            onChange={handleFileSelect}
            className="sr-only"
          />
        </label>
        {errorRow}
      </div>
    );
  }

  const KindIcon = sourceKind === 'video' ? FilmStrip : Waveform;

  return (
    <section
      aria-label="Convertir un fichero"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(e) => {
        if (isConverting) {
          e.preventDefault();
          setIsDragOver(false);
          return;
        }
        handleDrop(e);
      }}
      className={`cv-card flex flex-col gap-6 rounded-[22px] bg-card p-5 min-[480px]:p-7 ${isDragOver ? 'is-over' : ''}`}
    >
      <div
        className="flex items-center gap-[14px] rounded-2xl bg-well py-3 pl-[14px] pr-2"
        style={{ boxShadow: 'inset 0 0 0 1px var(--edge)' }}
      >
        <span className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-soft text-accent">
          <KindIcon
            size={22}
            weight={sourceKind === 'video' ? 'duotone' : 'regular'}
            aria-hidden="true"
          />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate text-[14.5px] font-medium text-ink" title={file.name}>
            {file.name}
          </span>
          <span className="text-[12.5px] text-muted">
            <span className="font-data">{meta?.ext}</span> · {meta?.size}
          </span>
        </div>
        <button
          type="button"
          className="cv-x grid h-11 w-11 flex-none place-items-center rounded-xl text-muted"
          aria-label="Quitar fichero"
          onClick={removeFile}
          disabled={isConverting}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <Listbox
        id="convert-format"
        label="Convertir a"
        value={format}
        onChange={setFormat}
        groups={groups}
        mono
      />

      <div className="flex flex-col gap-[10px]">
        <div className="flex items-center gap-3">
          <span
            className="inline-flex h-[30px] items-center rounded-[9px] bg-well px-[11px] font-data text-[12.5px] text-ink"
            style={{ boxShadow: 'inset 0 0 0 1px var(--edge)' }}
          >
            {meta?.ext}
          </span>
          <span
            className="relative h-[10px] flex-1 rounded-full bg-well"
            style={{ boxShadow: 'inset 0 0 0 1px var(--edge)' }}
          >
            <span
              className={`cv-fill absolute bottom-0 left-0 top-0 overflow-hidden rounded-full bg-progress ${isConverting ? 'is-live' : ''}`}
              style={{
                width: `${progress}%`,
                boxShadow: isConverting
                  ? '0 0 16px 1px var(--ring)'
                  : result
                    ? '0 0 10px 0 var(--ring)'
                    : 'none',
              }}
            />
          </span>
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="block flex-none text-faint"
          >
            <path d="m9 6 6 6-6 6" />
          </svg>
          <span
            className={`cv-to inline-flex h-[30px] items-center rounded-[9px] px-[11px] font-data text-[12.5px] ${result ? 'bg-action text-on-action' : 'bg-soft text-accent'}`}
          >
            {targetLabel}
          </span>
        </div>
        {!hasOutcome && (
          <span role="status" className="text-[12.5px] text-muted">
            {status}
          </span>
        )}
      </div>

      {!hasOutcome && (
        <div className="flex justify-end gap-3">
          {isConverting && (
            <button
              type="button"
              onClick={handleCancelConvert}
              className="ghost ghost-danger min-h-[52px] justify-center px-6 text-sm"
            >
              <X size={16} weight="regular" aria-hidden="true" />
              Cancelar
            </button>
          )}
          <ActionButton
            onClick={handleConvert}
            busy={isConverting}
            dropOnClick={false}
            icon={<ConvertArrows busy={isConverting} />}
          >
            {isConverting ? 'Convirtiendo…' : 'Convertir'}
          </ActionButton>
        </div>
      )}

      {result && (
        <div
          role="status"
          className="cv-done-row flex flex-wrap items-center gap-[14px] rounded-2xl bg-soft py-3 pl-[14px] pr-3"
        >
          <span className="cv-done-badge grid h-[38px] w-[38px] flex-none place-items-center rounded-full bg-ok-soft text-ok">
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="block overflow-visible"
            >
              <path className="cv-done-tick" d="m5.5 12.5 4.2 4.2L18.5 7.5" />
            </svg>
          </span>
          <div className="cv-done-text flex min-w-[180px] flex-1 flex-col gap-[3px]">
            <span className="truncate text-[14.5px] font-medium text-ink" title={result.filename}>
              {result.filename}
            </span>
            <span className="text-xs text-muted">
              <span className="font-data">{fileExtension(result.filename)}</span> ·{' '}
              {result.sizeFormatted}
            </span>
          </div>
          <button type="button" className="ghost" onClick={removeFile}>
            Convertir otro
          </button>
          <a
            href={`/api/download?path=${encodeURIComponent(result.path)}`}
            download
            className="ghost cv-save"
          >
            <DownloadSimple size={19} aria-hidden="true" />
            Guardar fichero
          </a>
        </div>
      )}

      {errorRow}
    </section>
  );
}

// Dos flechas que, al convertir, se mueven en cinta (la de arriba sale por la derecha y reentra por la izquierda)
function ConvertArrows({ busy }: { busy: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`cv-arrows block overflow-hidden ${busy ? 'is-conv' : ''}`}
    >
      <g className="cv-a">
        <path d="M5 8.5h13" />
        <path d="m14.5 5 3.5 3.5-3.5 3.5" />
      </g>
      <g className="cv-b">
        <path d="M19 15.5H6" />
        <path d="m9.5 12-3.5 3.5 3.5 3.5" />
      </g>
    </svg>
  );
}
