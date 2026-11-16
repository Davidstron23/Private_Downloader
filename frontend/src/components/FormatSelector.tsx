import { ChangeEvent } from 'react';

interface FormatOption {
  value: string;
  label: string;
  desc: string;
  tag: string | null;
}

interface FormatSelectorProps {
  format: string;
  onChange: (format: string) => void;
}

const FORMATS: FormatOption[] = [
  { value: 'mp3', label: 'MP3', desc: 'Universal, funciona en todo', tag: 'Recommended' },
  { value: 'ogg', label: 'OGG Vorbis', desc: 'Popular en videojuegos y mods', tag: 'For mods' },
  { value: 'opus', label: 'Opus', desc: 'Moderno, mejor calidad/tamaño', tag: null },
  { value: 'm4a', label: 'M4A (AAC)', desc: 'Formato Apple/iTunes', tag: null },
  { value: 'flac', label: 'FLAC', desc: 'Sin pérdida, archivos grandes', tag: 'Lossless' },
  { value: 'wav', label: 'WAV', desc: 'Sin comprimir, máxima calidad', tag: 'Lossless' },
  { value: 'mp4', label: 'MP4 (vídeo)', desc: 'Vídeo con imagen y sonido', tag: 'Video' },
  { value: 'webm', label: 'WebM (vídeo)', desc: 'Formato nativo de YouTube', tag: 'Video' },
  { value: 'mkv', label: 'MKV (vídeo)', desc: 'Máxima calidad, ideal para editar', tag: 'Video' },
];

export default function FormatSelector({ format, onChange }: FormatSelectorProps) {
  const handleChange = (e: ChangeEvent<HTMLSelectElement>) => {
    onChange(e.target.value);
  };

  return (
    <div className="flex flex-col gap-2">
      <label className="text-xs font-display text-slate-700 dark:text-zinc-500 uppercase tracking-wider font-semibold">
        Output Format
      </label>
      <div className="relative">
        <select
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
            focus:ring-2 focus:ring-accent-400 dark:focus:ring-accent-500/20
            transition-all cursor-pointer
            shadow-sm
          "
        >
          {FORMATS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label} — {f.desc} {f.tag ? `[${f.tag}]` : ''}
            </option>
          ))}
        </select>
        <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
          <svg
            className="w-4 h-4 text-slate-700 dark:text-zinc-500"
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
