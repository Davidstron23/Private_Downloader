import { describe, it, expect } from 'vitest';
import {
  convertGroups,
  convertStatusText,
  fileExtension,
  fileMetaText,
  totalProgress,
} from './convert';

describe('totalProgress', () => {
  it('subir ocupa la primera mitad', () => {
    expect(totalProgress('uploading', 0)).toBe(0);
    expect(totalProgress('uploading', 40)).toBe(20);
    expect(totalProgress('uploading', 100)).toBe(50);
  });
  it('convertir ocupa la segunda mitad', () => {
    expect(totalProgress('converting', 0)).toBe(50);
    expect(totalProgress('converting', 68)).toBe(84);
    expect(totalProgress('converting', 100)).toBe(100);
  });
  it('limita los porcentajes fuera de rango', () => {
    expect(totalProgress('uploading', -5)).toBe(0);
    expect(totalProgress('converting', 250)).toBe(100);
  });
  it('devuelve null si el porcentaje es desconocido', () => {
    expect(totalProgress('uploading', null)).toBe(null);
    expect(totalProgress('converting', null)).toBe(null);
  });
  it('en reposo no hay progreso', () => {
    expect(totalProgress('idle', 50)).toBe(0);
  });
});

describe('convertStatusText', () => {
  const base = { phase: 'idle', percent: null, sourceKind: 'audio', targetKind: 'audio' } as const;
  it('avisa de que solo se guardará el audio al extraer de un vídeo', () => {
    expect(convertStatusText({ ...base, sourceKind: 'video' })).toBe('Se guardará solo el audio');
  });
  it('si no, indica que está preparado', () => {
    expect(convertStatusText(base)).toBe('Preparado para convertir');
    expect(convertStatusText({ ...base, sourceKind: 'video', targetKind: 'video' })).toBe(
      'Preparado para convertir',
    );
  });
  it('muestra el porcentaje de la fase con espacio duro', () => {
    expect(convertStatusText({ ...base, phase: 'uploading', percent: 42 })).toBe(
      'Subiendo… 42\u00a0%',
    );
    expect(convertStatusText({ ...base, phase: 'converting', percent: 68 })).toBe(
      'Convirtiendo… 68\u00a0%',
    );
  });
  it('sin porcentaje deja solo la fase', () => {
    expect(convertStatusText({ ...base, phase: 'converting', percent: null })).toBe(
      'Convirtiendo…',
    );
  });
});

describe('convertGroups', () => {
  it('un vídeo puede ir a vídeo o a solo el audio', () => {
    const groups = convertGroups('video');
    expect(groups.map((g) => g.name)).toEqual(['Vídeo', 'Solo el audio']);
    expect(groups[0].options.map((o) => o.value)).toEqual(['mp4', 'webm', 'mkv']);
    expect(groups[1].options.map((o) => o.value)).toEqual([
      'mp3',
      'ogg',
      'opus',
      'm4a',
      'flac',
      'wav',
    ]);
  });
  it('un audio solo va a audio, comprimido o sin pérdida', () => {
    const groups = convertGroups('audio');
    expect(groups.map((g) => g.name)).toEqual(['Comprimido', 'Sin pérdida']);
    expect(groups[1].options.map((o) => o.value)).toEqual(['flac', 'wav']);
  });
  it('usa el nombre corto y conserva descripción y etiqueta', () => {
    const ogg = convertGroups('audio')[0].options.find((o) => o.value === 'ogg');
    expect(ogg).toEqual({
      value: 'ogg',
      label: 'OGG',
      description: 'Popular en videojuegos y mods',
      tag: 'Para mods',
    });
  });
});

describe('fileExtension', () => {
  it('devuelve la extensión en mayúsculas', () => {
    expect(fileExtension('Concierto.final.mp4')).toBe('MP4');
  });
  it('devuelve cadena vacía sin extensión', () => {
    expect(fileExtension('sin-extension')).toBe('');
  });
});

describe('fileMetaText', () => {
  it('separa la extensión del tamaño', () => {
    expect(fileMetaText('a.wav', 1048576)).toEqual({ ext: 'WAV', size: '1 MB' });
  });
  it('sin tamaño conocido deja solo la extensión', () => {
    expect(fileMetaText('a.mp3', null)).toEqual({ ext: 'MP3', size: null });
  });
});
