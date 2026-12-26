import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { spawn } from 'child_process';
import { EventEmitter } from 'events';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  buildConvertArgs,
  conversionOutputName,
  formatKind,
  CONVERT_FORMATS,
  isSameFormat,
  canConvert,
  outputSubdir,
  isMissingAudioError,
  parseProgressTime,
  progressPercent,
  parseProbe,
  probeMedia,
  convertFile,
  MissingAudioError,
  NO_INFO,
  type MediaInfo,
  type StreamInfo,
} from './converter';
import { CancelledError } from './cancel';

vi.mock('child_process', () => ({ spawn: vi.fn() }));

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

describe('CONVERT_FORMATS', () => {
  it('todos los formatos de la lista compartida saben construir sus argumentos', () => {
    for (const format of CONVERT_FORMATS) {
      const args = buildConvertArgs('in.mkv', 'out', format);
      expect(args, format).toContain(format === 'mkv' ? 'copy' : '-c:a');
      expect(formatKind(format), format).toBeDefined();
    }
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

// Salida de `ffmpeg -i` sin fichero de salida, con el sangrado real.
function probeOutput(
  streams: string[],
  duration = '00:02:03.46',
  { format = 'mov,mp4,m4a,3gp,3g2,mj2', file = 'x.mp4', metadata = [] as string[] } = {},
): string {
  return [
    `Input #0, ${format}, from '${file}':`,
    ...metadata,
    `  Duration: ${duration}, start: 0.000000, bitrate: 540 kb/s`,
    ...streams.map((stream, i) => `  Stream #0:${i}${stream}`),
    'At least one output file must be specified',
    '',
  ].join('\n');
}

describe('parseProbe', () => {
  const video =
    '[0x1](und): Video: h264 (High 4:4:4 Predictive) (avc1 / 0x31637661), yuv444p(tv, bt709, progressive), 1920x818 [SAR 1:1 DAR 960:409], 25 fps';
  const mp3 = ': Audio: mp3 (mp3float) (U[0][0][0] / 0x0055), 44100 Hz, mono, fltp, 64 kb/s';

  it('lee duración, formato y flujos de la salida de ffmpeg', () => {
    const output = probeOutput([
      video,
      mp3,
      ': Subtitle: subrip (srt) (default)',
      ': Video: ansi, pal8, 640x400, 25 fps',
    ]);
    const expected = {
      duration: 123.46,
      format: 'mov,mp4,m4a,3gp,3g2,mj2',
      streams: [
        { type: 'video', codec: 'h264', pixFmt: 'yuv444p', width: 1920, height: 818 },
        { type: 'audio', codec: 'mp3', pixFmt: null },
        { type: 'subtitle', codec: 'subrip', pixFmt: null },
        { type: 'video', codec: 'ansi', pixFmt: 'pal8', width: 640, height: 400 },
      ],
    };
    expect(parseProbe(output)).toEqual(expected);
    expect(parseProbe(output.replace(/\n/g, '\r\n'))).toEqual(expected);
  });

  it('mantiene los flujos cuando la duración falta o es N/A', () => {
    const conNA = probeOutput([mp3], 'N/A', { format: 'mp3' });
    const sinDuracion = conNA.replace(/^ {2}Duration.*\n/m, '');
    for (const output of [conNA, sinDuracion]) {
      const info = parseProbe(output);
      expect(info.duration).toBeNull();
      expect(info.streams).toEqual([{ type: 'audio', codec: 'mp3', pixFmt: null }]);
    }
  });

  it('trata la duración cero como desconocida', () => {
    expect(parseProbe(probeOutput([], '00:00:00.00')).duration).toBeNull();
  });

  it('un flujo sin códec conocido sigue contando como flujo', () => {
    const info = parseProbe(
      probeOutput([
        ': Audio: none ([0][0][0][0] / 0x0000), 0 channels',
        '[0x3](und): Video: none (xxxx / 0x78787878), none, 320x240',
      ]),
    );
    expect(info.streams).toEqual([
      { type: 'audio', codec: '', pixFmt: null },
      { type: 'video', codec: '', pixFmt: null, width: 320, height: 240 },
    ]);
  });

  it('no se deja engañar por los metadatos', () => {
    const fake = 'Stream #0:9: Video: hevc, yuv420p, 2x2';
    const info = parseProbe(
      probeOutput([mp3], '00:00:02.00', {
        metadata: [
          '  Metadata:',
          `    title           : ${fake}`,
          '                    : Duration: 09:00:00.00, start: 0.000000',
          `                    :   ${fake}`,
          `    comment         : a\u2028  ${fake}\u2028  Duration: 09:00:00.00, x`,
        ],
      }),
    );
    expect(info.duration).toBe(2);
    expect(info.streams).toEqual([{ type: 'audio', codec: 'mp3', pixFmt: null }]);
  });

  it('admite comas y comillas en la ruta', () => {
    const file = "C:/ruta, con 'comas'/x.avi";
    expect(parseProbe(probeOutput([], '00:00:01.00', { format: 'avi', file })).format).toBe('avi');
  });

  it('sin salida utilizable no hay duración ni flujos', () => {
    const fallo = 'x.mp4: Invalid data found when processing input\n  Stream #0:0: Audio: mp3';
    for (const texto of ['', 'basura', fallo]) {
      expect(parseProbe(texto), texto).toEqual(NO_INFO);
    }
  });
});

describe('probeMedia', () => {
  it('lee stderr aunque ffmpeg acabe con error y no parte caracteres entre trozos', async () => {
    const proc = Object.assign(new EventEmitter(), { stderr: new EventEmitter() });
    vi.mocked(spawn).mockReturnValueOnce(proc as unknown as ReturnType<typeof spawn>);
    const result = probeMedia('canción.mp4');
    const output = Buffer.from(probeOutput([': Audio: aac'], '00:00:01.00', { format: 'ñ' }));
    const cut = output.indexOf('ñ') + 1;
    proc.stderr.emit('data', output.subarray(0, cut));
    proc.stderr.emit('data', output.subarray(cut));
    proc.emit('close', 1);
    expect((await result).format).toBe('ñ');
  });
});

describe('buildConvertArgs (medidas impares)', () => {
  const sized = (width: number, height: number): MediaInfo =>
    infoOf([{ type: 'video', codec: 'vp9', pixFmt: 'yuv420p', width, height }, opus]);
  const crop = 'crop=trunc(iw/2)*2:trunc(ih/2)*2';

  it('mp4 recorta a par al recodificar, también con la tarjeta o sin saber las medidas', () => {
    for (const info of [sized(321, 240), sized(320, 241), NO_INFO]) {
      for (const nvenc of [false, true]) {
        const args = buildConvertArgs('in', 'out.mp4', 'mp4', info, nvenc);
        expect(optionValue(args, '-vf')).toBe(crop);
      }
    }
  });

  it('no filtra con medidas pares, al copiar el vídeo ni fuera de mp4', () => {
    expect(buildConvertArgs('in', 'out.mp4', 'mp4', sized(320, 240))).not.toContain('-vf');
    expect(buildConvertArgs('in', 'out.mp4', 'mp4', infoOf([h264, aac]))).not.toContain('-vf');
    for (const format of ['webm', 'mkv', 'mp3']) {
      expect(buildConvertArgs('in', 'out', format, sized(321, 241))).not.toContain('-vf');
    }
  });

  it('ffmpeg aporta el ancho y el alto', () => {
    const output = probeOutput([': Video: vp9, yuv420p, 321x241, 25 fps']);
    expect(parseProbe(output).streams[0]).toMatchObject({ width: 321, height: 241 });
  });
});

describe('buildConvertArgs (NVENC)', () => {
  const vp9: StreamInfo = { type: 'video', codec: 'vp9', pixFmt: 'yuv420p' };

  it('mp4 que recodifica vídeo de 8 bits usa la tarjeta', () => {
    const args = buildConvertArgs('in.webm', 'out.mp4', 'mp4', infoOf([vp9, opus]), true);
    expect(optionValue(args, '-c:v')).toBe('h264_nvenc');
    expect(optionValue(args, '-cq')).toBe('25');
    expect(optionValue(args, '-b:v')).toBe('0');
    expect(optionValue(args, '-pix_fmt')).toBe('yuv420p');
    expect(args).toContain('+faststart');
    expect(args).not.toContain('libx264');
  });

  it('no la usa para copiar ni fuera de mp4', () => {
    const video = (pixFmt: string) => infoOf([{ type: 'video', codec: 'hevc', pixFmt }, aac]);
    const copia = buildConvertArgs('in', 'out.mp4', 'mp4', infoOf([h264, aac]), true);
    expect(copia).not.toContain('h264_nvenc');
    for (const format of ['webm', 'mkv', 'mp3']) {
      const args = buildConvertArgs('in', 'out', format, video('yuv420p'), true);
      expect(args, format).not.toContain('h264_nvenc');
    }
  });
});

describe('buildConvertArgs (entradas que fallaban)', () => {
  it('a mkv, el mov_text pasa a srt y los demás subtítulos se copian', () => {
    const sub = (codec: string) => infoOf([h264, aac, { type: 'subtitle', codec, pixFmt: null }]);
    const args = (codec: string) => buildConvertArgs('in', 'out.mkv', 'mkv', sub(codec));
    expect(optionValue(args('mov_text'), '-c:s')).toBe('srt');
    for (const codec of ['subrip', 'ass', 'hdmv_pgs_subtitle']) {
      expect(args(codec), codec).not.toContain('-c:s');
    }
  });

  it('de avi a mkv recodifica el vídeo, también con la tarjeta, y copia el audio', () => {
    const avi = infoOf([{ ...h264, width: 321, height: 240 }, aac], 'avi');
    for (const [nvenc, encoder] of [
      [false, 'libx264'],
      [true, 'h264_nvenc'],
    ] as const) {
      const args = buildConvertArgs('in.avi', 'out.mkv', 'mkv', avi, nvenc);
      expect(optionValue(args, '-c')).toBe('copy');
      expect(optionValue(args, '-c:v')).toBe(encoder);
      expect(args).toContain('-vf');
      expect(args).not.toContain('-c:a');
    }
  });

  it('al recodificar a H.264 sale siempre en yuv420p', () => {
    for (const pixFmt of ['yuv420p10le', 'rgb24']) {
      const info = infoOf([{ type: 'video', codec: 'vp9', pixFmt }]);
      for (const nvenc of [false, true]) {
        const args = buildConvertArgs('in', 'out.mp4', 'mp4', info, nvenc);
        expect(optionValue(args, '-pix_fmt'), pixFmt).toBe('yuv420p');
        expect(optionValue(args, '-c:v')).toBe(nvenc ? 'h264_nvenc' : 'libx264');
      }
    }
  });
});

interface FakeFfmpeg extends EventEmitter {
  stdout: EventEmitter;
  stderr: EventEmitter;
  kill: () => void;
}

describe('convertFile (NVENC con vuelta a x264)', () => {
  const info = infoOf([{ type: 'video', codec: 'vp9', pixFmt: 'yuv420p' }, opus]);
  // Qué hace cada ejecución de ffmpeg, en orden; la salida parcial ya está escrita.
  let runs: ((proc: FakeFfmpeg) => void)[];
  let encoders: (string | undefined)[];
  let dir: string;
  let output: string;

  const progress = (proc: FakeFfmpeg, seconds: number) =>
    proc.stdout.emit('data', Buffer.from(`out_time_us=${seconds * 1e6}\n`));
  const succeed = (proc: FakeFfmpeg) => proc.emit('close', 0);
  const fail = (proc: FakeFfmpeg) => proc.emit('close', 1);

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nvenc-'));
    output = path.join(dir, 'out.mp4');
    runs = [];
    encoders = [];
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(spawn).mockImplementation(((_command: string, args: string[]) => {
      const proc = Object.assign(new EventEmitter(), {
        stdout: new EventEmitter(),
        stderr: new EventEmitter(),
        kill: () => void setImmediate(() => proc.emit('close', null)),
      });
      // con -n, ffmpeg no puede escribir si el intento anterior dejó su fichero
      expect(fs.existsSync(output) && encoders.length > 0).toBe(false);
      encoders.push(optionValue(args, '-c:v'));
      const run = runs.shift()!;
      setImmediate(() => {
        fs.writeFileSync(output, 'parcial');
        run(proc);
      });
      return proc;
    }) as unknown as typeof spawn);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('si la tarjeta funciona no toca x264', async () => {
    runs = [succeed];
    await convertFile('in.webm', output, 'mp4', info);
    expect(encoders).toEqual(['h264_nvenc']);
  });

  it('si falla borra lo que dejó, reintenta con x264 y no recuerda el fallo', async () => {
    runs = [fail, succeed, succeed];
    await convertFile('in.webm', output, 'mp4', info);
    fs.rmSync(output);
    await convertFile('in.webm', output, 'mp4', info);
    expect(encoders).toEqual(['h264_nvenc', 'libx264', 'h264_nvenc']);
  });

  it('si x264 también falla devuelve el error sin más intentos', async () => {
    runs = [fail, fail];
    await expect(convertFile('in.webm', output, 'mp4', info)).rejects.toThrow(
      'No se pudo convertir el fichero',
    );
    expect(encoders).toEqual(['h264_nvenc', 'libx264']);
  });

  it('el progreso del reintento no retrocede', async () => {
    runs = [
      (proc) => {
        progress(proc, 5);
        fail(proc);
      },
      (proc) => {
        progress(proc, 2);
        progress(proc, 6);
        succeed(proc);
      },
    ];
    const seen: number[] = [];
    await convertFile('in.webm', output, 'mp4', info, (s) => seen.push(s));
    expect(seen).toEqual([5, 6]);
  });

  it.each([
    ['la tarjeta', 0],
    ['el reintento', 1],
  ])('cancelar durante %s no lanza otro intento y borra la salida', async (_nombre, fallos) => {
    const ac = new AbortController();
    runs = [...Array(fallos).fill(fail), () => ac.abort()];
    await expect(
      convertFile('in.webm', output, 'mp4', info, undefined, ac.signal),
    ).rejects.toBeInstanceOf(CancelledError);
    expect(encoders).toHaveLength(fallos + 1);
    expect(fs.existsSync(output)).toBe(false);
  });

  it('un fichero sin pistas no se reintenta', async () => {
    runs = [
      (proc) => {
        proc.stderr.emit('data', Buffer.from('Output file does not contain any stream'));
        fail(proc);
      },
    ];
    await expect(convertFile('in.webm', output, 'mp4', info)).rejects.toBeInstanceOf(
      MissingAudioError,
    );
    expect(encoders).toHaveLength(1);
  });

  it('una conversión fallida no deja la salida a medias', async () => {
    runs = [fail];
    await expect(convertFile('in.webm', output, 'webm', info)).rejects.toThrow();
    expect(fs.existsSync(output)).toBe(false);
  });

  it('cancelar tampoco borra una salida que ya existía', async () => {
    fs.writeFileSync(output, 'de antes');
    const ac = new AbortController();
    runs = [() => ac.abort()];
    await expect(
      convertFile('in.webm', output, 'mp4', info, undefined, ac.signal),
    ).rejects.toBeInstanceOf(CancelledError);
    expect(fs.existsSync(output)).toBe(true);
  });

  it('si la salida ya existía ni prueba la tarjeta ni la borra', async () => {
    fs.writeFileSync(output, 'de antes');
    runs = [fail];
    await expect(convertFile('in.webm', output, 'mp4', info)).rejects.toThrow();
    expect(encoders).toEqual(['libx264']);
    expect(fs.existsSync(output)).toBe(true);
  });
});
