// Color que sale de una variable CSS y admite modificadores de opacidad (bg-accent/10)
const tok =
  (name) =>
  ({ opacityValue }) =>
    opacityValue === undefined || String(opacityValue).startsWith('var(')
      ? `var(--${name})`
      : `color-mix(in srgb, var(--${name}) ${Number(opacityValue) * 100}%, transparent)`;

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  future: { hoverOnlyWhenSupported: true },
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Sora', 'system-ui', 'sans-serif'],
        data: ['"Fragment Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        accent: tok('accent'),
        // Tokens del rediseño (#74): variables CSS en index.css
        bg: tok('bg'),
        card: tok('card'),
        well: tok('well'),
        thumb: tok('thumb'),
        edge: { DEFAULT: tok('edge'), 2: tok('edge2'), soft: tok('edge'), strong: tok('edge2') },
        ink: tok('ink'),
        muted: tok('muted'),
        faint: tok('faint'),
        fill: tok('fill'),
        'on-accent': tok('on-accent'),
        action: { DEFAULT: tok('action'), fill: tok('action-fill') },
        'on-action': tok('on-action'),
        progress: tok('progress'),
        isle: { DEFAULT: tok('isle'), ink: tok('isle-ink') },
        soft: tok('soft'),
        ring: tok('ring'),
        ok: { DEFAULT: tok('ok'), soft: tok('ok-soft') },
        danger: { DEFAULT: tok('danger'), soft: tok('danger-soft') },
        'on-danger': tok('on-danger'),
        warn: tok('warn'),
        // Alias de la fase anterior: apuntan a los tokens nuevos. Se borrarán en la limpieza final.
        night: tok('bg'),
        smoke: { DEFAULT: tok('card'), deep: tok('card') },
        cream: tok('ink'),
        haze: tok('muted'),
        dusk: tok('faint'),
        tube: tok('accent'),
        violet: tok('accent'),
        ember: { DEFAULT: tok('danger'), bg: tok('danger-soft') },
        'on-tube': tok('on-accent'),
        success: tok('ok'),
        info: tok('accent'),
        status: { warn: tok('warn'), danger: tok('danger') },
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        thumb: 'var(--shadow-thumb)',
        panel: 'var(--shadow-panel)',
      },
      animation: {
        'pulse-slow': 'pulse 3s ease-in-out infinite',
        'slide-up': 'slideUp 0.3s ease-out',
        'fade-in': 'fadeIn 0.4s ease-out',
        'bounce-subtle': 'bounceSubtle 0.5s ease-out',
        'wave-slow': 'waveSlow 8s ease-in-out infinite',
        indeterminate: 'indeterminate 1.2s ease-in-out infinite',
      },
      keyframes: {
        indeterminate: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(300%)' },
        },
        slideUp: {
          '0%': { transform: 'translateY(10px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        bounceSubtle: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-5px)' },
        },
        waveSlow: {
          '0%, 100%': { transform: 'translateY(0) translateX(0) scale(1)' },
          '33%': { transform: 'translateY(-20px) translateX(10px) scale(1.05)' },
          '66%': { transform: 'translateY(10px) translateX(-10px) scale(0.95)' },
        },
      },
    },
  },
  plugins: [],
};
