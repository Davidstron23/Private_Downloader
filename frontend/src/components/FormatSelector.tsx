import { ChangeEvent } from 'react';
import Select from './Select';
import { FormatKind, defaultFormat, formatOptionLabel, formatsOfKind, kindOf } from '../formats';

interface FormatSelectorProps {
  format: string;
  onChange: (format: string) => void;
  label?: string;
  selectId?: string;
  // Tipos que se pueden elegir; los demás se muestran deshabilitados.
  allowedKinds?: FormatKind[];
}

const KINDS: { kind: FormatKind; label: string }[] = [
  { kind: 'audio', label: 'Audio' },
  { kind: 'video', label: 'Vídeo' },
];

export default function FormatSelector({
  format,
  onChange,
  label = 'Formato de salida',
  selectId = 'output-format',
  allowedKinds = ['audio', 'video'],
}: FormatSelectorProps) {
  const activeKind = kindOf(format);

  const handleKindClick = (kind: FormatKind) => {
    if (kind !== activeKind) onChange(defaultFormat(kind));
  };

  const handleChange = (e: ChangeEvent<HTMLSelectElement>) => {
    onChange(e.target.value);
  };

  return (
    <div className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-1.5 min-w-0 border-0 p-0 m-0">
        <legend className="mb-1.5 p-0 text-xs font-display text-slate-700 dark:text-zinc-400 uppercase tracking-wider font-semibold">
          Tipo
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {KINDS.map(({ kind, label }) => {
            const active = kind === activeKind;
            const disabled = !allowedKinds.includes(kind);
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={active}
                aria-disabled={disabled}
                disabled={disabled}
                onClick={() => handleKindClick(kind)}
                className={`
                rounded-lg px-4 py-2.5 text-sm font-medium shadow-sm transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out
                active:scale-[0.97] disabled:active:scale-100
                ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}
                border-2 dark:border
                focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-surface-900
                ${
                  active
                    ? 'bg-accent-600 dark:bg-accent-500 border-accent-600 dark:border-accent-500 text-slate-950'
                    : 'bg-white dark:bg-surface-800 border-surface-light-500 dark:border-surface-700 text-slate-900 dark:text-zinc-200'
                }
              `}
              >
                {label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={selectId}
          className="text-xs font-display text-slate-700 dark:text-zinc-400 uppercase tracking-wider font-semibold"
        >
          {label}
        </label>
        <Select id={selectId} value={format} onChange={handleChange}>
          {formatsOfKind(activeKind).map((f) => (
            <option key={f.value} value={f.value}>
              {formatOptionLabel(f)}
            </option>
          ))}
        </Select>
      </div>
    </div>
  );
}
