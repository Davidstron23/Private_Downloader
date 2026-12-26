// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { classifyLinks, parseFileForUrls } from './fileParser';

const LINK_A = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const LINK_B = 'https://youtu.be/9bZkp7q19f0';
const LINK_C = 'https://www.youtube.com/shorts/abc123XYZ_-';

describe('classifyLinks', () => {
  it('separa los enlaces válidos de las líneas no reconocidas', () => {
    const text = `${LINK_A}
https://vimeo.com/123456
${LINK_B}
hola`;
    expect(classifyLinks(text)).toEqual({
      valid: [LINK_A, LINK_B],
      invalid: ['https://vimeo.com/123456', 'hola'],
    });
  });

  it('ignora líneas vacías, recorta espacios y quita duplicados válidos', () => {
    const text = `
  ${LINK_A}  

${LINK_A}
   
`;
    expect(classifyLinks(text)).toEqual({ valid: [LINK_A], invalid: [] });
  });

  it('devuelve listas vacías con texto vacío', () => {
    expect(classifyLinks('')).toEqual({ valid: [], invalid: [] });
    expect(classifyLinks('  \n ')).toEqual({ valid: [], invalid: [] });
  });

  it('acepta varios enlaces en una línea separados por comas o espacios', () => {
    expect(classifyLinks(`${LINK_A}, ${LINK_B},${LINK_C}`)).toEqual({
      valid: [LINK_A, LINK_B, LINK_C],
      invalid: [],
    });
  });

  it('en una línea mezclada quita duplicados y aparta lo que no es de YouTube', () => {
    expect(classifyLinks(`${LINK_A} https://vimeo.com/123456 hola ${LINK_A}`)).toEqual({
      valid: [LINK_A],
      invalid: ['https://vimeo.com/123456', 'hola'],
    });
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

  it('encuentra el enlace dentro de una frase, con la misma regla que al pegar', async () => {
    const mobile = 'https://m.youtube.com/watch?app=desktop&v=dQw4w9WgXcQ';
    const csv = [
      `"Escucha ${mobile}, es buena"`,
      `"La segunda (${LINK_B}). La tercera:${LINK_C}"`,
      'youtu.be/jNQXAC9IVRw.',
      'https://myoutube.com/watch?v=abc',
    ].join('\n');
    const file = new File([csv], 'lista.csv', { type: 'text/csv' });

    expect(await parseFileForUrls(file)).toEqual([mobile, LINK_B, LINK_C, 'youtu.be/jNQXAC9IVRw']);
  });
});
