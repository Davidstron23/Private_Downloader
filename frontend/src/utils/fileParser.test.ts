// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { parseFileForUrls, parseTextForUrls } from './fileParser';

const LINK_A = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const LINK_B = 'https://youtu.be/9bZkp7q19f0';
const LINK_C = 'https://www.youtube.com/shorts/abc123XYZ_-';

describe('parseTextForUrls', () => {
  it('extrae los enlaces de un texto separados por saltos de línea, comas o espacios', () => {
    const text = `${LINK_A}\n${LINK_B},${LINK_C}`;
    expect(parseTextForUrls(text)).toEqual([LINK_A, LINK_B, LINK_C]);
  });

  it('descarta duplicados y lo que no es de YouTube al leer un texto', () => {
    const text = `${LINK_A} https://vimeo.com/123456 hola ${LINK_A}`;
    expect(parseTextForUrls(text)).toEqual([LINK_A]);
  });
});

describe('parseFileForUrls', () => {
  it('lee los enlaces de YouTube de un fichero CSV, sin duplicados', async () => {
    const csv = [
      `${LINK_A},canción uno`,
      `${LINK_B},canción dos`,
      `${LINK_A},canción uno repetida`,
      'https://vimeo.com/123456,no es de YouTube',
    ].join('\n');
    const file = new File([csv], 'lista.csv', { type: 'text/csv' });

    expect(await parseFileForUrls(file)).toEqual([LINK_A, LINK_B]);
  });
});
