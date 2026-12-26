import { Socket } from 'socket.io';

import { downloadAudio, DownloadProgress } from './downloader';
import { CancelledError } from './cancel';
import { createPreparer } from './prepare';
import { tracked } from './jobs';
import { isValidYouTubeUrl } from '../shared/youtube';

interface DownloadStartData {
  urls: string[];
  format?: string;
}

export function handleConnection(socket: Socket): void {
  console.log(`Client connected: ${socket.id}`);

  let controller: AbortController | null = null;
  const preparer = createPreparer();

  const startDownload = async (data: DownloadStartData) => {
    const { urls, format = 'mp3' } = data;
    controller?.abort();
    const ac = new AbortController();
    controller = ac;
    // Si ya empezó otra cola, esta se calla: su aviso marcaría como canceladas las descargas nuevas
    const emitCancelled = (completedBefore: number): void => {
      if (controller === ac) socket.emit('queue:cancelled', { completedBefore });
    };

    if (!urls || !Array.isArray(urls) || urls.length === 0) {
      socket.emit('download:error', { error: 'No se han indicado enlaces' });
      return;
    }

    const validUrls: string[] = urls.filter((url) => isValidYouTubeUrl(url));
    const invalidUrls: string[] = urls.filter((url) => !isValidYouTubeUrl(url));

    if (invalidUrls.length > 0) {
      socket.emit('download:invalid', { urls: invalidUrls });
    }

    if (validUrls.length === 0) {
      socket.emit('download:error', { error: 'No hay enlaces de YouTube válidos' });
      return;
    }

    preparer.hold(validUrls);

    socket.emit('queue:status', {
      total: validUrls.length,
      completed: 0,
      current: 0,
    });

    for (let i = 0; i < validUrls.length; i++) {
      if (ac.signal.aborted) {
        emitCancelled(i);
        break;
      }

      const url = validUrls[i];

      socket.emit('queue:status', {
        total: validUrls.length,
        completed: i,
        current: i + 1,
      });

      try {
        const infoFile = await preparer.take(url, ac.signal);
        const result = await downloadAudio(
          url,
          format,
          (progress: DownloadProgress) => {
            socket.emit('download:progress', { url, ...progress });
          },
          ac.signal,
          ({ title, duration }) => {
            console.log(`Got info: ${title}`);
            socket.emit('download:info', { url, title, duration });
          },
          infoFile,
        );

        socket.emit('download:complete', {
          url,
          filename: result.filename,
          path: result.path,
          title: result.title,
        });
      } catch (err) {
        if (err instanceof CancelledError) {
          emitCancelled(i);
          break;
        }
        const message = err instanceof Error ? err.message : 'Error desconocido';
        socket.emit('download:error', {
          url,
          error: message,
        });
      }
    }

    // Solo la última cola suelta lo retenido
    if (controller === ac) preparer.hold([]);

    if (!ac.signal.aborted) {
      socket.emit('queue:done', { total: validUrls.length });
    }
  };

  socket.on('download:start', tracked(startDownload));

  socket.on('download:prepare', (data?: { urls?: unknown }) => preparer.update(data?.urls));

  const closePreparer = tracked(() => preparer.close());

  socket.on('download:cancel', () => {
    controller?.abort();
    console.log(`Download cancelled by ${socket.id}`);
  });

  socket.on('disconnect', () => {
    controller?.abort();
    void closePreparer();
    console.log(`Client disconnected: ${socket.id}`);
  });
}
