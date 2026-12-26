import { KeyboardEvent, ReactNode } from 'react';
import { DownloadSimpleIcon as DownloadSimple } from '@phosphor-icons/react/dist/csr/DownloadSimple';
import { SwapIcon as Swap } from '@phosphor-icons/react/dist/csr/Swap';
import { VinylRecordIcon as VinylRecord } from '@phosphor-icons/react/dist/csr/VinylRecord';
import { SECTIONS, Section, nextSection } from '../sections';

interface SectionTabsProps {
  active: Section;
  onChange: (section: Section) => void;
}

const ICONS: Record<Section, ReactNode> = {
  download: <DownloadSimple size={21} weight="regular" aria-hidden="true" />,
  convert: <Swap size={21} weight="duotone" aria-hidden="true" />,
  library: <VinylRecord size={21} weight="duotone" aria-hidden="true" />,
};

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
      className="flex gap-1 shadow-[inset_0_-1px_0_var(--edge)]"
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
            className="tab rounded-t-lg"
          >
            <span className={`hidden sm:flex ${selected ? 'text-accent' : ''}`}>{ICONS[id]}</span>
            {label}
          </button>
        );
      })}
    </div>
  );
}
