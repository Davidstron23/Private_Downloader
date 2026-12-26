import express, { NextFunction, Request, Response } from 'express';
import http from 'http';
import { Server } from 'socket.io';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { AddressInfo } from 'net';

import { checkDependencies, DOWNLOADS_DIR } from './downloader';
import { TEMP_DIR } from './prepare';
import { convert, convertUpload, HttpError } from './convertRoute';
import { handleConnection } from './queue';
import { jobs, tracked } from './jobs';
import {
  LIBRARY_EXTENSIONS,
  deleteLibraryFiles,
  isValidPathList,
  listLibraryFiles,
  migrateRootFiles,
  resolveLibraryPath,
} from './library';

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

app.get('/api/health', async (req: Request, res: Response) => {
  const deps = await checkDependencies();
  res.json({
    status: 'ok',
    dependencies: deps,
    downloadsDir: DOWNLOADS_DIR,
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

app.post('/api/files/delete', (req: Request, res: Response) => {
  const paths: unknown = req.body?.paths;
  if (!isValidPathList(paths)) {
    return res.status(400).json({ error: 'Rutas no válidas' });
  }

  res.json(deleteLibraryFiles(DOWNLOADS_DIR, paths));
});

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

io.on('connection', handleConnection);

interface StartOptions {
  port: number;
  frontendDir?: string;
}

// Restos de una sesión que no llegó a cerrarse bien: una copia subida puede pesar 4 GB
function removeLeftovers(): void {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
  // De uno en uno: si Windows retiene un fichero, los demás se borran igual
  for (const name of fs.readdirSync(TEMP_DIR)) {
    try {
      fs.rmSync(path.join(TEMP_DIR, name), { recursive: true, force: true });
    } catch (err) {
      console.error('No se pudo borrar un temporal:', err);
    }
  }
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

  // Después de escuchar: un segundo arranque que falla no toca los temporales del primero
  removeLeftovers();

  const realPort = (server.address() as AddressInfo).port;
  console.log(`Running on http://localhost:${realPort}`);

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
