// Última lista recibida, para pintar la Biblioteca al instante al volver a ella.
// Todo lo que cambia ficheros la invalida: nunca se enseña una lista anterior al cambio.

let cached: unknown[] | null = null;
let version = 0;

export function cachedLibrary<T>(): T[] | null {
  return cached as T[] | null;
}

// Se anota antes de pedir la lista y se entrega al guardarla
export function libraryVersion(): number {
  return version;
}

export function storeLibrary(files: unknown[], requestedAt: number): void {
  // Si algo cambió mientras llegaba, la respuesta ya puede ser vieja
  if (requestedAt === version) cached = files;
}

export function invalidateLibrary(): void {
  cached = null;
  version++;
}
