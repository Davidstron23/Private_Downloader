import express, { Request, Response } from 'express';
import http from 'http';
import { Server, Socket } from 'socket.io';
import cors from 'cors';
import multer, { FileFilterCallback } from 'multer';
import * as XLSX from 'xlsx';
import path from 'path';
import fs from 'fs';

import {
  downloadAudio,
  getVideoInfo,
  isValidYouTubeUrl,
  checkDependencies,
  SUPPORTED_FORMATS,
  DOWNLOADS_DIR,
  DownloadProgress,
} from './downloader';

// ---- Types ----

interface FileInfo {
  filename: string;
  format: string;
  size: number;
  sizeFormatted: string;
  createdAt: Date;
}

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

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
    const allowedExtensions = ['.csv', '.xlsx', '.xls'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedExtensions.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV and Excel files are allowed'));
    }
  },
});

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
      ? '⚠️ yt-dlp not found. Run: pip install yt-dlp'
      : !deps.ffmpeg
        ? '⚠️ ffmpeg not found. Install ffmpeg for your OS.'
        : '✅ All dependencies ready!',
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

    const audioExtensions = ['.mp3', '.ogg', '.opus', '.m4a', '.wav', '.flac'];

    const files: FileInfo[] = fs
      .readdirSync(DOWNLOADS_DIR)
      .filter((f: string) => audioExtensions.includes(path.extname(f).toLowerCase()))
      .map((f: string) => {
        const stats = fs.statSync(path.join(DOWNLOADS_DIR, f));
        return {
          filename: f,
          format: path.extname(f).replace('.', '').toUpperCase(),
          size: stats.size,
          sizeFormatted: formatBytes(stats.size),
          createdAt: stats.birthtime,
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json(files);
  } catch {
    res.status(500).json({ error: 'Failed to list files' });
  }
});

app.get('/api/download/:filename', (req: Request, res: Response) => {
  const filename = Array.isArray(req.params.filename)
    ? req.params.filename[0]
    : req.params.filename;
  const filepath = path.join(DOWNLOADS_DIR, filename);

  const resolvedPath = path.resolve(filepath);
  const resolvedDownloads = path.resolve(DOWNLOADS_DIR);
  if (!resolvedPath.startsWith(resolvedDownloads)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  if (!fs.existsSync(filepath)) {
    return res.status(404).json({ error: 'File not found' });
  }

  res.download(filepath);
});

app.delete('/api/files/:filename', (req: Request, res: Response) => {
  const filename = Array.isArray(req.params.filename)
    ? req.params.filename[0]
    : req.params.filename;
  const filepath = path.join(DOWNLOADS_DIR, filename);

  const resolvedPath = path.resolve(filepath);
  const resolvedDownloads = path.resolve(DOWNLOADS_DIR);
  if (!resolvedPath.startsWith(resolvedDownloads)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  if (!fs.existsSync(filepath)) {
    return res.status(404).json({ error: 'File not found' });
  }

  try {
    fs.unlinkSync(filepath);
    res.json({ success: true, message: 'File deleted' });
  } catch {
    res.status(500).json({ error: 'Failed to delete file' });
  }
});

app.post('/api/upload', upload.single('file'), (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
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
    const message = err instanceof Error ? err.message : 'Unknown error';
    res.status(500).json({ error: `Failed to parse file: ${message}` });
  }
});

// ---- Socket.IO ----

io.on('connection', (socket: Socket) => {
  console.log(`Client connected: ${socket.id}`);

  let isCancelled = false;

  socket.on('download:start', async (data: DownloadStartData) => {
    const { urls, format = 'mp3' } = data;
    isCancelled = false;

    if (!urls || !Array.isArray(urls) || urls.length === 0) {
      socket.emit('download:error', { error: 'No URLs provided' });
      return;
    }

    const validUrls: string[] = urls.filter((url) => isValidYouTubeUrl(url));
    const invalidUrls: string[] = urls.filter((url) => !isValidYouTubeUrl(url));

    if (invalidUrls.length > 0) {
      socket.emit('download:invalid', { urls: invalidUrls });
    }

    if (validUrls.length === 0) {
      socket.emit('download:error', { error: 'No valid YouTube URLs found' });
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
          title: result.title,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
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

// ---- Utils ----

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// ---- Start ----

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err.message);
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason);
});

server.listen(PORT, () => {
  console.log('');
  console.log('  ╔══════════════════════════════════════════════╗');
  console.log('  ║       🎵 Private Downloader - Backend        ║');
  console.log(`  ║       Running on http://localhost:${PORT}    ║`);
  console.log('  ╚══════════════════════════════════════════════╝');
  console.log('');
});
