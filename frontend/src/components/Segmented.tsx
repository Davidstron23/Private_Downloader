import { KeyboardEvent, useRef } from 'react';
import { nextIndex } from '../listbox';
import './library.css';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  ariaLabel: string;
}

// Segmentado deslizante genérico (radiogroup con flechas y pieza que se desliza)
export default function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: SegmentedProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    if (e.key === 'Tab') return;
    const target = nextIndex(index, options.length, e.key, { wrap: true });
    if (target === index) return;
    e.preventDefault();
    onChange(options[target].value);
    refs.current[target]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="lib-seg"
      style={{ '--seg-count': options.length } as React.CSSProperties}
    >
      <span
        aria-hidden="true"
        className="lib-seg-thumb"
        style={{ transform: `translateX(${activeIndex * 100}%)` }}
      />
      {options.map((option, i) => {
        const checked = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(e) => handleKeyDown(e, i)}
            className="lib-seg-btn"
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
