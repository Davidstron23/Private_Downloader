import express, { NextFunction, Request, Response } from 'express';
import http from 'http';
import { Server, Socket } from 'socket.io';
import cors from 'cors';
import multer, { FileFilterCallback } from 'multer';
import * as XLSX from 'xlsx';
import path from 'path';
import fs from 'fs';
import os from 'os';

import {
  downloadAudio,
  getVideoInfo,
  isValidYouTubeUrl,
  checkDependencies,
  SUPPORTED_FORMATS,
  DOWNLOADS_DIR,
  DownloadProgress,
} from './downloader';
import {
  CONVERT_FORMATS,
  MissingAudioError,
  canConvert,
  outputSubdir,
  convertFile,
  conversionOutputName,
  formatKind,
  inputKind,
  isSameFormat,
  probeDuration,
  progressPercent,
} from './converter';
import {
  LIBRARY_EXTENSIONS,
  deleteLibraryFiles,
  isValidPathList,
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

const io = new Server(server, {
  cors: {
    origin: ['http://localhost:5173', 'http://localhost:3000'],
    methods: ['GET', 'POST'],
  },
});

app.use(cors());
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

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
    const allowedExtensions = ['.csv', '.xlsx', '.xls'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedExtensions.includes(ext)) {
      cb(null, true);
    } else {
      cb(new HttpError(400, 'Solo se admiten ficheros CSV y Excel'));
    }
  },
});

const TEMP_UPLOAD_DIR = path.join(os.tmpdir(), 'private-downloader');
fs.mkdirSync(TEMP_UPLOAD_DIR, { recursive: true });

const convertUpload = multer({
  storage: multer.diskStorage({ destination: TEMP_UPLOAD_DIR }),
  limits: { fileSize: 4 * 1024 ** 3 },
  fileFilter: (req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
    if (inputKind(fixFilename(file.originalname)) !== null) {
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

const PORT: number = parseInt(process.env.PORT || '3007', 10);

// ---- HTTP Routes ----

app.get('/api/health', async (req: Request, res: Response) => {
  const deps = await checkDependencies();
  res.json({
    status: 'ok',
    dependencies: deps,
    formats: SUPPORTED_FORMATS,
    downloadsDir: DOWNLOADS_DIR,
    message: !deps.ytdlp
      ? '⚠️ No se encuentra yt-dlp. Instálalo con pip install yt-dlp o descarga el ejecutable de yt-dlp'
      : !deps.ffmpeg
        ? '⚠️ No se encuentra ffmpeg. Instálalo para tu sistema operativo.'
        : '✅ Todas las dependencias están listas',
  });
});

app.get('/api/formats', (req: Request, res: Response) => {
  res.json(SUPPORTED_FORMATS);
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

app.post('/api/upload', upload.single('file'), (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No se ha enviado ningún fichero' });
    }

    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rows: unknown[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });

    const urls: string[] = [];
    for (const row of rows) {
      for (const cell of row) {
        if (typeof cell === 'string' && isValidYouTubeUrl(cell.trim())) {
          urls.push(cell.trim());
        }
      }
    }

    const uniqueUrls: string[] = [...new Set(urls)];

    res.json({
      success: true,
      filename: req.file.originalname,
      totalRows: rows.length,
      urlsFound: uniqueUrls.length,
      urls: uniqueUrls,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    res.status(500).json({ error: `No se pudo leer el fichero: ${message}` });
  }
});

app.post('/api/convert', convertUpload.single('file'), async (req: Request, res: Response) => {
  const file = req.file;
  if (!file) {
    return res.status(400).json({ error: 'No se ha enviado ningún fichero' });
  }

  try {
    const format = req.body?.format;
    if (typeof format !== 'string' || !CONVERT_FORMATS.includes(format)) {
      return res.status(400).json({ error: 'Formato de destino no válido' });
    }

    const originalName = fixFilename(file.originalname);
    const kind = inputKind(originalName);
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
    const filename = conversionOutputName(originalName, format, outDir);

    // A partir de aquí la respuesta es un stream NDJSON: un evento JSON por línea.
    const duration = await probeDuration(file.path);
    res.status(200);
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    // Si el cliente se va, ffmpeg termina igualmente (cancelar queda fuera de alcance).
    const send = (event: object): void => {
      if (res.writableEnded || res.destroyed) return;
      res.write(JSON.stringify(event) + '\n');
    };

    let lastPercent: number | null = null;
    const sendPercent = (percent: number | null): void => {
      if (percent !== null && percent === lastPercent) return;
      lastPercent = percent;
      send({ type: 'progress', percent });
    };

    sendPercent(duration === null ? null : 0);

    try {
      await convertFile(file.path, path.join(outDir, filename), format, (seconds) => {
        const percent = progressPercent(seconds, duration);
        if (percent !== null) sendPercent(percent);
      });
    } catch (err) {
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
    send({ type: 'done', filename, path: `${subdir}/${filename}` });
    res.end();
  } finally {
    fs.rm(file.path, { force: true }, () => {});
  }
});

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

  let isCancelled = false;

  socket.on('download:start', async (data: DownloadStartData) => {
    const { urls, format = 'mp3' } = data;
    isCancelled = false;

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

    socket.emit('queue:status', {
      total: validUrls.length,
      completed: 0,
      current: 0,
    });

    for (let i = 0; i < validUrls.length; i++) {
      if (isCancelled) {
        socket.emit('queue:cancelled', { completedBefore: i });
        break;
      }

      const url = validUrls[i];

      socket.emit('queue:status', {
        total: validUrls.length,
        completed: i,
        current: i + 1,
      });

      try {
        try {
          console.log('Getting video info...');
          const info = await getVideoInfo(url);
          console.log(`Got info: ${info.title}`);
          socket.emit('download:info', {
            url,
            title: info.title,
            duration: info.duration,
          });
        } catch (infoErr) {
          console.log('⚠️ Video info failed, continuing...', infoErr);
          // Metadata failed, continue anyway
        }

        const result = await downloadAudio(url, format, (progress: DownloadProgress) => {
          socket.emit('download:progress', { url, ...progress });
        });

        socket.emit('download:complete', {
          url,
          filename: result.filename,
          path: result.path,
          title: result.title,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Error desconocido';
        socket.emit('download:error', {
          url,
          error: message,
        });
      }
    }

    if (!isCancelled) {
      socket.emit('queue:done', { total: validUrls.length });
    }
  });

  socket.on('download:cancel', () => {
    isCancelled = true;
    console.log(`Download cancelled by ${socket.id}`);
  });

  socket.on('disconnect', () => {
    isCancelled = true;
    console.log(`Client disconnected: ${socket.id}`);
  });
});

// ---- Start ----

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err.message);
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason);
});

fs.mkdirSync(path.join(DOWNLOADS_DIR, 'Audio'), { recursive: true });
fs.mkdirSync(path.join(DOWNLOADS_DIR, 'Video'), { recursive: true });
fs.mkdirSync(path.join(DOWNLOADS_DIR, 'Converted', 'Audio'), { recursive: true });
fs.mkdirSync(path.join(DOWNLOADS_DIR, 'Converted', 'Video'), { recursive: true });
const migrated = migrateRootFiles(DOWNLOADS_DIR);
if (migrated > 0) {
  console.log(`Moved ${migrated} file(s) from downloads/ into Audio/ and Video/`);
}

server.listen(PORT, () => {
  console.log('');
  console.log('  ╔══════════════════════════════════════════════╗');
  console.log('  ║       🎵 Private Downloader - Backend        ║');
  console.log(`  ║       Running on http://localhost:${PORT}    ║`);
  console.log('  ╚══════════════════════════════════════════════╝');
  console.log('');
});
