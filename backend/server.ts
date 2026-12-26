import express, { NextFunction, Request, Response } from 'express';
import http from 'http';
import { Server, Socket } from 'socket.io';
import multer, { FileFilterCallback } from 'multer';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { AddressInfo } from 'net';

import { downloadAudio, checkDependencies, DOWNLOADS_DIR, DownloadProgress } from './downloader';
import { CancelledError } from './cancel';
import { createPreparer, INFO_DIR } from './prepare';
import { isValidYouTubeUrl } from '../shared/youtube';
import { fileKind } from '../shared/formats';
import {
  CONVERT_FORMATS,
  MissingAudioError,
  canConvert,
  outputSubdir,
  convertFile,
  conversionOutputName,
  formatKind,
  isSameFormat,
  probeMedia,
  progressPercent,
} from './converter';
import {
  LIBRARY_EXTENSIONS,
  deleteLibraryFiles,
  isValidPathList,
  formatBytes,
  listLibraryFiles,
  migrateRootFiles,
  resolveLibraryPath,
} from './library';

// ---- Types ----

interface DownloadStartData {
  urls: string[];
  format?: string;
}

// ---- Setup ----

const app = express();
const server = http.createServer(app);

// Las webs que visita el usuario también pueden llamar a localhost: solo se atiende a páginas
// servidas desde este ordenador. Mirar Host frena los dominios ajenos que apuntan a 127.0.0.1.
function isLocalRequest({ host, origin }: http.IncomingHttpHeaders): boolean {
  return [`http://${host}`, origin ?? 'http://localhost'].every(
    (url) => URL.canParse(url) && ['localhost', '127.0.0.1'].includes(new URL(url).hostname),
  );
}

const io = new Server(server, {
  allowRequest: (req, callback) => callback(null, isLocalRequest(req.headers)),
});

app.use((req: Request, res: Response, next: NextFunction) => {
  if (!isLocalRequest(req.headers)) {
    return res.status(403).json({ error: 'Acceso denegado' });
  }
  next();
});
app.use(express.json());

// Error de validación con el código HTTP que debe recibir el cliente.
class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const TEMP_UPLOAD_DIR = path.join(os.tmpdir(), 'private-downloader');
fs.mkdirSync(TEMP_UPLOAD_DIR, { recursive: true });

const convertUpload = multer({
  storage: multer.diskStorage({ destination: TEMP_UPLOAD_DIR }),
  limits: { fileSize: 4 * 1024 ** 3 },
  fileFilter: (req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
    if (fileKind(fixFilename(file.originalname)) !== null) {
      cb(null, true);
    } else {
      cb(new HttpError(400, 'Solo se pueden convertir ficheros de audio o vídeo'));
    }
  },
});

// multer 2 entrega el nombre original decodificado como latin1.
function fixFilename(name: string): string {
  return Buffer.from(name, 'latin1').toString('utf8');
}

// Descargas y conversiones en marcha, para esperar a que limpien al cerrar.
const jobs = new Set<Promise<unknown>>();

function tracked<A extends unknown[]>(handler: (...args: A) => Promise<unknown>) {
  return (...args: A): Promise<unknown> => {
    const job = handler(...args).finally(() => jobs.delete(job));
    jobs.add(job);
    return job;
  };
}

// ---- HTTP Routes ----

app.get('/api/health', async (req: Request, res: Response) => {
  const deps = await checkDependencies();
  res.json({
    status: 'ok',
    dependencies: deps,
    downloadsDir: DOWNLOADS_DIR,
    message: !deps.ytdlp
      ? '⚠️ No se encuentra yt-dlp. Descarga el ejecutable y ponlo en el PATH, o indica su ruta en YTDLP_PATH'
      : !deps.ffmpeg
        ? '⚠️ No se encuentra ffmpeg. Instálalo para tu sistema operativo.'
        : '✅ Todas las dependencias están listas',
  });
});

app.get('/api/files', (req: Request, res: Response) => {
  try {
    if (!fs.existsSync(DOWNLOADS_DIR)) {
      return res.json([]);
    }

    const files = listLibraryFiles(DOWNLOADS_DIR);

    res.json(files);
  } catch {
    res.status(500).json({ error: 'No se pudo listar los ficheros' });
  }
});

// Valida el parámetro `path` y devuelve la ruta absoluta, o responde con el error y devuelve null.
function resolveRequestedFile(req: Request, res: Response): string | null {
  const relPath = req.query.path;
  if (typeof relPath !== 'string' || !relPath) {
    res.status(400).json({ error: 'Falta la ruta' });
    return null;
  }

  const filepath = resolveLibraryPath(DOWNLOADS_DIR, relPath);
  if (!filepath || !LIBRARY_EXTENSIONS.includes(path.extname(filepath).toLowerCase())) {
    res.status(403).json({ error: 'Acceso denegado' });
    return null;
  }

  if (!fs.existsSync(filepath)) {
    res.status(404).json({ error: 'Fichero no encontrado' });
    return null;
  }

  return filepath;
}

app.get('/api/download', (req: Request, res: Response) => {
  const filepath = resolveRequestedFile(req, res);
  if (!filepath) return;

  res.download(filepath);
});

app.delete('/api/files', (req: Request, res: Response) => {
  const filepath = resolveRequestedFile(req, res);
  if (!filepath) return;

  try {
    fs.unlinkSync(filepath);
    res.json({ success: true, message: 'Fichero borrado' });
  } catch {
    res.status(500).json({ error: 'No se pudo borrar el fichero' });
  }
});

// Borrado múltiple: devuelve qué ficheros se borraron y cuáles fallaron.
app.post('/api/files/delete', (req: Request, res: Response) => {
  const paths: unknown = req.body?.paths;
  if (!isValidPathList(paths)) {
    return res.status(400).json({ error: 'Rutas no válidas' });
  }

  res.json(deleteLibraryFiles(DOWNLOADS_DIR, paths));
});

// Salidas de conversiones en marcha, que aún no tienen por qué existir en disco
const reservedOutputs = new Set<string>();

const convert = async (req: Request, res: Response) => {
  const file = req.file;
  if (!file) {
    return res.status(400).json({ error: 'No se ha enviado ningún fichero' });
  }

  let reserved: string | undefined;
  try {
    const format = req.body?.format;
    if (typeof format !== 'string' || !CONVERT_FORMATS.includes(format)) {
      return res.status(400).json({ error: 'Formato de destino no válido' });
    }

    const originalName = fixFilename(file.originalname);
    const kind = fileKind(originalName);
    const outKind = formatKind(format);
    if (kind === null || outKind === undefined || !canConvert(kind, outKind)) {
      return res.status(400).json({ error: 'No se puede convertir un audio a vídeo' });
    }
    if (isSameFormat(originalName, format)) {
      return res.status(400).json({ error: 'El fichero ya está en ese formato' });
    }

    // La carpeta depende del tipo de salida: extraer audio de un vídeo va a Audio.
    const subdir = outputSubdir(format);
    const outDir = path.join(DOWNLOADS_DIR, subdir);
    fs.mkdirSync(outDir, { recursive: true });
    // En minúsculas porque Windows no distingue mayúsculas
    const keyOf = (name: string): string => path.join(outDir, name).toLowerCase();
    const filename = conversionOutputName(originalName, format, outDir, (name) =>
      reservedOutputs.has(keyOf(name)),
    );
    reserved = keyOf(filename);
    reservedOutputs.add(reserved);

    // A partir de aquí la respuesta es un stream NDJSON: un evento JSON por línea.
    const info = await probeMedia(file.path);
    const { duration } = info;
    res.status(200);
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    // Si el cliente se va o cancela antes de terminar la respuesta, se mata ffmpeg y se borra la salida.
    const ac = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) ac.abort();
    });
    // El cliente pudo irse mientras se medía la duración, antes de escuchar 'close'
    if (res.destroyed) ac.abort();
    const send = (event: object): void => {
      if (res.writableEnded || res.destroyed) return;
      res.write(JSON.stringify(event) + '\n');
    };

    let lastPercent: number | null = null;
    const sendPercent = (percent: number | null): void => {
      // ffmpeg a veces informa de un tiempo anterior: la barra no debe retroceder
      if (percent !== null && lastPercent !== null && percent <= lastPercent) return;
      lastPercent = percent;
      send({ type: 'progress', percent });
    };

    sendPercent(duration === null ? null : 0);

    const outPath = path.join(outDir, filename);
    let size: number;
    try {
      await convertFile(
        file.path,
        outPath,
        format,
        info,
        (seconds) => {
          const percent = progressPercent(seconds, duration);
          if (percent !== null) sendPercent(percent);
        },
        ac.signal,
      );
      ({ size } = await fs.promises.stat(outPath));
    } catch (err) {
      if (err instanceof CancelledError) {
        console.log('Conversion cancelled');
        res.end();
        return;
      }
      console.error('Conversion failed:', err);
      send({
        type: 'error',
        error:
          err instanceof MissingAudioError
            ? 'El vídeo no tiene pista de audio'
            : 'No se pudo convertir el fichero',
      });
      res.end();
      return;
    }

    if (duration !== null && lastPercent !== 100) sendPercent(100);
    send({
      type: 'done',
      filename,
      path: `${subdir}/${filename}`,
      size,
      sizeFormatted: formatBytes(size),
    });
    res.end();
  } finally {
    if (reserved) reservedOutputs.delete(reserved);
    await fs.promises.rm(file.path, { force: true }).catch(() => {});
  }
};

app.post('/api/convert', convertUpload.single('file'), tracked(convert));

// startServer monta aquí la página compilada: tiene que ir antes del manejador de errores, que va el último.
const frontendRouter = express.Router();
app.use(frontendRouter);

// Errores de multer y de los filtros: JSON en vez de la traza HTML de Express.
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) return next(err);
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'El fichero es demasiado grande' });
    }
    return res.status(400).json({ error: 'Fichero no válido' });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Error interno' });
});

// ---- Socket.IO ----

io.on('connection', (socket: Socket) => {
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
});

// ---- Start ----

interface StartOptions {
  port: number;
  frontendDir?: string;
}

function listen(port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
}

export async function startServer({
  port,
  frontendDir,
}: StartOptions): Promise<{ port: number; close: () => Promise<void> }> {
  if (frontendDir) {
    frontendRouter.use(express.static(frontendDir));
  }

  fs.mkdirSync(path.join(DOWNLOADS_DIR, 'Audio'), { recursive: true });
  fs.mkdirSync(path.join(DOWNLOADS_DIR, 'Video'), { recursive: true });
  fs.mkdirSync(path.join(DOWNLOADS_DIR, 'Converted', 'Audio'), { recursive: true });
  fs.mkdirSync(path.join(DOWNLOADS_DIR, 'Converted', 'Video'), { recursive: true });
  // Restos de una sesión que no llegó a cerrarse bien
  try {
    fs.rmSync(INFO_DIR, { recursive: true, force: true });
  } catch (err) {
    // Windows puede tener un fichero retenido: no es motivo para no arrancar
    console.error('No se pudieron borrar los temporales:', err);
  }
  const migrated = migrateRootFiles(DOWNLOADS_DIR);
  if (migrated > 0) {
    console.log(`Moved ${migrated} file(s) from downloads/ into Audio/ and Video/`);
  }

  try {
    await listen(port);
  } catch (err) {
    // Solo con la página incluida: en desarrollo, Vite busca el backend en el puerto fijo.
    if (!frontendDir || (err as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw err;
    await listen(0);
  }

  const realPort = (server.address() as AddressInfo).port;
  console.log('');
  console.log('  ╔══════════════════════════════════════════════╗');
  console.log('  ║       🎵 Private Downloader - Backend        ║');
  console.log(`  ║       Running on http://localhost:${realPort}    ║`);
  console.log('  ╚══════════════════════════════════════════════╝');
  console.log('');

  return {
    port: realPort,
    // Al cortar las conexiones, cada descarga o conversión se cancela y borra sus restos.
    close: async () => {
      const closed = io.close();
      server.closeAllConnections();
      await closed;
      await Promise.allSettled(jobs);
    },
  };
}
