import { toListbox } from '../convert';
import { FormatKind, defaultFormat, formatGroups, kindOf } from '../formats';
import KindSwitch from './KindSwitch';
import Listbox from './Listbox';

interface FormatSelectorProps {
  format: string;
  onChange: (format: string) => void;
}

// Interruptor Audio/Vídeo + lista de formatos de salida
export default function FormatSelector({ format, onChange }: FormatSelectorProps) {
  const activeKind = kindOf(format);

  const handleKindChange = (kind: FormatKind) => {
    if (kind !== activeKind) onChange(defaultFormat(kind));
  };

  return (
    <div className="flex flex-col gap-[26px]">
      <KindSwitch value={activeKind} onChange={handleKindChange} />
      <Listbox
        id="output-format"
        label="Formato de salida"
        value={format}
        onChange={onChange}
        groups={toListbox(formatGroups(activeKind))}
        mono
      />
    </div>
  );
}
