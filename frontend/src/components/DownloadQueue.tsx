import { useState } from 'react';
import { DownloadItem } from '../hooks/useSocket';
import { formatPercent, shouldAnimateBar } from '../ui';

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
}

interface PhaseConfig {
  color: string;
  bg: string;
  label: string;
}

const PHASE_CONFIG: Record<string, PhaseConfig> = {
  pending: {
    color: 'text-slate-700 dark:text-zinc-400',
    bg: 'bg-slate-400 dark:bg-zinc-700',
    label: 'En espera…',
  },
  starting: {
    color: 'text-orange-700 dark:text-warn',
    bg: 'bg-orange-600 dark:bg-warn',
    label: 'Obteniendo información…',
  },
  downloading: {
    color: 'text-accent-800 dark:text-accent-500',
    bg: 'bg-accent-600 dark:bg-accent-500',
    label: 'Descargando',
  },
  converting: {
    color: 'text-accent-800 dark:text-accent-500',
    bg: 'bg-accent-600 dark:bg-accent-500',
    label: 'Convirtiendo',
  },
  complete: {
    color: 'text-accent-800 dark:text-accent-500',
    bg: 'bg-accent-600 dark:bg-accent-500',
    label: 'Completado',
  },
  error: {
    color: 'text-red-700 dark:text-danger',
    bg: 'bg-red-600 dark:bg-danger',
    label: 'Error',
  },
  invalid: {
    color: 'text-red-700 dark:text-danger',
    bg: 'bg-red-600 dark:bg-danger',
    label: 'Enlace no válido',
  },
};

function DownloadItemCard({ data }: { data: DownloadItem }) {
  const phase = PHASE_CONFIG[data.phase] || PHASE_CONFIG.pending;
  const percent = data.percent || 0;
  // La barra solo se anima al avanzar; si el porcentaje baja (cambio de fase) salta de golpe
  const [bar, setBar] = useState({ percent, animate: true });
  if (bar.percent !== percent) {
    setBar({ percent, animate: shouldAnimateBar(bar.percent, percent) });
  }

  return (
    <div
      className={`
      animate-slide-up
      bg-white dark:bg-surface-900
      border-2 rounded-lg p-4 shadow-sm
      transition-colors duration-150
      ${data.phase === 'complete' ? 'border-accent-600 dark:border dark:border-accent-500/30' : 'border-surface-light-400 dark:border dark:border-surface-700'}
      ${data.phase === 'error' || data.phase === 'invalid' ? 'border-red-600 dark:border dark:border-danger/30' : ''}
    `}
    >
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-slate-900 dark:text-zinc-200 truncate font-medium">
            {data.title || data.url}
          </p>
          {data.title && (
            <p className="text-xs text-slate-600 dark:text-zinc-400 truncate mt-0.5">{data.url}</p>
          )}
        </div>
        <span className={`text-xs font-display whitespace-nowrap ${phase.color}`}>
          {phase.label}
        </span>
      </div>

      {data.phase !== 'error' && data.phase !== 'invalid' && (
        <div
          role="progressbar"
          aria-label={`Progreso de ${data.title || data.url}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(percent)}
          className="relative h-1.5 bg-surface-light-300 dark:bg-surface-700 rounded-full overflow-hidden"
        >
          <div
            className={`
              absolute left-0 top-0 h-full rounded-full
              ${bar.animate ? 'transition-[width] duration-300 ease-linear' : ''}
              ${phase.bg}
            `}
            style={{ width: `${percent}%` }}
          />
        </div>
      )}

      {data.phase === 'downloading' && (
        <div className="flex items-center gap-3 mt-2 text-xs text-slate-600 dark:text-zinc-400">
          <span className="tabular-nums">{formatPercent(percent)}</span>
          {data.speed && <span className="tabular-nums">{data.speed}</span>}
          {data.eta && <span className="tabular-nums">Quedan {data.eta}</span>}
          {data.size && <span>{data.size}</span>}
        </div>
      )}

      {data.phase === 'complete' && data.filename && data.path && (
        <div className="flex items-center gap-2 mt-2">
          <a
            href={`/api/download?path=${encodeURIComponent(data.path)}`}
            download
            className="
              inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md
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
          <span className="text-xs text-slate-600 dark:text-zinc-400 truncate">
            {data.filename}
          </span>
        </div>
      )}

      {(data.phase === 'error' || data.phase === 'invalid') && (
        <p className="text-xs text-red-700 dark:text-red-400 mt-2 line-clamp-2">
          {data.error || 'No se pudo descargar este enlace'}
        </p>
      )}
    </div>
  );
}

export default function DownloadQueue({
  downloads,
  queueStatus,
  queueDone,
  onClear,
}: DownloadQueueProps) {
  const items: DownloadItem[] = Array.from(downloads.values());

  if (items.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-display text-slate-700 dark:text-zinc-400 uppercase tracking-wider font-semibold">
          Cola de descargas
        </h2>
        <div className="flex items-center gap-3">
          <div aria-live="polite">
            {queueDone ? (
              <span className="text-xs font-display text-accent-800 dark:text-accent-400 font-bold">
                <span aria-hidden="true">✓ </span>Descargas terminadas
              </span>
            ) : (
              queueStatus && (
                <span className="text-xs font-display text-accent-800 dark:text-accent-400 font-bold tabular-nums">
                  {queueStatus.completed}/{queueStatus.total} completados
                </span>
              )
            )}
          </div>
          {queueDone && (
            <button
              type="button"
              onClick={onClear}
              className="min-h-11 sm:min-h-0 px-3 sm:py-1.5 rounded-lg text-xs font-display font-semibold text-slate-800 dark:text-zinc-300 border-2 border-surface-light-500 dark:border dark:border-surface-700 hover:bg-surface-light-200 dark:hover:bg-surface-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-surface-900 transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.97]"
            >
              Borrar cola
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {items.map((item) => (
          <DownloadItemCard key={item.url} data={item} />
        ))}
      </div>
    </div>
  );
}
