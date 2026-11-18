interface StatusBannerProps {
  isConnected: boolean;
  serverStatus: {
    status: string;
    dependencies: { ytdlp: boolean; ffmpeg: boolean };
    message: string;
  } | null;
}

export default function StatusBanner({ isConnected, serverStatus }: StatusBannerProps) {
  if (!serverStatus) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 px-4 py-2 rounded-lg bg-orange-50 dark:bg-surface-800 border-2 border-orange-500 dark:border-surface-700 text-sm"
      >
        <span aria-hidden="true" className="relative flex h-2.5 w-2.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-warn opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-warn"></span>
        </span>
        <span className="text-orange-800 dark:text-zinc-400">Conectando con el servidor…</span>
      </div>
    );
  }

  const deps = serverStatus.dependencies || {};
  const allGood = isConnected && deps.ytdlp && deps.ffmpeg;

  return (
    <div
      role="status"
      className={`
        flex flex-wrap items-center gap-3 px-4 py-2.5 rounded-lg text-sm
        transition-all duration-300
        ${
          allGood
            ? 'bg-accent-200 dark:bg-accent-500/5 border-2 border-accent-600 dark:border dark:border-accent-500/20 text-accent-800 dark:text-accent-400'
            : 'bg-red-100 dark:bg-danger/5 border-2 border-red-600 dark:border dark:border-danger/20 text-red-800 dark:text-red-400'
        }
      `}
    >
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="relative flex h-2.5 w-2.5">
          {allGood && (
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent-500 opacity-75"></span>
          )}
          <span
            className={`relative inline-flex rounded-full h-2.5 w-2.5 ${allGood ? 'bg-accent-500' : 'bg-danger'}`}
          ></span>
        </span>
        <span>{isConnected ? 'Conectado' : 'Desconectado'}</span>
      </div>

      <span aria-hidden="true" className="text-surface-light-400 dark:text-surface-600">
        |
      </span>

      <span
        className={
          deps.ytdlp ? 'text-accent-800 dark:text-accent-500/70' : 'text-red-800 dark:text-red-400'
        }
      >
        yt-dlp:{' '}
        {deps.ytdlp ? (
          <>
            <span aria-hidden="true">✓</span>
            <span className="sr-only">instalado</span>
          </>
        ) : (
          '✗ no encontrado'
        )}
      </span>

      <span
        className={
          deps.ffmpeg ? 'text-accent-800 dark:text-accent-500/70' : 'text-red-800 dark:text-red-400'
        }
      >
        ffmpeg:{' '}
        {deps.ffmpeg ? (
          <>
            <span aria-hidden="true">✓</span>
            <span className="sr-only">instalado</span>
          </>
        ) : (
          '✗ no encontrado'
        )}
      </span>

      {!deps.ytdlp && (
        <span className="text-xs text-slate-700 dark:text-zinc-400 ml-2">
          → Instala yt-dlp:{' '}
          <code className="bg-slate-200 dark:bg-surface-800 px-1.5 py-0.5 rounded font-display text-xs font-semibold">
            pip install yt-dlp
          </code>
        </span>
      )}
      {!deps.ffmpeg && (
        <span className="text-xs text-slate-700 dark:text-zinc-400 ml-2">
          → Instala ffmpeg para tu sistema operativo
        </span>
      )}
    </div>
  );
}
