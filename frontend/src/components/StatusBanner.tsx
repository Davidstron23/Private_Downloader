import { statusPillState } from '../ui';
import { CheckStroke } from './icons';

interface StatusBannerProps {
  isConnected: boolean;
  serverStatus: {
    status: string;
    dependencies: { ytdlp: boolean; ffmpeg: boolean };
    message: string;
  } | null;
}

function DependencyCheck({ name, ok }: { name: string; ok: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 ${ok ? '' : 'text-danger'}`}>
      {name}
      {ok ? (
        <>
          <CheckStroke size={13} className="text-ok" />
          <span className="sr-only">instalado</span>
        </>
      ) : (
        ': ✗ no encontrado'
      )}
    </span>
  );
}

// Pastilla de estado del servidor y de las dependencias (yt-dlp, ffmpeg)
export default function StatusBanner({ isConnected, serverStatus }: StatusBannerProps) {
  const state = statusPillState(isConnected, serverStatus);

  if (state.tone === 'connecting') {
    return (
      <div role="status" className="status-pill">
        <span aria-hidden="true" className="led is-warn" />
        <span className="font-sans text-[12.5px] font-medium text-ink">{state.label}</span>
      </div>
    );
  }

  if (state.tone === 'checking') {
    return (
      <div role="status" className="status-pill">
        <span aria-hidden="true" className="led is-warn" />
        <span className="font-sans text-[12.5px] font-medium text-ink">{state.label}</span>
        <span>yt-dlp comprobando…</span>
        <span>ffmpeg comprobando…</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div role="status" className="status-pill">
        <span aria-hidden="true" className={`led ${state.tone === 'ok' ? '' : 'is-danger'}`} />
        <span
          className={`font-sans text-[12.5px] font-medium ${state.tone === 'ok' ? 'text-ink' : 'text-danger'}`}
        >
          {state.label}
        </span>
        <DependencyCheck name="yt-dlp" ok={state.ytdlp} />
        <DependencyCheck name="ffmpeg" ok={state.ffmpeg} />
      </div>
      {!state.ytdlp && (
        <span className="text-xs text-muted">
          → Descarga el ejecutable de yt-dlp y ponlo en el PATH, o indica su ruta en{' '}
          <code className="mono rounded-sm bg-well px-1.5 py-0.5 text-ink">YTDLP_PATH</code>
        </span>
      )}
      {!state.ffmpeg && (
        <span className="text-xs text-muted">→ Instala ffmpeg para tu sistema operativo</span>
      )}
    </div>
  );
}
