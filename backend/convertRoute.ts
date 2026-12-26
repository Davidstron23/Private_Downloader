import { Request, Response } from 'express';
import multer, { FileFilterCallback } from 'multer';
import path from 'path';
import fs from 'fs';

import { DOWNLOADS_DIR } from './downloader';
import { CancelledError } from './cancel';
import { TEMP_DIR } from './prepare';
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
import { formatBytes } from '../shared/size';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const convertUpload = multer({
  storage: multer.diskStorage({ destination: TEMP_DIR }),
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

// Salidas de conversiones en marcha, que aún no tienen por qué existir en disco
const reservedOutputs = new Set<string>();

export const convert = async (req: Request, res: Response) => {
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
