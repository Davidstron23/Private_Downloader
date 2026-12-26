import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { markCancelled } from '../queue';
import { invalidateLibrary } from '../libraryCache';

// ---- Types ----

export interface DownloadItem {
  url: string;
  title?: string;
  duration?: number;
  phase:
    | 'pending'
    | 'starting'
    | 'downloading'
    | 'converting'
    | 'complete'
    | 'error'
    | 'invalid'
    | 'cancelled';
  percent: number;
  speed?: string;
  eta?: string;
  size?: string;
  filename?: string;
  path?: string;
  error?: string;
}

interface QueueStatus {
  total: number;
  completed: number;
  current: number;
}

interface ServerStatus {
  status: string;
  dependencies: { ytdlp: boolean; ffmpeg: boolean };
  message: string;
}

interface DownloadInfoEvent {
  url: string;
  title: string;
  duration: number;
}

interface DownloadProgressEvent {
  url: string;
  phase: DownloadItem['phase'];
  percent: number;
  speed?: string;
  eta?: string;
  size?: string;
}

interface DownloadCompleteEvent {
  url: string;
  filename: string;
  path: string;
  title: string;
}

interface DownloadErrorEvent {
  url?: string;
  error: string;
}

export interface UseSocketReturn {
  isConnected: boolean;
  downloads: Map<string, DownloadItem>;
  queueStatus: QueueStatus | null;
  queueDone: boolean;
  serverStatus: ServerStatus | null;
  startDownload: (urls: string[], format?: string) => void;
  prepareDownload: (urls: string[]) => void;
  cancelDownload: () => void;
  clearDownloads: () => void;
}

// ---- Hook ----

export function useSocket(): UseSocketReturn {
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [downloads, setDownloads] = useState<Map<string, DownloadItem>>(new Map());
  const [queueStatus, setQueueStatus] = useState<QueueStatus | null>(null);
  const [serverStatus, setServerStatus] = useState<ServerStatus | null>(null);
  const [queueDone, setQueueDone] = useState<boolean>(false);

  const socketRef = useRef<Socket | null>(null);
  // Lista que el servidor ya conoce en esta conexión ('' = ninguna)
  const preparedRef = useRef<string>('');

  useEffect(() => {
    const socket: Socket = io({
      transports: ['websocket', 'polling'],
    });

    socketRef.current = socket;

    // Cualquier aviso del servidor puede significar ficheros nuevos o borrados
    socket.onAny(invalidateLibrary);

    socket.on('connect', () => {
      invalidateLibrary();
      console.log('✅ Connected to server');
      preparedRef.current = '';
      setIsConnected(true);
      fetch('/api/health')
        .then((res) => res.json())
        .then((data: ServerStatus) => setServerStatus(data))
        .catch(() =>
          setServerStatus({
            status: 'error',
            dependencies: { ytdlp: false, ffmpeg: false },
            message: 'No se puede conectar con el servidor',
          }),
        );
    });

    socket.on('disconnect', () => {
      console.log('❌ Disconnected from server');
      setIsConnected(false);
      setServerStatus(null);
      // El servidor cancela la cola al desconectar y ya no puede avisar
      setDownloads((prev) => markCancelled(prev));
      setQueueStatus(null);
    });

    socket.on('download:info', ({ url, title, duration }: DownloadInfoEvent) => {
      setDownloads((prev) => {
        const next = new Map(prev);
        next.set(url, { ...next.get(url)!, url, title, duration, phase: 'starting', percent: 0 });
        return next;
      });
    });

    socket.on(
      'download:progress',
      ({ url, phase, percent, speed, eta, size }: DownloadProgressEvent) => {
        setDownloads((prev) => {
          const next = new Map(prev);
          next.set(url, { ...next.get(url)!, url, phase, percent, speed, eta, size });
          return next;
        });
      },
    );

    socket.on('download:complete', ({ url, filename, path, title }: DownloadCompleteEvent) => {
      setDownloads((prev) => {
        const next = new Map(prev);
        next.set(url, {
          ...next.get(url)!,
          url,
          phase: 'complete',
          percent: 100,
          filename,
          path,
          title,
        });
        return next;
      });
    });

    socket.on('download:error', ({ url, error }: DownloadErrorEvent) => {
      setDownloads((prev) => {
        const next = new Map(prev);
        if (url) {
          next.set(url, { ...next.get(url)!, url, phase: 'error', error });
        }
        return next;
      });
    });

    socket.on('download:invalid', ({ urls }: { urls: string[] }) => {
      urls.forEach((url) => {
        setDownloads((prev) => {
          const next = new Map(prev);
          next.set(url, {
            url,
            phase: 'invalid',
            percent: 0,
            error: 'No es un enlace de YouTube válido',
          });
          return next;
        });
      });
    });

    socket.on('queue:status', (status: QueueStatus) => {
      setQueueStatus(status);
      setQueueDone(false);
    });

    socket.on('queue:done', () => {
      setQueueDone(true);
      setQueueStatus(null);
    });

    socket.on('queue:cancelled', () => {
      setDownloads((prev) => markCancelled(prev));
      setQueueDone(false);
      setQueueStatus(null);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const startDownload = useCallback((urls: string[], format: string = 'mp3') => {
    if (!socketRef.current) return;

    setDownloads(new Map());
    setQueueDone(false);

    const initial = new Map<string, DownloadItem>();
    urls.forEach((url) => {
      initial.set(url, { url, phase: 'pending', percent: 0 });
    });
    setDownloads(initial);

    preparedRef.current = urls.join('\n');
    socketRef.current.emit('download:start', { urls, format });
  }, []);

  // Adelanta trabajo en el servidor antes de pulsar Descargar; no espera respuesta.
  const prepareDownload = useCallback((urls: string[]) => {
    const socket = socketRef.current;
    const key = urls.join('\n');
    // Sin conexión, socket.io encolaría el evento y llegaría tarde
    if (!socket?.connected || key === preparedRef.current) return;
    preparedRef.current = key;
    socket.emit('download:prepare', { urls });
  }, []);

  const cancelDownload = useCallback(() => {
    if (!socketRef.current) return;
    socketRef.current.emit('download:cancel');
  }, []);

  const clearDownloads = useCallback(() => {
    setDownloads(new Map());
    setQueueStatus(null);
    setQueueDone(false);
  }, []);

  return {
    isConnected,
    downloads,
    queueStatus,
    queueDone,
    serverStatus,
    startDownload,
    prepareDownload,
    cancelDownload,
    clearDownloads,
  };
}
