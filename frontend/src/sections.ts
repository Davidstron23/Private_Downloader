export type Section = 'download' | 'convert' | 'library';

export const SECTIONS: { id: Section; label: string; hash: string }[] = [
  { id: 'download', label: 'Descargar', hash: '#descargar' },
  { id: 'convert', label: 'Convertir', hash: '#convertir' },
  { id: 'library', label: 'Biblioteca', hash: '#biblioteca' },
];

export function sectionFromHash(hash: string): Section {
  return SECTIONS.find((s) => s.hash === hash)?.id ?? SECTIONS[0].id;
}

export function nextSection(current: Section, key: string): Section {
  const index = SECTIONS.findIndex((s) => s.id === current);
  const step = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
  if (step === 0) return current;
  return SECTIONS[(index + step + SECTIONS.length) % SECTIONS.length].id;
}
