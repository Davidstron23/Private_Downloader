import { ReactNode, ChangeEvent } from 'react';

interface SelectProps {
  id: string;
  value: string | number;
  onChange: (e: ChangeEvent<HTMLSelectElement>) => void;
  children: ReactNode;
  // Clases del contenedor (anchura, posición en la rejilla…)
  className?: string;
}

// Select con el aspecto único de la app: sin flecha nativa y con chevron propio
export default function Select({ id, value, onChange, children, className = '' }: SelectProps) {
  return (
    <div className={`relative ${className}`}>
      <select
        id={id}
        value={value}
        onChange={onChange}
        className="
          w-full appearance-none pr-9
          bg-white dark:bg-surface-800
          border-2 border-surface-light-500 dark:border dark:border-surface-700
          text-slate-900 dark:text-zinc-200 text-sm font-medium
          rounded-lg px-4 py-2.5
          focus:outline-none
          focus:border-accent-600 dark:focus:border-accent-500/50
          focus:ring-2 focus:ring-accent-400 dark:focus:ring-accent-500/60
          transition-[border-color,box-shadow] duration-150 cursor-pointer
          shadow-sm
        "
      >
        {children}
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
  );
}
