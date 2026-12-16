import { createContext, ReactNode, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';

export type Theme = 'light' | 'dark';

export interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
}

// Al cambiar de tema, <html> lleva esta clase un momento para que todo funda los colores
const FADE_CLASS = 'theme-fade';
const FADE_MS = 700;

// startViewTransition no está en todos los tipos de lib.dom
type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => unknown;
};

export const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

interface ThemeProviderProps {
  children: ReactNode;
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const [theme, setTheme] = useState<Theme>(() => {
    // Leer de localStorage o usar preferencia del sistema
    const stored = localStorage.getItem('theme') as Theme | null;
    if (stored) return stored;

    // Detectar preferencia del sistema
    if (window.matchMedia('(prefers-color-scheme: light)').matches) {
      return 'light';
    }
    return 'dark';
  });

  // Aplicar clase 'dark' al <html> cuando sea necesario. Es layout effect para no quedarse
  // nunca un frame por detrás (el script de index.html ya la pone antes del primer pintado)
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  const fadeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(fadeTimer.current), []);

  const toggleTheme = () => {
    const flip = (prev: Theme): Theme => (prev === 'dark' ? 'light' : 'dark');
    const doc = document as ViewTransitionDocument;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Con View Transitions el navegador funde la foto vieja con la nueva; flushSync deja
    // el DOM (y la clase `dark`) ya actualizado cuando toma la foto nueva
    if (doc.startViewTransition && !reduced) {
      doc.startViewTransition(() => {
        flushSync(() => setTheme(flip));
      });
      return;
    }
    // Sin animación si pide menos movimiento
    if (reduced) {
      setTheme(flip);
      return;
    }
    // Sin la API: fundido de colores con la clase en <html>
    const root = document.documentElement;
    root.classList.add(FADE_CLASS);
    clearTimeout(fadeTimer.current);
    fadeTimer.current = setTimeout(() => root.classList.remove(FADE_CLASS), FADE_MS);
    setTheme(flip);
  };

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}
