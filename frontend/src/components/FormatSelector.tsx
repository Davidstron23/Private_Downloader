import { FormatKind, defaultFormat, formatGroups, formatShortLabel, kindOf } from '../formats';
import KindSwitch from './KindSwitch';
import Listbox, { ListboxGroup } from './Listbox';

interface FormatSelectorProps {
  format: string;
  onChange: (format: string) => void;
  label?: string;
  // Id del disparador de la lista (se usa para enlazar etiquetas y en pruebas)
  selectId?: string;
  // Tipos que se pueden elegir; los demás se muestran deshabilitados.
  allowedKinds?: FormatKind[];
}

function groupsOf(kind: FormatKind): ListboxGroup[] {
  return formatGroups(kind).map((g) => ({
    name: g.name,
    options: g.items.map((f) => ({
      value: f.value,
      label: formatShortLabel(f),
      description: f.desc,
      tag: f.tag,
    })),
  }));
}

// Interruptor Audio/Vídeo + lista de formatos de salida
export default function FormatSelector({
  format,
  onChange,
  label = 'Formato de salida',
  selectId = 'output-format',
  allowedKinds = ['audio', 'video'],
}: FormatSelectorProps) {
  const activeKind = kindOf(format);

  const handleKindChange = (kind: FormatKind) => {
    if (kind !== activeKind) onChange(defaultFormat(kind));
  };

  return (
    <div className="flex flex-col gap-[26px]">
      <KindSwitch value={activeKind} onChange={handleKindChange} allowedKinds={allowedKinds} />
      <Listbox
        id={selectId}
        label={label}
        value={format}
        onChange={onChange}
        groups={groupsOf(activeKind)}
        mono
      />
    </div>
  );
}
