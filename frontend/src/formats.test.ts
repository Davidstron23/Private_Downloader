import { describe, it, expect } from 'vitest';
import {
  formatsOfKind,
  kindOf,
  defaultFormat,
  fileKind,
  formatForKind,
  allowedKindsFor,
  showExtractHint,
  formatOptionLabel,
  FORMATS,
  formatGroups,
  formatShortLabel,
} from './formats';

describe('allowedKindsFor', () => {
  it('un audio solo puede ir a audio', () => {
    expect(allowedKindsFor('audio')).toEqual(['audio']);
  });

  it('un vídeo puede ir a audio o a vídeo', () => {
    expect(allowedKindsFor('video')).toEqual(['audio', 'video']);
  });

  it('sin fichero se permiten los dos tipos', () => {
    expect(allowedKindsFor(null)).toEqual(['audio', 'video']);
  });
});

describe('formatsOfKind', () => {
  it('devuelve solo los formatos de audio cuando el tipo es audio', () => {
    const values = formatsOfKind('audio').map((f) => f.value);
    expect(values).toEqual(['mp3', 'ogg', 'opus', 'm4a', 'flac', 'wav']);
  });
});

describe('formatsOfKind (vídeo)', () => {
  it('devuelve solo los formatos de vídeo cuando el tipo es vídeo', () => {
    const values = formatsOfKind('video').map((f) => f.value);
    expect(values).toEqual(['mp4', 'webm', 'mkv']);
  });
});

describe('kindOf', () => {
  it('distingue si un formato es de audio o de vídeo', () => {
    expect(kindOf('mkv')).toBe('video');
    expect(kindOf('mp3')).toBe('audio');
  });
});

describe('defaultFormat', () => {
  it('propone mp3 para audio y mp4 para vídeo', () => {
    expect(defaultFormat('audio')).toBe('mp3');
    expect(defaultFormat('video')).toBe('mp4');
  });
});

describe('fileKind', () => {
  it('detecta audio y vídeo por la extensión sin importar mayúsculas', () => {
    for (const name of ['a.mp3', 'a.WAV', 'a.flac', 'a.m4a', 'a.ogg', 'a.opus', 'a.aac', 'a.Wma']) {
      expect(fileKind(name), name).toBe('audio');
    }
    for (const name of ['a.mp4', 'a.WEBM', 'a.mkv', 'a.mov', 'a.avi', 'a.m4v', 'a.wmv', 'a.Flv']) {
      expect(fileKind(name), name).toBe('video');
    }
  });

  it('devuelve null si no es audio ni vídeo o no tiene extensión', () => {
    for (const name of ['a.txt', 'a.exe', 'mp3', 'mp4']) {
      expect(fileKind(name), name).toBeNull();
    }
  });
});

describe('formatForKind', () => {
  it('mantiene el formato si ya es del tipo del fichero', () => {
    expect(formatForKind('ogg', 'audio')).toBe('ogg');
    expect(formatForKind('webm', 'video')).toBe('webm');
  });

  it('cambia al formato por defecto si el tipo no coincide', () => {
    expect(formatForKind('mp3', 'video')).toBe('mp4');
    expect(formatForKind('mkv', 'audio')).toBe('mp3');
  });
});

describe('showExtractHint', () => {
  it('se muestra con un vídeo y salida de vídeo', () => {
    expect(showExtractHint('video', 'video')).toBe(true);
  });

  it('se oculta si la salida ya es audio', () => {
    expect(showExtractHint('video', 'audio')).toBe(false);
  });

  it('se oculta con un audio o sin fichero', () => {
    expect(showExtractHint('audio', 'audio')).toBe(false);
    expect(showExtractHint('audio', 'video')).toBe(false);
    expect(showExtractHint(null, 'video')).toBe(false);
    expect(showExtractHint(null, 'audio')).toBe(false);
  });
});

describe('formatOptionLabel', () => {
  const find = (value: string) => FORMATS.find((f) => f.value === value)!;

  it('pone la etiqueta entre paréntesis tras el nombre', () => {
    expect(formatOptionLabel(find('mp3'))).toBe('MP3 (recomendado) — Universal, funciona en todo');
  });

  it('sin etiqueta no deja espacios ni corchetes sobrantes', () => {
    expect(formatOptionLabel(find('opus'))).toBe('Opus — Moderno, mejor calidad/tamaño');
  });

  it('no repite una etiqueta que ya aparece en la descripción', () => {
    expect(formatOptionLabel(find('flac'))).toBe('FLAC — Sin pérdida, archivos grandes');
    expect(formatOptionLabel(find('wav'))).toBe('WAV — Sin comprimir, máxima calidad');
  });
});

describe('formatGroups', () => {
  it('el audio se agrupa en comprimido y sin pérdida', () => {
    const groups = formatGroups('audio');
    expect(groups.map((g) => g.name)).toEqual(['Comprimido', 'Sin pérdida']);
    expect(groups[0].items.map((f) => f.value)).toEqual(['mp3', 'ogg', 'opus', 'm4a']);
    expect(groups[1].items.map((f) => f.value)).toEqual(['flac', 'wav']);
  });

  it('el vídeo es un solo grupo', () => {
    const groups = formatGroups('video');
    expect(groups).toHaveLength(1);
    expect(groups[0].name).toBe('Vídeo');
    expect(groups[0].items.map((f) => f.value)).toEqual(['mp4', 'webm', 'mkv']);
  });

  it('no pierde ni duplica formatos', () => {
    for (const kind of ['audio', 'video'] as const) {
      const flat = formatGroups(kind).flatMap((g) => g.items.map((f) => f.value));
      expect(flat).toEqual(formatsOfKind(kind).map((f) => f.value));
    }
  });
});

describe('formatShortLabel', () => {
  it('se queda con la primera palabra', () => {
    expect(formatShortLabel(FORMATS.find((f) => f.value === 'ogg')!)).toBe('OGG');
    expect(formatShortLabel(FORMATS.find((f) => f.value === 'm4a')!)).toBe('M4A');
    expect(formatShortLabel(FORMATS.find((f) => f.value === 'mp3')!)).toBe('MP3');
  });
});
