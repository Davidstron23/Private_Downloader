import { describe, it, expect } from 'vitest';
import { isValidYouTubeUrl } from './downloader';

describe('isValidYouTubeUrl', () => {
  it('acepta enlaces watch, youtu.be, shorts y music', () => {
    const urls = [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ',
      'https://www.youtube.com/shorts/abc123XYZ_-',
      'https://music.youtube.com/watch?v=dQw4w9WgXcQ',
    ];
    for (const url of urls) {
      expect(isValidYouTubeUrl(url), url).toBe(true);
    }
  });

  it('acepta enlaces con parámetros extra, como los de una lista de reproducción', () => {
    const urls = [
      'https://www.youtube.com/watch?v=tx83HU7t_0E&list=PLtKoi37ubAW1UW1At-ySR3RE-keZuDOHN&index=3',
      'https://www.youtube.com/watch?v=40xG4bMr9F4&list=RD40xG4bMr9F4&start_radio=1',
    ];
    for (const url of urls) {
      expect(isValidYouTubeUrl(url), url).toBe(true);
    }
  });

  it('rechaza otros dominios, el texto vacío y el texto suelto', () => {
    const texts = ['https://vimeo.com/123456', 'https://example.com/watch?v=abc', '', 'hola mundo'];
    for (const text of texts) {
      expect(isValidYouTubeUrl(text), JSON.stringify(text)).toBe(false);
    }
  });
});
