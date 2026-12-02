import { createContext, ReactNode, useState, useEffect, useLayoutEffect, useRef } from 'react';

export type Theme = 'light' | 'dark';

export interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
}

// Al cambiar de tema, <html> lleva esta clase un momento para que todo funda los colores
const FADE_CLASS = 'theme-fade';
const FADE_MS = 700;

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
    const root = document.documentElement;
    root.classList.add(FADE_CLASS);
    clearTimeout(fadeTimer.current);
    fadeTimer.current = setTimeout(() => root.classList.remove(FADE_CLASS), FADE_MS);
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}
