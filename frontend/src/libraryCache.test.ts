import { expect, it } from 'vitest';
import { cachedLibrary, invalidateLibrary, libraryVersion, storeLibrary } from './libraryCache';

it('guarda la lista hasta que algo cambia y descarta las respuestas anteriores al cambio', () => {
  const antes = libraryVersion();
  storeLibrary(['a'], antes);
  expect(cachedLibrary()).toEqual(['a']);

  invalidateLibrary();
  expect(cachedLibrary()).toBeNull();

  storeLibrary(['a'], antes); // pedida antes del cambio, llega después
  expect(cachedLibrary()).toBeNull();
});
