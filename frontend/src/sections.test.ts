import { describe, it, expect } from 'vitest';
import { sectionFromHash, nextSection } from './sections';

describe('sectionFromHash', () => {
  it('devuelve la sección que corresponde a cada hash', () => {
    expect(sectionFromHash('#biblioteca')).toBe('library');
    expect(sectionFromHash('#descargar')).toBe('download');
    expect(sectionFromHash('#convertir')).toBe('convert');
  });
});

describe('sectionFromHash (por defecto)', () => {
  it('devuelve descargar si el hash está vacío o es desconocido', () => {
    expect(sectionFromHash('')).toBe('download');
    expect(sectionFromHash('#otra-cosa')).toBe('download');
  });
});

describe('nextSection', () => {
  it('con flecha derecha avanza a la siguiente y desde la última vuelve a la primera', () => {
    expect(nextSection('download', 'ArrowRight')).toBe('convert');
    expect(nextSection('convert', 'ArrowRight')).toBe('library');
    expect(nextSection('library', 'ArrowRight')).toBe('download');
  });
});

describe('nextSection (hacia atrás)', () => {
  it('con flecha izquierda retrocede y desde la primera vuelve a la última; otras teclas no cambian nada', () => {
    expect(nextSection('library', 'ArrowLeft')).toBe('convert');
    expect(nextSection('convert', 'ArrowLeft')).toBe('download');
    expect(nextSection('download', 'ArrowLeft')).toBe('library');
    expect(nextSection('download', 'Enter')).toBe('download');
  });
});
