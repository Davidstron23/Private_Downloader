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
      <select id={id} value={value} onChange={onChange} className="select-field text-sm">
        {children}
      </select>
      <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-faint">
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m7 10 5 5 5-5" />
        </svg>
      </div>
    </div>
  );
}
