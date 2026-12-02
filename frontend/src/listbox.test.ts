import { describe, it, expect } from 'vitest';
import { nextIndex, optionId } from './listbox';

describe('nextIndex', () => {
  it('ArrowDown y ArrowRight avanzan una posición', () => {
    expect(nextIndex(0, 4, 'ArrowDown')).toBe(1);
    expect(nextIndex(1, 4, 'ArrowRight')).toBe(2);
  });

  it('ArrowUp y ArrowLeft retroceden una posición', () => {
    expect(nextIndex(2, 4, 'ArrowUp')).toBe(1);
    expect(nextIndex(2, 4, 'ArrowLeft')).toBe(1);
  });

  it('sin wrap se queda en los extremos', () => {
    expect(nextIndex(3, 4, 'ArrowDown')).toBe(3);
    expect(nextIndex(0, 4, 'ArrowUp')).toBe(0);
  });

  it('con wrap da la vuelta', () => {
    expect(nextIndex(3, 4, 'ArrowDown', { wrap: true })).toBe(0);
    expect(nextIndex(0, 4, 'ArrowUp', { wrap: true })).toBe(3);
  });

  it('Home y End saltan al primero y al último', () => {
    expect(nextIndex(2, 5, 'Home')).toBe(0);
    expect(nextIndex(2, 5, 'End')).toBe(4);
  });

  it('salta las opciones deshabilitadas', () => {
    const isDisabled = (i: number) => i === 1;
    expect(nextIndex(0, 3, 'ArrowDown', { isDisabled })).toBe(2);
    expect(nextIndex(2, 3, 'ArrowUp', { isDisabled })).toBe(0);
  });

  it('si no hay nada habilitado en esa dirección, no se mueve', () => {
    const isDisabled = (i: number) => i > 0;
    expect(nextIndex(0, 3, 'ArrowDown', { isDisabled })).toBe(0);
    expect(nextIndex(0, 3, 'End', { isDisabled })).toBe(0);
  });

  it('Home y End respetan las deshabilitadas', () => {
    const isDisabled = (i: number) => i === 0 || i === 4;
    expect(nextIndex(2, 5, 'Home', { isDisabled })).toBe(1);
    expect(nextIndex(2, 5, 'End', { isDisabled })).toBe(3);
  });

  it('otras teclas no mueven; lista vacía devuelve -1', () => {
    expect(nextIndex(1, 4, 'a')).toBe(1);
    expect(nextIndex(0, 0, 'ArrowDown')).toBe(-1);
  });

  it('desde -1 (sin selección) ArrowDown va al primero y ArrowUp al último', () => {
    expect(nextIndex(-1, 3, 'ArrowDown')).toBe(0);
    expect(nextIndex(-1, 3, 'ArrowUp')).toBe(2);
  });
});

describe('optionId', () => {
  it('compone un id estable por opción', () => {
    expect(optionId('fmt', 'mp3')).toBe('fmt-opt-mp3');
  });
});
