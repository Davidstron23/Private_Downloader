import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  buildConvertArgs,
  conversionOutputName,
  formatKind,
  inputKind,
  isSameFormat,
  canConvert,
  outputSubdir,
  isMissingAudioError,
  parseProgressTime,
  progressPercent,
  parseProbe,
  NO_INFO,
  type MediaInfo,
  type StreamInfo,
} from './converter';

describe('canConvert', () => {
  it('permite audio a audio, vídeo a vídeo y vídeo a audio, pero no audio a vídeo', () => {
    expect(canConvert('audio', 'audio')).toBe(true);
    expect(canConvert('video', 'video')).toBe(true);
    expect(canConvert('video', 'audio')).toBe(true);
    expect(canConvert('audio', 'video')).toBe(false);
  });
});

describe('outputSubdir', () => {
  it('depende del tipo del formato de salida', () => {
    expect(outputSubdir('mp3')).toBe('Converted/Audio');
    expect(outputSubdir('flac')).toBe('Converted/Audio');
    expect(outputSubdir('mp4')).toBe('Converted/Video');
    expect(outputSubdir('mkv')).toBe('Converted/Video');
  });
});

describe('isMissingAudioError', () => {
  it('detecta que el vídeo no tiene pista de audio', () => {
    expect(isMissingAudioError('Output file #0 does not contain any stream')).toBe(true);
    expect(isMissingAudioError('Output file does not contain any stream')).toBe(true);
  });

  it('es false para otros errores', () => {
    expect(isMissingAudioError('Invalid data found when processing input')).toBe(false);
    expect(isMissingAudioError('')).toBe(false);
  });
});

describe('buildConvertArgs (vídeo a audio)', () => {
  it('añade -vn al extraer el audio de un vídeo', () => {
    expect(buildConvertArgs('in.mp4', 'out.mp3', 'mp3')).toContain('-vn');
  });
});

describe('buildConvertArgs', () => {
  it('convierte a MP3 sin vídeo y con la salida al final', () => {
    const args = buildConvertArgs('in.wav', 'out.mp3', 'mp3');

    expect(args.slice(args.indexOf('-i'), args.indexOf('-i') + 2)).toEqual(['-i', 'in.wav']);
    expect(args).toContain('-vn');
    expect(args.slice(args.indexOf('-c:a'), args.indexOf('-c:a') + 2)).toEqual([
      '-c:a',
      'libmp3lame',
    ]);
    expect(args.slice(args.indexOf('-q:a'), args.indexOf('-q:a') + 2)).toEqual(['-q:a', '0']);
    expect(args).toContain('-n');
    expect(args).not.toContain('-y');
    expect(args[args.length - 1]).toBe('out.mp3');
  });
});

describe('buildConvertArgs (códecs)', () => {
  it('cada formato usa su códec y su calidad', () => {
    const esperado: Record<string, string[]> = {
      ogg: ['-c:a', 'libvorbis', '-q:a', '6'],
      opus: ['-c:a', 'libopus', '-b:a', '192k'],
      m4a: ['-c:a', 'aac', '-b:a', '256k'],
      flac: ['-c:a', 'flac'],
      wav: ['-c:a', 'pcm_s16le'],
    };
    for (const [format, opciones] of Object.entries(esperado)) {
      const args = buildConvertArgs('in.mp3', 'out', format);
      const inicio = args.indexOf('-c:a');
      expect(args.slice(inicio, inicio + opciones.length), format).toEqual(opciones);
      expect(args[args.length - 1]).toBe('out');
    }
  });
});

describe('buildConvertArgs (vídeo)', () => {
  it('mp4 usa x264 y aac con faststart y sin -vn', () => {
    const args = buildConvertArgs('in.mkv', 'out.mp4', 'mp4');
    expect(args).not.toContain('-vn');
    expect(args).toContain('libx264');
    expect(args).toContain('aac');
    expect(args).toContain('+faststart');
    expect(args.slice(0, 3)).toEqual(['-n', '-i', 'in.mkv']);
    expect(args[args.length - 1]).toBe('out.mp4');
  });

  it('webm usa VP9 y opus', () => {
    const args = buildConvertArgs('in.mp4', 'out.webm', 'webm');
    expect(args).not.toContain('-vn');
    expect(args).toContain('libvpx-vp9');
    expect(args).toContain('libopus');
  });

  it('mkv copia los flujos sin recodificar', () => {
    const args = buildConvertArgs('in.mp4', 'out.mkv', 'mkv');
    expect(args).not.toContain('-vn');
    expect(args.slice(args.indexOf('-c'), args.indexOf('-c') + 2)).toEqual(['-c', 'copy']);
  });
});

describe('inputKind', () => {
  it('distingue audio y vídeo sin importar mayúsculas', () => {
    for (const name of ['a.mp3', 'a.WAV', 'a.flac', 'a.m4a', 'a.ogg', 'a.opus', 'a.aac', 'a.Wma']) {
      expect(inputKind(name), name).toBe('audio');
    }
    for (const name of ['a.mp4', 'a.WEBM', 'a.mkv', 'a.mov', 'a.avi', 'a.m4v', 'a.wmv', 'a.Flv']) {
      expect(inputKind(name), name).toBe('video');
    }
  });

  it('devuelve null para lo demás', () => {
    for (const name of ['a.txt', 'a.exe', 'mp3', 'mp4']) {
      expect(inputKind(name), name).toBeNull();
    }
  });
});

describe('formatKind', () => {
  it('clasifica los formatos de salida', () => {
    expect(formatKind('mp3')).toBe('audio');
    expect(formatKind('wav')).toBe('audio');
    expect(formatKind('mp4')).toBe('video');
    expect(formatKind('webm')).toBe('video');
    expect(formatKind('mkv')).toBe('video');
    expect(formatKind('xyz')).toBeUndefined();
  });
});

describe('conversionOutputName', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'conversion-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('cambia la extensión y añade (2) si el nombre ya existe', () => {
    expect(conversionOutputName('Mi canción.wav', 'mp3', dir)).toBe('Mi canción.mp3');

    fs.writeFileSync(path.join(dir, 'Mi canción.mp3'), 'x');
    expect(conversionOutputName('Mi canción.wav', 'mp3', dir)).toBe('Mi canción (2).mp3');
  });

  it('usa .ogg para el formato ogg', () => {
    expect(conversionOutputName('a.mp3', 'ogg', dir)).toBe('a.ogg');
  });

  it('funciona con formatos de vídeo', () => {
    expect(conversionOutputName('Clip.mov', 'mp4', dir)).toBe('Clip.mp4');
    fs.writeFileSync(path.join(dir, 'Clip.mp4'), 'x');
    expect(conversionOutputName('Clip.mov', 'mp4', dir)).toBe('Clip (2).mp4');
  });
});

describe('isSameFormat', () => {
  it('es true cuando la extensión de entrada ya es la del destino', () => {
    expect(isSameFormat('a.MP3', 'mp3')).toBe(true);
    expect(isSameFormat('a.ogg', 'ogg')).toBe(true);
    expect(isSameFormat('a.wav', 'mp3')).toBe(false);
    expect(isSameFormat('a.MP4', 'mp4')).toBe(true);
    expect(isSameFormat('a.mkv', 'mp4')).toBe(false);
  });
});

describe('buildConvertArgs (progreso)', () => {
  it('pide el progreso por stdout antes de la salida', () => {
    const args = buildConvertArgs('in.wav', 'out.mp3', 'mp3');
    const i = args.indexOf('-progress');
    expect(args.slice(i, i + 2)).toEqual(['-progress', 'pipe:1']);
    expect(args).toContain('-nostats');
    expect(i).toBeLessThan(args.length - 1);
  });
});

describe('parseProgressTime', () => {
  it('lee out_time_us de un bloque con varias claves', () => {
    const text = 'frame=10\nout_time_us=1500000\nout_time=00:00:01.500000\nprogress=continue\n';
    expect(parseProgressTime(text)).toBe(1.5);
  });

  it('usa el último valor si hay varios', () => {
    expect(parseProgressTime('out_time_us=1000000\nout_time_us=3000000\n')).toBe(3);
  });

  it('devuelve null si no hay valor o es N/A', () => {
    expect(parseProgressTime('frame=1\nprogress=continue\n')).toBeNull();
    expect(parseProgressTime('out_time_us=N/A\n')).toBeNull();
  });
});

describe('progressPercent', () => {
  it('calcula el porcentaje redondeado', () => {
    expect(progressPercent(62, 100)).toBe(62);
    expect(progressPercent(1, 3)).toBe(33);
  });

  it('limita entre 0 y 100', () => {
    expect(progressPercent(150, 100)).toBe(100);
    expect(progressPercent(-5, 100)).toBe(0);
  });

  it('es null sin duración válida', () => {
    expect(progressPercent(5, 0)).toBeNull();
    expect(progressPercent(5, null)).toBeNull();
    expect(progressPercent(5, NaN)).toBeNull();
  });
});

const h264: StreamInfo = { type: 'video', codec: 'h264', pixFmt: 'yuv420p' };
const aac: StreamInfo = { type: 'audio', codec: 'aac', pixFmt: null };
const opus: StreamInfo = { type: 'audio', codec: 'opus', pixFmt: null };

function infoOf(streams: StreamInfo[], format = 'mov,mp4,m4a,3gp,3g2,mj2'): MediaInfo {
  return { duration: 10, format, streams };
}

// Valor de una opción (-c:v, -c:a...) dentro de los argumentos.
function optionValue(args: string[], option: string): string | undefined {
  const i = args.indexOf(option);
  return i === -1 ? undefined : args[i + 1];
}

describe('buildConvertArgs (copia de flujos)', () => {
  it('mp4 desde h264 y aac copia los dos y mantiene faststart', () => {
    const args = buildConvertArgs('in.mov', 'out.mp4', 'mp4', infoOf([h264, aac]));
    expect(optionValue(args, '-c:v')).toBe('copy');
    expect(optionValue(args, '-c:a')).toBe('copy');
    expect(args).toContain('+faststart');
    for (const opcion of ['-crf', '-preset', '-b:a', 'libx264']) {
      expect(args, opcion).not.toContain(opcion);
    }
    expect(args.slice(0, 3)).toEqual(['-n', '-i', 'in.mov']);
    expect(args[args.length - 1]).toBe('out.mp4');
  });

  it('mp4 desde h264 y opus copia el vídeo y codifica el audio', () => {
    const args = buildConvertArgs(
      'in.mkv',
      'out.mp4',
      'mp4',
      infoOf([h264, opus], 'matroska,webm'),
    );
    expect(optionValue(args, '-c:v')).toBe('copy');
    expect(optionValue(args, '-c:a')).toBe('aac');
    expect(optionValue(args, '-b:a')).toBe('192k');
    expect(args).not.toContain('-crf');
    expect(args).toContain('+faststart');
  });

  it('mp4 recodifica el vídeo h264 de 10 bits', () => {
    const diezBits: StreamInfo = { type: 'video', codec: 'h264', pixFmt: 'yuv420p10le' };
    const args = buildConvertArgs('in.mkv', 'out.mp4', 'mp4', infoOf([diezBits, aac]));
    expect(optionValue(args, '-c:v')).toBe('libx264');
    expect(optionValue(args, '-c:a')).toBe('copy');
  });

  it('mp4 acepta yuvj420p', () => {
    const jpeg: StreamInfo = { type: 'video', codec: 'h264', pixFmt: 'yuvj420p' };
    const args = buildConvertArgs('in.mov', 'out.mp4', 'mp4', infoOf([jpeg, aac]));
    expect(optionValue(args, '-c:v')).toBe('copy');
  });

  it('mp4 recodifica el vídeo h264 si el contenedor es avi', () => {
    const args = buildConvertArgs('in.avi', 'out.mp4', 'mp4', infoOf([h264, aac], 'avi'));
    expect(optionValue(args, '-c:v')).toBe('libx264');
    expect(optionValue(args, '-c:a')).toBe('copy');
    expect(args).toContain('+faststart');
  });

  it('webm desde vp9 y opus copia los dos', () => {
    const vp9: StreamInfo = { type: 'video', codec: 'vp9', pixFmt: 'yuv420p' };
    const args = buildConvertArgs(
      'in.mkv',
      'out.webm',
      'webm',
      infoOf([vp9, opus], 'matroska,webm'),
    );
    expect(optionValue(args, '-c:v')).toBe('copy');
    expect(optionValue(args, '-c:a')).toBe('copy');
    for (const opcion of ['-crf', '-deadline', '-b:v', '-b:a', '-row-mt']) {
      expect(args, opcion).not.toContain(opcion);
    }
  });

  it('webm copia vp8, av1 y vorbis pero recodifica h264', () => {
    const copiable = (video: string, audio: string) =>
      buildConvertArgs(
        'in.mkv',
        'out.webm',
        'webm',
        infoOf([
          { type: 'video', codec: video, pixFmt: 'yuv420p' },
          { type: 'audio', codec: audio, pixFmt: null },
        ]),
      );
    expect(optionValue(copiable('vp8', 'vorbis'), '-c:v')).toBe('copy');
    expect(optionValue(copiable('vp8', 'vorbis'), '-c:a')).toBe('copy');
    expect(optionValue(copiable('av1', 'opus'), '-c:v')).toBe('copy');
    expect(optionValue(copiable('h264', 'aac'), '-c:v')).toBe('libvpx-vp9');
    expect(optionValue(copiable('h264', 'aac'), '-c:a')).toBe('libopus');
  });

  it('recodifica el audio si alguno de varios flujos no encaja', () => {
    const args = buildConvertArgs('in.mkv', 'out.mp4', 'mp4', infoOf([h264, aac, opus]));
    expect(optionValue(args, '-c:v')).toBe('copy');
    expect(optionValue(args, '-c:a')).toBe('aac');
  });

  it('una carátula cuenta como flujo de vídeo y fuerza la recodificación', () => {
    const portada: StreamInfo = { type: 'video', codec: 'mjpeg', pixFmt: 'yuvj444p' };
    const args = buildConvertArgs('in.m4a', 'out.mp4', 'mp4', infoOf([aac, portada]));
    expect(optionValue(args, '-c:v')).toBe('libx264');
  });

  it('opus desde webm copia el audio y mantiene -vn', () => {
    const vp9: StreamInfo = { type: 'video', codec: 'vp9', pixFmt: 'yuv420p' };
    const args = buildConvertArgs(
      'in.webm',
      'out.opus',
      'opus',
      infoOf([vp9, opus], 'matroska,webm'),
    );
    expect(args).toContain('-vn');
    expect(optionValue(args, '-c:a')).toBe('copy');
    expect(args).not.toContain('-b:a');
  });

  it('los formatos de audio copian solo su códec y wav siempre codifica', () => {
    const audio = (codec: string) => infoOf([{ type: 'audio', codec, pixFmt: null }]);
    const casos: Record<string, string> = {
      mp3: 'mp3',
      ogg: 'vorbis',
      opus: 'opus',
      m4a: 'aac',
      flac: 'flac',
    };
    for (const [format, codec] of Object.entries(casos)) {
      expect(optionValue(buildConvertArgs('in', 'out', format, audio(codec)), '-c:a'), format).toBe(
        'copy',
      );
      expect(
        optionValue(buildConvertArgs('in', 'out', format, audio('pcm_s16le')), '-c:a'),
        format,
      ).not.toBe('copy');
    }
    expect(optionValue(buildConvertArgs('in', 'out', 'wav', audio('pcm_s16le')), '-c:a')).toBe(
      'pcm_s16le',
    );
  });

  it('sin información lo recodifica todo', () => {
    const mp4 = buildConvertArgs('in.mov', 'out.mp4', 'mp4', NO_INFO);
    expect(optionValue(mp4, '-c:v')).toBe('libx264');
    expect(optionValue(mp4, '-c:a')).toBe('aac');
    const sinFlujos = buildConvertArgs('in.mov', 'out.mp4', 'mp4', infoOf([]));
    expect(optionValue(sinFlujos, '-c:v')).toBe('libx264');
    expect(optionValue(buildConvertArgs('in.opus', 'out.opus', 'opus', NO_INFO), '-c:a')).toBe(
      'libopus',
    );
  });

  it('mkv sigue copiándolo todo', () => {
    const args = buildConvertArgs('in.mp4', 'out.mkv', 'mkv', infoOf([h264, aac]));
    expect(args.slice(args.indexOf('-c'), args.indexOf('-c') + 2)).toEqual(['-c', 'copy']);
  });

  it('webm codifica con las opciones de VP9 en tiempo real', () => {
    const args = buildConvertArgs('in.mp4', 'out.webm', 'webm', NO_INFO);
    expect(optionValue(args, '-deadline')).toBe('realtime');
    expect(optionValue(args, '-cpu-used')).toBe('6');
    expect(optionValue(args, '-crf')).toBe('32');
    expect(optionValue(args, '-b:v')).toBe('0');
    expect(optionValue(args, '-row-mt')).toBe('1');
    expect(optionValue(args, '-b:a')).toBe('160k');
  });
});

describe('parseProbe', () => {
  it('lee duración, formato y flujos del JSON de ffprobe', () => {
    const json = JSON.stringify({
      streams: [
        { codec_name: 'h264', codec_type: 'video', pix_fmt: 'yuv420p' },
        { codec_name: 'aac', codec_type: 'audio' },
      ],
      format: { format_name: 'mov,mp4,m4a,3gp,3g2,mj2', duration: '123.456000' },
    });
    expect(parseProbe(json)).toEqual({
      duration: 123.456,
      format: 'mov,mp4,m4a,3gp,3g2,mj2',
      streams: [
        { type: 'video', codec: 'h264', pixFmt: 'yuv420p' },
        { type: 'audio', codec: 'aac', pixFmt: null },
      ],
    });
  });

  it('mantiene los flujos cuando la duración falta o es N/A', () => {
    const streams = [{ codec_name: 'mp3', codec_type: 'audio' }];
    const esperado = [{ type: 'audio', codec: 'mp3', pixFmt: null }];
    for (const format of [{ format_name: 'mp3' }, { format_name: 'mp3', duration: 'N/A' }]) {
      const info = parseProbe(JSON.stringify({ streams, format }));
      expect(info.duration).toBeNull();
      expect(info.streams).toEqual(esperado);
    }
  });

  it('trata la duración cero como desconocida', () => {
    expect(
      parseProbe(JSON.stringify({ streams: [], format: { duration: '0' } })).duration,
    ).toBeNull();
  });

  it('un flujo sin códec conocido sigue contando como flujo', () => {
    const info = parseProbe(JSON.stringify({ streams: [{ codec_type: 'audio' }], format: {} }));
    expect(info.streams).toEqual([{ type: 'audio', codec: '', pixFmt: null }]);
  });

  it('sin salida utilizable no hay duración ni flujos', () => {
    for (const texto of ['', 'basura', '{"streams":', 'null', '[]', '42', '"hola"']) {
      expect(parseProbe(texto), texto).toEqual(NO_INFO);
    }
  });
});
