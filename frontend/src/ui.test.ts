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
  isSubmitShortcut,
  linkCounterParts,
  statusPillState,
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

describe('isSubmitShortcut', () => {
  it('acepta Ctrl+Enter y Cmd+Enter', () => {
    expect(isSubmitShortcut({ key: 'Enter', ctrlKey: true })).toBe(true);
    expect(isSubmitShortcut({ key: 'Enter', metaKey: true })).toBe(true);
  });

  it('ignora Enter solo, otras teclas y Alt/Mayús añadidos', () => {
    expect(isSubmitShortcut({ key: 'Enter' })).toBe(false);
    expect(isSubmitShortcut({ key: 'a', ctrlKey: true })).toBe(false);
    expect(isSubmitShortcut({ key: 'Enter', ctrlKey: true, shiftKey: true })).toBe(false);
    expect(isSubmitShortcut({ key: 'Enter', ctrlKey: true, altKey: true })).toBe(false);
  });

  it('ignora la composición de texto (IME)', () => {
    expect(isSubmitShortcut({ key: 'Enter', ctrlKey: true, isComposing: true })).toBe(false);
  });
});

describe('linkCounterParts', () => {
  it('concuerda en singular y plural', () => {
    expect(linkCounterParts(1, 1)).toEqual({
      valid: '1 enlace válido',
      invalid: '1 no reconocido',
    });
    expect(linkCounterParts(3, 2)).toEqual({
      valid: '3 enlaces válidos',
      invalid: '2 no reconocidos',
    });
  });

  it('devuelve null para la parte que está a cero', () => {
    expect(linkCounterParts(0, 2)).toEqual({ valid: null, invalid: '2 no reconocidos' });
    expect(linkCounterParts(2, 0)).toEqual({ valid: '2 enlaces válidos', invalid: null });
    expect(linkCounterParts(0, 0)).toEqual({ valid: null, invalid: null });
  });
});

describe('statusPillState', () => {
  const deps = (ytdlp: boolean, ffmpeg: boolean) => ({
    status: 'ok',
    dependencies: { ytdlp, ffmpeg },
    message: '',
  });

  it('sin estado del servidor está conectando', () => {
    expect(statusPillState(false, null).tone).toBe('connecting');
  });

  it('conectado pero sin estado aún: etiqueta Conectado y dependencias comprobándose', () => {
    const s = statusPillState(true, null);
    expect(s.tone).toBe('checking');
    expect(s.label).toBe('Conectado');
    expect(s.checking).toBe(true);
  });

  it('no conectado y sin estado sigue conectando, sin comprobar dependencias', () => {
    const s = statusPillState(false, null);
    expect(s.label).toBe('Conectando con el servidor…');
    expect(s.checking).toBe(false);
  });

  it('con estado, las dependencias ya no se están comprobando', () => {
    expect(statusPillState(true, deps(true, true)).checking).toBe(false);
  });

  it('conectado con todo instalado es ok', () => {
    const s = statusPillState(true, deps(true, true));
    expect(s.tone).toBe('ok');
    expect(s.label).toBe('Conectado');
  });

  it('desconectado es error aunque las dependencias estén', () => {
    const s = statusPillState(false, deps(true, true));
    expect(s.tone).toBe('error');
    expect(s.label).toBe('Desconectado');
  });

  it('si falta una dependencia es error y la marca como ausente', () => {
    const s = statusPillState(true, deps(false, true));
    expect(s.tone).toBe('error');
    expect(s.ytdlp).toBe(false);
    expect(s.ffmpeg).toBe(true);
  });
});
