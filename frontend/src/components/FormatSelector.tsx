import { ChangeEvent } from 'react';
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
    <div className="flex flex-col gap-2">
      <fieldset className="flex flex-col gap-2 min-w-0 border-0 p-0 m-0">
        <legend className="mb-2 p-0 text-xs font-display text-slate-700 dark:text-zinc-400 uppercase tracking-wider font-semibold">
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
                rounded-lg px-4 py-2.5 text-sm font-medium shadow-sm transition-all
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
      <label
        htmlFor={selectId}
        className="text-xs font-display text-slate-700 dark:text-zinc-400 uppercase tracking-wider font-semibold"
      >
        {label}
      </label>
      <div className="relative">
        <select
          id={selectId}
          value={format}
          onChange={handleChange}
          className="
            w-full appearance-none
            bg-white dark:bg-surface-800
            border-2 border-surface-light-500 dark:border dark:border-surface-700
            text-slate-900 dark:text-zinc-200 text-sm font-medium
            rounded-lg px-4 py-2.5 pr-10
            focus:outline-none
            focus:border-accent-600 dark:focus:border-accent-500/50
            focus:ring-2 focus:ring-accent-400 dark:focus:ring-accent-500/60
            transition-all cursor-pointer
            shadow-sm
          "
        >
          {formatsOfKind(activeKind).map((f) => (
            <option key={f.value} value={f.value}>
              {formatOptionLabel(f)}
            </option>
          ))}
        </select>
        <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
          <svg
            aria-hidden="true"
            className="w-4 h-4 text-slate-700 dark:text-zinc-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </div>
    </div>
  );
}
