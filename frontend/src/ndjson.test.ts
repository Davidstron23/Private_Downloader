import { describe, expect, it } from 'vitest';
import { parseNdjson } from './ndjson';

describe('parseNdjson', () => {
  it('parsea varias líneas completas', () => {
    const { events, rest } = parseNdjson('{"a":1}\n{"b":2}\n');
    expect(events).toEqual([{ a: 1 }, { b: 2 }]);
    expect(rest).toBe('');
  });

  it('guarda la línea parcial y la completa al concatenar el siguiente trozo', () => {
    const first = parseNdjson('{"a":1}\n{"b":');
    expect(first.events).toEqual([{ a: 1 }]);
    expect(first.rest).toBe('{"b":');

    const second = parseNdjson(first.rest + '2}\n');
    expect(second.events).toEqual([{ b: 2 }]);
    expect(second.rest).toBe('');
  });

  it('ignora las líneas vacías', () => {
    expect(parseNdjson('\n{"a":1}\n\n').events).toEqual([{ a: 1 }]);
  });

  it('salta las líneas con JSON no válido', () => {
    expect(parseNdjson('no es json\n{"a":1}\n').events).toEqual([{ a: 1 }]);
  });
});
