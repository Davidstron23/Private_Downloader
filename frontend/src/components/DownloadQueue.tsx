import { useState } from 'react';
import { DownloadSimpleIcon as DownloadSimple } from '@phosphor-icons/react/dist/csr/DownloadSimple';
import { FilmStripIcon as FilmStrip } from '@phosphor-icons/react/dist/csr/FilmStrip';
import { WaveformIcon as Waveform } from '@phosphor-icons/react/dist/csr/Waveform';
import { DownloadItem } from '../hooks/useSocket';
import { FormatKind, fileKind, kindOf } from '../formats';
import { formatPercent, shouldAnimateBar } from '../ui';
import { CheckStroke } from './icons';

interface QueueStatus {
  total: number;
  completed: number;
  current: number;
}

interface DownloadQueueProps {
  downloads: Map<string, DownloadItem>;
  queueStatus: QueueStatus | null;
  queueDone: boolean;
  onClear: () => void;
  // Formato elegido; sirve para el icono mientras el fichero aún no tiene nombre
  format: string;
}

interface PhaseConfig {
  label: string;
  // Color del texto de la fase
  text: string;
  // Variante del relleno de la barra
  bar: string;
}

const PHASE_CONFIG: Record<string, PhaseConfig> = {
  pending: { label: 'En espera…', text: 'text-muted', bar: 'is-rest' },
  starting: { label: 'Obteniendo información…', text: 'text-muted', bar: 'is-rest' },
  downloading: { label: 'Descargando', text: 'text-accent', bar: '' },
  converting: { label: 'Convirtiendo', text: 'text-accent', bar: '' },
  complete: { label: 'Completado', text: 'text-ok', bar: 'is-rest' },
  error: { label: 'Error', text: 'text-danger', bar: '' },
  invalid: { label: 'Enlace no válido', text: 'text-danger', bar: '' },
  cancelled: { label: 'Cancelado', text: 'text-muted', bar: 'is-rest' },
};

function KindGlyph({ kind }: { kind: FormatKind }) {
  return (
    <span className="kind-tile">
      {kind === 'video' ? (
        <FilmStrip size={22} weight="duotone" aria-hidden="true" />
      ) : (
        <Waveform size={22} weight="regular" aria-hidden="true" />
      )}
    </span>
  );
}

function DownloadItemRow({ data, format }: { data: DownloadItem; format: string }) {
  const phase = PHASE_CONFIG[data.phase] || PHASE_CONFIG.pending;
  const percent = data.percent || 0;
  const failed = data.phase === 'error' || data.phase === 'invalid';
  const indeterminate = data.phase === 'starting';
  const complete = data.phase === 'complete';
  const cancelled = data.phase === 'cancelled';
  const kind = (data.filename && fileKind(data.filename)) || kindOf(format);
  // La barra solo se anima al avanzar; si el porcentaje baja (cambio de fase) salta de golpe
  const [bar, setBar] = useState({ percent, animate: true });
  if (bar.percent !== percent) {
    setBar({ percent, animate: shouldAnimateBar(bar.percent, percent) });
  }

  return (
    <li className="animate-slide-up flex flex-col gap-2.5 px-4 py-4 sm:px-5">
      <div className="flex items-center gap-3.5">
        <KindGlyph kind={kind} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-ink">{data.title || data.url}</p>
          {complete && data.filename ? (
            <p className="mono truncate text-muted">
              {data.filename}
              {data.size && ` · ${data.size}`}
            </p>
          ) : (
            data.title && <p className="truncate text-[12.5px] text-muted">{data.url}</p>
          )}
        </div>
        {complete && data.filename && data.path ? (
          <>
            <span className="flex flex-none items-center gap-1.5 text-[12.5px] font-medium text-ok">
              <CheckStroke size={14} />
              {phase.label}
            </span>
            <a
              href={`/api/download?path=${encodeURIComponent(data.path)}`}
              download
              className="ghost shrink-0"
            >
              <DownloadSimple size={17} weight="regular" aria-hidden="true" />
              Guardar fichero
            </a>
          </>
        ) : (
          <span className={`whitespace-nowrap text-[12.5px] font-medium ${phase.text}`}>
            {phase.label}
          </span>
        )}
      </div>

      {!failed && !complete && !cancelled && (
        <div
          role="progressbar"
          aria-label={`Progreso de ${data.title || data.url}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={indeterminate ? undefined : Math.round(percent)}
          className={`bar ml-[54px] ${indeterminate ? 'bar-clip' : ''}`}
        >
          <div
            className={`bar-fill ${indeterminate ? 'w-1/3 animate-indeterminate motion-reduce:animate-none motion-reduce:w-full motion-reduce:opacity-50' : `${phase.bar} ${bar.animate ? 'transition-[width] duration-300 ease-linear' : ''}`}`}
            style={indeterminate ? undefined : { width: `${percent}%` }}
          />
        </div>
      )}

      {data.phase === 'downloading' && (
        <div className="mono ml-[54px] flex flex-wrap items-center gap-x-4 text-muted">
          <span>{formatPercent(percent)}</span>
          {data.speed && <span>{data.speed}</span>}
          {data.eta && <span>Quedan {data.eta}</span>}
          {data.size && <span>{data.size}</span>}
        </div>
      )}

      {failed && (
        <p className="ml-[54px] line-clamp-2 text-xs text-danger">
          {data.error || 'No se pudo descargar este enlace'}
        </p>
      )}
    </li>
  );
}

export default function DownloadQueue({
  downloads,
  queueStatus,
  queueDone,
  onClear,
  format,
}: DownloadQueueProps) {
  const items: DownloadItem[] = Array.from(downloads.values());

  if (items.length === 0) return null;

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h2 className="m-0 text-base font-semibold tracking-tight text-ink">Cola</h2>
          <div aria-live="polite" className="text-[12.5px] text-muted">
            {queueDone ? (
              <span className="inline-flex items-center gap-1.5">
                <CheckStroke size={13} className="text-ok" />
                Descargas terminadas
              </span>
            ) : (
              queueStatus && (
                <span className="mono">
                  {queueStatus.completed}/{queueStatus.total} completados
                </span>
              )
            )}
          </div>
        </div>
        {queueDone && (
          <button type="button" onClick={onClear} className="ghost">
            Limpiar terminadas
          </button>
        )}
      </div>

      <ul className="queue-list m-0 list-none p-0">
        {items.map((item) => (
          <DownloadItemRow key={item.url} data={item} format={format} />
        ))}
      </ul>
    </div>
  );
}
