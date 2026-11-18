import { useTheme } from '../hooks/useTheme';

export default function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-pressed={isDark}
      className="
        relative shrink-0 flex items-center justify-center
        before:absolute before:-inset-2 before:content-['']
        focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-surface-900
        w-14 h-7 rounded-full
        bg-surface-light-200 dark:bg-surface-800
        border border-surface-light-300 dark:border-surface-600
        hover:border-accent-400 dark:hover:border-accent-500/60
        transition-colors duration-150 active:scale-[0.97]
        group
      "
      aria-label={isDark ? 'Activar modo claro' : 'Activar modo oscuro'}
    >
      {/* Track glow effect */}
      <div
        className={`
        absolute inset-0 rounded-full opacity-0 group-hover:opacity-100
        transition-opacity duration-150
        ${isDark ? 'bg-accent-500/5' : 'bg-warn/5'}
      `}
      />

      {/* Sliding toggle */}
      <div
        className={`
        absolute left-1 w-5 h-5 rounded-full
        flex items-center justify-center
        transition-transform duration-200 ease-out
        ${
          isDark
            ? 'translate-x-7 bg-accent-500 shadow-lg shadow-accent-500/20'
            : 'translate-x-0 bg-warn shadow-lg shadow-warn/20'
        }
      `}
      >
        {/* Icon with rotation */}
        <div
          className={`
          transition-transform duration-200
          ${isDark ? 'rotate-0' : 'rotate-180'}
        `}
        >
          {isDark ? (
            // Moon icon
            <svg
              aria-hidden="true"
              className="w-3 h-3 text-surface-950"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z" />
            </svg>
          ) : (
            // Sun icon
            <svg
              aria-hidden="true"
              className="w-3 h-3 text-surface-950"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fillRule="evenodd"
                d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z"
                clipRule="evenodd"
              />
            </svg>
          )}
        </div>
      </div>

      {/* Optional: Subtle icons on track */}
      <div className="absolute inset-0 flex items-center justify-between px-2 pointer-events-none">
        <svg
          aria-hidden="true"
          className="w-3 h-3 text-warn/30 dark:text-warn/10 transition-colors"
          fill="currentColor"
          viewBox="0 0 20 20"
        >
          <path
            fillRule="evenodd"
            d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z"
            clipRule="evenodd"
          />
        </svg>
        <svg
          aria-hidden="true"
          className="w-3 h-3 text-accent-500/30 dark:text-accent-500/10 transition-colors"
          fill="currentColor"
          viewBox="0 0 20 20"
        >
          <path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z" />
        </svg>
      </div>
    </button>
  );
}
