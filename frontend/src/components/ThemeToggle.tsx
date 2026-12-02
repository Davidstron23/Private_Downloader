import { useId } from 'react';
import { useTheme } from '../hooks/useTheme';
import { themeVisuals } from '../themeMorph';

// Ocho rayos del sol, calculados una vez
const RAYS = [0, 45, 90, 135, 180, 225, 270, 315].map((angle) => {
  const rad = (angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    angle,
    x1: (12 + 8.6 * cos).toFixed(2),
    y1: (12 + 8.6 * sin).toFixed(2),
    x2: (12 + 10.8 * cos).toFixed(2),
    y2: (12 + 10.8 * sin).toFixed(2),
  };
});

const CLOUD_PATH = 'M4 9h7.6a3.2 3.2 0 0 0 .4-6.4A4 4 0 0 0 4.4 2.9 3.05 3.05 0 0 0 4 9z';

function Cloud() {
  return (
    <svg
      viewBox="0 0 15 9"
      width="100%"
      height="100%"
      fill="currentColor"
      aria-hidden="true"
      className="block"
    >
      <path d={CLOUD_PATH} />
    </svg>
  );
}

// Sol que se transforma en luna: el núcleo crece, los rayos se recogen y un mordisco circular entra
function MorphIcon({ dark, maskId }: { dark: boolean; maskId: string }) {
  const v = themeVisuals(dark);
  return (
    <svg
      className="tm-svg"
      viewBox="0 0 24 24"
      width={16}
      height={16}
      aria-hidden="true"
      style={{ transform: v.spin }}
    >
      <mask id={maskId}>
        <rect x="-4" y="-4" width="32" height="32" fill="white" />
        <circle
          className="tm-bite"
          cx="12"
          cy="12"
          r="8.2"
          fill="black"
          style={{ transform: v.bite }}
        />
      </mask>
      <circle
        className="tm-core"
        cx="12"
        cy="12"
        r="8.5"
        fill="currentColor"
        mask={`url(#${maskId})`}
        style={{ transform: v.core }}
      />
      <g
        className="tm-rays"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        style={{ transform: v.rays, opacity: v.raysOpacity }}
      >
        {RAYS.map((r) => (
          <line key={r.angle} x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} />
        ))}
      </g>
    </svg>
  );
}

export default function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const dark = theme === 'dark';
  const v = themeVisuals(dark);
  // useId devuelve ":r1:"; los dos puntos dan guerra dentro de url(#…)
  const maskId = `tm-${useId().replace(/:/g, '')}`;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Modo oscuro"
      onClick={toggleTheme}
      className="ts"
    >
      <span className="ts-track" style={{ backgroundColor: v.trackBg }}>
        <span
          className="ts-cloud"
          aria-hidden="true"
          style={{
            right: 9,
            top: 9,
            width: 15,
            height: 9,
            opacity: v.cloudOpacity,
            transform: dark ? 'translateX(10px) scale(0.7)' : 'none',
          }}
        >
          <Cloud />
        </span>
        <span
          className="ts-cloud"
          aria-hidden="true"
          style={{
            right: 19,
            top: 21,
            width: 10,
            height: 6,
            opacity: v.cloudOpacity2,
            transform: dark ? 'translateX(10px) scale(0.7)' : 'none',
          }}
        >
          <Cloud />
        </span>
        {[
          { left: 13, top: 10, size: 3 },
          { left: 22, top: 19, size: 2 },
          { left: 15, top: 24, size: 2 },
        ].map((star) => (
          <span
            key={`${star.left}-${star.top}`}
            className="ts-star"
            aria-hidden="true"
            style={{
              left: star.left,
              top: star.top,
              width: star.size,
              height: star.size,
              opacity: v.starOpacity,
              transform: dark ? 'translateY(0) scale(1)' : 'translateY(3px) scale(0.4)',
            }}
          />
        ))}
        <span className="ts-knob" style={{ backgroundColor: v.knobBg, transform: v.knob }}>
          <MorphIcon dark={dark} maskId={maskId} />
        </span>
      </span>
    </button>
  );
}
