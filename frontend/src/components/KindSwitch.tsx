import { KeyboardEvent, useRef } from 'react';
import { FilmStripIcon as FilmStrip } from '@phosphor-icons/react/dist/csr/FilmStrip';
import { WaveformIcon as Waveform } from '@phosphor-icons/react/dist/csr/Waveform';
import { FormatKind } from '../formats';
import { nextIndex } from '../listbox';

interface KindSwitchProps {
  value: FormatKind;
  onChange: (kind: FormatKind) => void;
  // Tipos que se pueden elegir; los demás se muestran deshabilitados
  allowedKinds?: FormatKind[];
  ariaLabel?: string;
}

const KINDS: { kind: FormatKind; label: string }[] = [
  { kind: 'audio', label: 'Audio' },
  { kind: 'video', label: 'Vídeo' },
];

// Interruptor deslizante Audio / Vídeo: radiogroup con flechas y pieza que se desliza
export default function KindSwitch({
  value,
  onChange,
  allowedKinds = ['audio', 'video'],
  ariaLabel = 'Tipo de descarga',
}: KindSwitchProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndex = KINDS.findIndex((k) => k.kind === value);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const target = nextIndex(index, KINDS.length, e.key, {
      wrap: true,
      isDisabled: (i) => !allowedKinds.includes(KINDS[i].kind),
    });
    if (target === index || e.key === 'Tab') return;
    e.preventDefault();
    onChange(KINDS[target].kind);
    refs.current[target]?.focus();
  };

  return (
    <div role="radiogroup" aria-label={ariaLabel} className="sw-track">
      <span
        aria-hidden="true"
        className="sw-thumb"
        style={{ transform: activeIndex === 1 ? 'translateX(100%)' : 'translateX(0%)' }}
      />
      {KINDS.map(({ kind, label }, i) => {
        const checked = kind === value;
        const disabled = !allowedKinds.includes(kind);
        return (
          <button
            key={kind}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            disabled={disabled}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(kind)}
            onKeyDown={(e) => handleKeyDown(e, i)}
            className="sw-btn"
          >
            <span className="sw-icon flex">
              {kind === 'audio' ? (
                <Waveform size={22} weight="regular" aria-hidden="true" />
              ) : (
                <FilmStrip size={22} weight="duotone" aria-hidden="true" />
              )}
            </span>
            {label}
          </button>
        );
      })}
    </div>
  );
}
