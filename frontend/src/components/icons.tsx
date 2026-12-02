// Iconos propios que Phosphor no cubre con el trazo aprobado

// Flecha corta del botón de descarga (la "corta" elegida en el diseño)
export function ArrowShort({ size = 24 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="block"
    >
      <path d="M12 6.5v10" />
      <path d="m7.75 12.5 4.25 4.25 4.25-4.25" />
    </svg>
  );
}

// Check de solo trazo (sin círculo) para la pastilla de estado y la cola
export function CheckStroke({ size = 13, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`block flex-none ${className}`}
    >
      <path d="m6 12.5 4 4 8-9" />
    </svg>
  );
}
