// Descargas y conversiones en marcha, para esperar a que limpien al cerrar.
export const jobs = new Set<Promise<unknown>>();

export function tracked<A extends unknown[]>(handler: (...args: A) => Promise<unknown>) {
  return (...args: A): Promise<unknown> => {
    const job = handler(...args).finally(() => jobs.delete(job));
    jobs.add(job);
    return job;
  };
}
