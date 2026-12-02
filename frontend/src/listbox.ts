// Lógica pura de navegación con teclado para listbox y grupos de radio.

interface NextIndexOptions {
  // Da la vuelta en los extremos (radiogroup); un listbox se queda en el extremo
  wrap?: boolean;
  isDisabled?: (index: number) => boolean;
}

// Siguiente posición según la tecla; devuelve la actual si no hay a dónde ir y -1 si la lista está vacía
export function nextIndex(
  current: number,
  count: number,
  key: string,
  options: NextIndexOptions = {},
): number {
  if (count <= 0) return -1;
  const { wrap = false, isDisabled = () => false } = options;

  const findFrom = (start: number, step: 1 | -1): number => {
    for (let i = start; i >= 0 && i < count; i += step) {
      if (!isDisabled(i)) return i;
    }
    return -1;
  };

  if (key === 'Home') {
    const found = findFrom(0, 1);
    return found === -1 ? current : found;
  }
  if (key === 'End') {
    const found = findFrom(count - 1, -1);
    return found === -1 ? current : found;
  }

  const step =
    key === 'ArrowDown' || key === 'ArrowRight'
      ? 1
      : key === 'ArrowUp' || key === 'ArrowLeft'
        ? -1
        : 0;
  if (step === 0) return current;

  // Sin selección previa: ArrowDown entra por el principio y ArrowUp por el final
  if (current < 0) {
    const found = step === 1 ? findFrom(0, 1) : findFrom(count - 1, -1);
    return found === -1 ? current : found;
  }

  for (let n = 1; n <= count; n += 1) {
    let i = current + step * n;
    if (wrap) i = ((i % count) + count) % count;
    else if (i < 0 || i >= count) return current;
    if (i === current) return current;
    if (!isDisabled(i)) return i;
  }
  return current;
}

// Id del <li>/<button> de una opción, para aria-activedescendant
export function optionId(listId: string, value: string): string {
  return `${listId}-opt-${value}`;
}
