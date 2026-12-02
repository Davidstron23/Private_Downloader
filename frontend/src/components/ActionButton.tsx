import { ReactNode, useEffect, useRef, useState } from 'react';
import { ArrowShort } from './icons';

interface ActionButtonProps {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  // En curso: sin relleno ni animaciones de hover, y aria-busy
  busy?: boolean;
  // Icono dentro de la isla (por defecto, la flecha corta de descargar)
  icon?: ReactNode;
  // Clase extra para el contenedor del icono: otra animación en lugar de la caída de la flecha
  iconClassName?: string;
  // Si el icono hace la animación de caída al pulsar (arrow-drop, 620 ms)
  dropOnClick?: boolean;
  type?: 'button' | 'submit';
  className?: string;
  'aria-describedby'?: string;
}

const DROP_MS = 640;

// Botón principal: pastilla con relleno que avanza al pasar el ratón e isla circular con icono
export default function ActionButton({
  children,
  onClick,
  disabled = false,
  busy = false,
  icon,
  iconClassName = '',
  dropOnClick = true,
  type = 'button',
  className = '',
  'aria-describedby': describedBy,
}: ActionButtonProps) {
  const [firing, setFiring] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const handleClick = (): void => {
    if (dropOnClick && !disabled && !busy) {
      setFiring(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setFiring(false), DROP_MS);
    }
    onClick?.();
  };

  return (
    <button
      type={type}
      disabled={disabled}
      aria-busy={busy || undefined}
      aria-describedby={describedBy}
      onClick={handleClick}
      className={`cta ${busy ? 'is-busy' : ''} ${className}`}
    >
      <span className="cta-fill" aria-hidden="true" />
      <span className="cta-label">{children}</span>
      <span className="cta-isle" aria-hidden="true">
        <span className="cta-isle-disc">
          <span className={`cta-arrow ${firing ? 'is-firing' : ''} ${iconClassName}`}>
            {icon ?? <ArrowShort size={24} />}
          </span>
        </span>
      </span>
    </button>
  );
}
