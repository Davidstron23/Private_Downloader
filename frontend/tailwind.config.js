/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  future: { hoverOnlyWhenSupported: true },
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Mono"', 'monospace'],
        body: ['"DM Sans"', 'sans-serif'],
      },
      colors: {
        surface: {
          950: '#0a0a0a',
          900: '#171717',
          800: '#262626',
          700: '#404040',
          600: '#525252',
        },
        'surface-light': {
          50: '#ffffff',
          100: '#f0f4f8',
          200: '#d9e2ec',
          300: '#bcccdc',
          400: '#9fb3c8',
          500: '#829ab1',
          600: '#627d98',
        },
        accent: {
          50: '#e6fff7',
          100: '#b3ffe6',
          200: '#80ffd4',
          300: '#4dffc3',
          400: '#1affb1',
          500: '#00e599',
          600: '#00b377',
          700: '#008055',
          800: '#005538',
          900: '#002b1c',
          glow: '#00ffaa',
          DEFAULT: '#00e599',
          dim: '#00b377',
        },
        danger: '#ff4466',
        warn: '#ffaa22',
      },
      animation: {
        'pulse-slow': 'pulse 3s ease-in-out infinite',
        'slide-up': 'slideUp 0.3s ease-out',
        'fade-in': 'fadeIn 0.4s ease-out',
        'bounce-subtle': 'bounceSubtle 0.5s ease-out',
        'glow-pulse': 'glowPulse 2s ease-in-out infinite',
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
        glowPulse: {
          '0%, 100%': {
            boxShadow: '0 0 20px rgba(0, 229, 153, 0.15), 0 0 60px rgba(0, 229, 153, 0.05)',
          },
          '50%': {
            boxShadow: '0 0 30px rgba(0, 229, 153, 0.25), 0 0 80px rgba(0, 229, 153, 0.08)',
          },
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
