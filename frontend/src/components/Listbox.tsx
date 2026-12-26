import { FocusEvent, KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from 'react';
import { CaretDownIcon as CaretDown } from '@phosphor-icons/react/dist/csr/CaretDown';
import { CheckIcon as Check } from '@phosphor-icons/react/dist/csr/Check';
import { nextIndex, optionId } from '../listbox';

export interface ListboxOption {
  value: string;
  // Texto principal de la opción (formato corto, nombre…)
  label: string;
  description?: string;
  // Chip a la derecha ("Recomendado")
  tag?: string | null;
}

export interface ListboxGroup {
  // Sin nombre, el grupo no lleva cabecera
  name?: string;
  options: ListboxOption[];
}

interface ListboxProps {
  value: string;
  onChange: (value: string) => void;
  groups: ListboxGroup[];
  // Etiqueta visible encima del disparador; sin ella hay que pasar ariaLabel
  label?: string;
  ariaLabel?: string;
  // Id base del componente; el disparador es `${id}` y la lista `${id}-list`
  id?: string;
  // Muestra el nombre en monoespaciada (formatos de fichero)
  mono?: boolean;
  // Versión compacta de 44 px: sin descripción ni chip en el disparador
  compact?: boolean;
  className?: string;
}

// Lista desplegable propia con el patrón ARIA listbox: el foco pasa a la lista al abrirla
// y la opción activa se anuncia con aria-activedescendant.
export default function Listbox({
  value,
  onChange,
  groups,
  label,
  ariaLabel,
  id,
  mono = false,
  compact = false,
  className = '',
}: ListboxProps) {
  const autoId = useId().replace(/:/g, '');
  const baseId = id ?? `lb-${autoId}`;
  const labelId = `${baseId}-label`;
  const listId = `${baseId}-list`;

  const flat = useMemo(() => groups.flatMap((g) => g.options), [groups]);
  const selectedIndex = flat.findIndex((o) => o.value === value);
  const selected = selectedIndex >= 0 ? flat[selectedIndex] : undefined;

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(Math.max(0, selectedIndex));
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const openList = (): void => {
    setActive(Math.max(0, selectedIndex));
    setOpen(true);
  };
  const closeList = (returnFocus: boolean): void => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  };
  const choose = (index: number): void => {
    const option = flat[index];
    if (option) onChange(option.value);
    closeList(true);
  };

  // Al abrir, el foco pasa a la lista
  useEffect(() => {
    if (open) listRef.current?.focus();
  }, [open]);

  // La opción activa siempre a la vista
  useEffect(() => {
    if (!open || flat.length === 0) return;
    document
      .getElementById(optionId(listId, flat[active]?.value ?? ''))
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active, flat, listId]);

  // Clic fuera cierra
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent): void => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const handleButtonKeyDown = (e: KeyboardEvent<HTMLButtonElement>): void => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      openList();
    }
  };

  const handleListKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp':
      case 'Home':
      case 'End':
        e.preventDefault();
        setActive((current) => nextIndex(current, flat.length, e.key));
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        choose(active);
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        closeList(true);
        break;
      case 'Tab':
        setOpen(false);
        break;
    }
  };

  // Si el foco sale del componente (por ejemplo con el ratón fuera de la lista), se cierra
  const handleBlur = (e: FocusEvent<HTMLDivElement>): void => {
    if (open && !rootRef.current?.contains(e.relatedTarget as Node | null) && e.relatedTarget) {
      setOpen(false);
    }
  };

  const nameClass = mono ? 'font-data text-[14px]' : 'text-[14px]';

  return (
    <div
      ref={rootRef}
      className={`relative flex flex-col gap-2.5 ${className}`}
      onBlur={handleBlur}
    >
      {label && (
        <label id={labelId} htmlFor={baseId} className="label">
          {label}
        </label>
      )}
      <button
        ref={buttonRef}
        id={baseId}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-labelledby={label ? `${labelId} ${baseId}` : undefined}
        aria-label={label ? undefined : ariaLabel}
        data-compact={compact}
        onClick={() => (open ? closeList(false) : openList())}
        onKeyDown={handleButtonKeyDown}
        className="dd-trigger"
      >
        <span className={`${nameClass} ${compact ? 'min-w-0 flex-1 truncate' : ''}`}>
          {selected?.label ?? ''}
        </span>
        {!compact && (
          <span className="min-w-0 flex-1 truncate text-[13px] text-muted">
            {selected?.description}
          </span>
        )}
        {!compact && selected?.tag && (
          <span className="tag-chip hidden min-[480px]:inline-flex">{selected.tag}</span>
        )}
        <span className="dd-caret">
          <CaretDown size={16} weight="regular" aria-hidden="true" />
        </span>
      </button>

      <div
        ref={listRef}
        id={listId}
        role="listbox"
        tabIndex={-1}
        aria-labelledby={label ? labelId : undefined}
        aria-label={label ? undefined : ariaLabel}
        aria-activedescendant={
          open && flat[active] ? optionId(listId, flat[active].value) : undefined
        }
        data-open={open}
        onKeyDown={handleListKeyDown}
        className="dd-panel"
      >
        {groups.map((group, gi) => {
          const groupLabelId = `${listId}-g${gi}`;
          return (
            <div
              key={group.name ?? gi}
              role="group"
              aria-labelledby={group.name ? groupLabelId : undefined}
              className="flex flex-col gap-0.5"
            >
              {group.name && (
                <span id={groupLabelId} className="dd-group-name">
                  {group.name}
                </span>
              )}
              {group.options.map((option) => {
                const index = flat.findIndex((o) => o.value === option.value);
                return (
                  <div
                    key={option.value}
                    id={optionId(listId, option.value)}
                    role="option"
                    aria-selected={option.value === value}
                    data-active={index === active}
                    onPointerMove={() => index !== active && setActive(index)}
                    onClick={() => choose(index)}
                    className="dd-row"
                  >
                    <span
                      className={`${mono ? 'w-11 font-data text-[13px]' : 'text-[13.5px]'} flex-none text-ink`}
                    >
                      {option.label}
                    </span>
                    {option.description && (
                      <span className="min-w-0 flex-1 text-[13px] text-muted">
                        {option.description}
                      </span>
                    )}
                    {!option.description && <span className="flex-1" />}
                    <span
                      className="flex text-accent"
                      style={{ opacity: option.value === value ? 1 : 0 }}
                    >
                      <Check size={15} weight="regular" aria-hidden="true" />
                    </span>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
