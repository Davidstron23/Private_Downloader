// Valores visuales del interruptor de tema (sol que se transforma en luna).

export interface ThemeVisuals {
  knob: string;
  trackBg: string;
  knobBg: string;
  starOpacity: number;
  cloudOpacity: number;
  cloudOpacity2: number;
  // Giro del svg, núcleo, mordisco y rayos del sol/luna
  spin: string;
  core: string;
  bite: string;
  rays: string;
  raysOpacity: number;
}

// Grosor de luna aprobado (4.5): el mordisco recorre (grosor - 0.3) * cos 45º en diagonal
const BITE = Number(((4.5 - 0.3) * 0.7071).toFixed(2));
const BITE_FAR = BITE + 14;
const SPIN = 25;

export function themeVisuals(dark: boolean): ThemeVisuals {
  return {
    knob: dark ? 'translateX(32px)' : 'translateX(0px)',
    trackBg: dark ? '#E6E6EB' : '#D1CBF6',
    knobBg: dark ? '#21222C' : '#FFFFFF',
    starOpacity: dark ? 1 : 0,
    cloudOpacity: dark ? 0 : 0.95,
    cloudOpacity2: dark ? 0 : 0.75,
    spin: dark ? `rotate(${SPIN}deg)` : `rotate(${SPIN - 90}deg)`,
    core: dark ? 'scale(1)' : 'scale(0.52)',
    bite: dark ? `translate(${BITE}px, ${-BITE}px)` : `translate(${BITE_FAR}px, ${-BITE_FAR}px)`,
    rays: dark ? 'scale(0.55) rotate(-45deg)' : 'scale(1) rotate(0deg)',
    raysOpacity: dark ? 0 : 1,
  };
}
