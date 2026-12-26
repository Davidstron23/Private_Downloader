// Lógica pura de navegación con teclado para listbox y grupos de radio.

interface NextIndexOptions {
  // Da la vuelta en los extremos (radiogroup); un listbox se queda en el extremo
  wrap?: boolean;
}

// Siguiente posición según la tecla; devuelve la actual si no hay a dónde ir y -1 si la lista está vacía
export function nextIndex(
  current: number,
  count: number,
  key: string,
  options: NextIndexOptions = {},
): number {
  if (count <= 0) return -1;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;

  const step =
    key === 'ArrowDown' || key === 'ArrowRight'
      ? 1
      : key === 'ArrowUp' || key === 'ArrowLeft'
        ? -1
        : 0;
  if (step === 0) return current;

  // Sin selección previa: ArrowDown entra por el principio y ArrowUp por el final
  if (current < 0) return step === 1 ? 0 : count - 1;

  const next = current + step;
  if (options.wrap) return (next + count) % count;
  return next < 0 || next >= count ? current : next;
}

// Id del <li>/<button> de una opción, para aria-activedescendant
export function optionId(listId: string, value: string): string {
  return `${listId}-opt-${value}`;
}
