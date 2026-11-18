import { describe, it, expect } from 'vitest';
import {
  convertDisabledReason,
  downloadDisabledReason,
  formatPercent,
  bulkDeleteMessage,
  selectAllLabel,
  selectAllShortLabel,
  selectedCountLabel,
  shouldAnimateBar,
} from './ui';

describe('downloadDisabledReason', () => {
  it('prioriza la falta de conexión', () => {
    expect(downloadDisabledReason({ connected: false, validCount: 0, downloading: false })).toBe(
      'Sin conexión con el servidor',
    );
    expect(downloadDisabledReason({ connected: false, validCount: 3, downloading: false })).toBe(
      'Sin conexión con el servidor',
    );
  });

  it('pide un enlace si no hay ninguno válido', () => {
    expect(downloadDisabledReason({ connected: true, validCount: 0, downloading: false })).toBe(
      'Pega al menos un enlace de YouTube',
    );
  });

  it('no dice nada si se puede descargar o ya se está descargando', () => {
    expect(downloadDisabledReason({ connected: true, validCount: 2, downloading: false })).toBe(
      null,
    );
    expect(downloadDisabledReason({ connected: true, validCount: 0, downloading: true })).toBe(
      null,
    );
  });
});

describe('convertDisabledReason', () => {
  it('pide un fichero si no hay', () => {
    expect(convertDisabledReason({ hasFile: false, converting: false })).toBe(
      'Elige un fichero para convertir',
    );
  });
  it('no dice nada con fichero o mientras convierte', () => {
    expect(convertDisabledReason({ hasFile: true, converting: false })).toBe(null);
    expect(convertDisabledReason({ hasFile: false, converting: true })).toBe(null);
  });
});

describe('formatPercent', () => {
  it('redondea y une el símbolo con un espacio duro', () => {
    expect(formatPercent(42.4)).toBe('42\u00a0%');
    expect(formatPercent(99.6)).toBe('100\u00a0%');
    expect(formatPercent(0)).toBe('0\u00a0%');
  });
});

describe('bulkDeleteMessage', () => {
  it('concuerda en singular y plural', () => {
    expect(bulkDeleteMessage(1)).toBe('Se borró 1 fichero');
    expect(bulkDeleteMessage(3)).toBe('Se borraron 3 ficheros');
  });
});

describe('selectAllLabel', () => {
  it('avisa de todas las páginas solo si hay más de una', () => {
    expect(selectAllLabel(10, 1)).toBe('Seleccionar los 10 resultados');
    expect(selectAllLabel(60, 3)).toBe('Seleccionar los 60 resultados (todas las páginas)');
  });
});

describe('selectAllShortLabel', () => {
  it('es la variante corta para móvil', () => {
    expect(selectAllShortLabel(112)).toBe('Seleccionar todo (112)');
  });
});

describe('selectedCountLabel', () => {
  it('concuerda en singular y plural', () => {
    expect(selectedCountLabel(1)).toBe('1 seleccionado');
    expect(selectedCountLabel(4)).toBe('4 seleccionados');
  });
});

describe('shouldAnimateBar', () => {
  it('anima al avanzar y no al retroceder', () => {
    expect(shouldAnimateBar(10, 20)).toBe(true);
    expect(shouldAnimateBar(20, 20)).toBe(true);
    expect(shouldAnimateBar(80, 0)).toBe(false);
  });
});
