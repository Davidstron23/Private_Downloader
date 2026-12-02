import { KeyboardEvent } from 'react';
import { SECTIONS, Section, nextSection } from '../sections';

interface SectionTabsProps {
  active: Section;
  onChange: (section: Section) => void;
}

export default function SectionTabs({ active, onChange }: SectionTabsProps) {
  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, current: Section) => {
    const next = nextSection(current, e.key);
    if (next === current) return;
    e.preventDefault();
    onChange(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label="Secciones"
      className="flex gap-1 border-b-2 border-surface-light-300 dark:border-surface-800"
    >
      {SECTIONS.map(({ id, label }) => {
        const selected = id === active;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={selected}
            aria-controls={`panel-${id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(id)}
            onKeyDown={(e) => handleKeyDown(e, id)}
            className={`
              -mb-0.5 px-4 py-3 text-sm font-display font-semibold cursor-pointer
              border-b-2 rounded-t-lg transition-colors duration-150 active:scale-[0.97]
              focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500
              ${
                selected
                  ? 'border-accent-600 dark:border-accent-400 text-accent-800 dark:text-accent-400 bg-white/60 dark:bg-surface-800/60'
                  : 'border-transparent text-slate-700 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-300'
              }
            `}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
