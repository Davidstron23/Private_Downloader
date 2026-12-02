import { useEffect, useState } from 'react';
import { useSocket } from './hooks/useSocket';
import { classifyLinks } from './utils/fileParser';
import { downloadDisabledReason } from './ui';
import StatusBanner from './components/StatusBanner';
import FormatSelector from './components/FormatSelector';
import UrlInput from './components/UrlInput';
import DownloadQueue from './components/DownloadQueue';
import ConvertPanel from './components/ConvertPanel';
import FileLibrary from './components/FileLibrary';
import ThemeToggle from './components/ThemeToggle';
import SectionTabs from './components/SectionTabs';
import { SECTIONS, Section, sectionFromHash } from './sections';

export default function App() {
  const [urlText, setUrlText] = useState<string>('');
  const [format, setFormat] = useState<string>('mp3');
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [libraryRefresh, setLibraryRefresh] = useState<number>(0);
  const [section, setSection] = useState<Section>(() => sectionFromHash(window.location.hash));

  useEffect(() => {
    const onHashChange = (): void => setSection(sectionFromHash(window.location.hash));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleSectionChange = (next: Section): void => {
    const target = SECTIONS.find((s) => s.id === next);
    if (target) window.location.hash = target.hash;
    setSection(next);
  };

  const {
    isConnected,
    downloads,
    queueStatus,
    queueDone,
    serverStatus,
    startDownload,
    cancelDownload,
    clearDownloads,
  } = useSocket();

  const [prevQueueDone, setPrevQueueDone] = useState<boolean>(queueDone);
  if (queueDone !== prevQueueDone) {
    setPrevQueueDone(queueDone);
    if (queueDone) {
      setIsDownloading(false);
      setLibraryRefresh((prev) => prev + 1);
    }
  }

  const handleStartDownload = (): void => {
    const urls = classifyLinks(urlText).valid;
    if (urls.length === 0) return;
    setIsDownloading(true);
    startDownload(urls, format);
  };

  const handleCancel = (): void => {
    cancelDownload();
    setIsDownloading(false);
  };

  const parsedUrls = classifyLinks(urlText).valid;
  const canStart = parsedUrls.length > 0 && isConnected && !isDownloading;
  const disabledReason = downloadDisabledReason({
    connected: isConnected,
    validCount: parsedUrls.length,
    downloading: isDownloading,
  });

  return (
    <div className="noise-bg min-h-screen bg-surface-light-100 dark:bg-surface-900 relative overflow-hidden">
      {/* Background effects */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        {/* Diffused circles - Dark mode */}
        <div className="hidden dark:block absolute inset-0">
          <div className="absolute top-0 right-0 w-96 h-96 bg-accent-500/10 rounded-full blur-3xl" />
          <div className="absolute bottom-0 left-0 w-96 h-96 bg-accent-400/10 rounded-full blur-3xl" />
        </div>

        {/* Diffused circles - Light mode */}
        <div className="block dark:hidden absolute inset-0">
          <div className="absolute top-0 right-0 w-96 h-96 bg-accent-400/20 rounded-full blur-3xl" />
          <div className="absolute bottom-0 left-0 w-96 h-96 bg-accent-300/15 rounded-full blur-3xl" />
        </div>
      </div>

      {/* Content wrapper con z-index para estar sobre los gradients */}
      <div className="relative z-10 max-w-2xl mx-auto px-4 py-8 sm:py-12">
        <header className="mb-8 sm:mb-10">
          <div className="flex items-center justify-between mb-2">
            <div className="flex min-w-0 items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-accent-200 dark:bg-accent-500/10 border-2 border-accent-600 dark:border-accent-400/20 flex items-center justify-center glow-accent">
                <svg
                  aria-hidden="true"
                  className="w-5 h-5 text-accent-700 dark:text-accent-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                  />
                </svg>
              </div>
              <div className="min-w-0">
                <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-zinc-100 tracking-tight">
                  Private Downloader
                </h1>
                <p className="text-xs text-slate-600 dark:text-zinc-400 font-display">
                  <span className="whitespace-nowrap">Sin anuncios</span> ·{' '}
                  <span className="whitespace-nowrap">Sin rastreo</span> ·{' '}
                  <span className="whitespace-nowrap">Tu música, tus reglas</span>
                </p>
              </div>
            </div>

            {/* ThemeToggle */}
            <ThemeToggle />
          </div>
        </header>

        <div className="mb-6">
          <StatusBanner isConnected={isConnected} serverStatus={serverStatus} />
        </div>

        <SectionTabs active={section} onChange={handleSectionChange} />

        <div className="pt-6">
          {section === 'download' && (
            <div role="tabpanel" id="panel-download" aria-labelledby="tab-download">
              <div className="space-y-5 mb-8">
                <FormatSelector format={format} onChange={setFormat} />

                <UrlInput urlText={urlText} onUrlTextChange={setUrlText} />

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-3">
                    {!isDownloading ? (
                      <button
                        onClick={handleStartDownload}
                        disabled={!canStart}
                        aria-describedby={disabledReason ? 'download-reason' : undefined}
                        className={`
                    focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-surface-900
                    flex-1 sm:flex-none
                    flex items-center justify-center gap-2
                    px-6 py-3 rounded-lg
                    font-display font-bold text-sm uppercase tracking-wider
                    transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out
                    active:scale-[0.97] disabled:active:scale-100
                    ${
                      canStart
                        ? 'bg-accent-500 dark:bg-accent-500 text-slate-950 hover:bg-accent-600 dark:hover:bg-accent-400 glow-accent-strong shadow-lg shadow-accent-500/30'
                        : 'bg-surface-light-400 dark:bg-surface-700 text-slate-700 dark:text-zinc-400 cursor-not-allowed'
                    }
                  `}
                      >
                        <svg
                          aria-hidden="true"
                          className="w-4 h-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2.5}
                            d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                          />
                        </svg>
                        Descargar
                        {parsedUrls.length > 0 && (
                          <span className="tabular-nums"> ({parsedUrls.length})</span>
                        )}
                      </button>
                    ) : (
                      <button
                        onClick={handleCancel}
                        className="
                    focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-surface-900
                    flex-1 sm:flex-none
                    flex items-center justify-center gap-2
                    px-6 py-3 rounded-lg
                    bg-red-100 dark:bg-danger/10
                    border-2 border-red-500 dark:border-danger/30
                    text-red-700 dark:text-danger
                    font-display font-bold text-sm uppercase tracking-wider
                    hover:bg-red-200 dark:hover:bg-danger/20
                    transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.97]
                  "
                      >
                        <svg
                          aria-hidden="true"
                          className="w-4 h-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2.5}
                            d="M6 18L18 6M6 6l12 12"
                          />
                        </svg>
                        Cancelar
                      </button>
                    )}

                    {urlText.trim() && !isDownloading && (
                      <button
                        onClick={() => setUrlText('')}
                        className="
                    focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-surface-900
                    p-3 rounded-lg
                    bg-surface-light-200 dark:bg-surface-800
                    border-2 border-surface-light-500 dark:border-surface-700
                    text-slate-700 dark:text-zinc-400
                    hover:text-slate-900 dark:hover:text-zinc-200
                    hover:border-slate-700 dark:hover:border-surface-600
                    transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.97]
                  "
                        title="Borrar enlaces"
                        aria-label="Borrar enlaces"
                      >
                        <svg
                          aria-hidden="true"
                          className="w-4 h-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                          />
                        </svg>
                      </button>
                    )}
                  </div>
                  {disabledReason && (
                    <p id="download-reason" className="text-xs text-slate-600 dark:text-zinc-400">
                      {disabledReason}
                    </p>
                  )}
                </div>
              </div>

              <div className="mb-8">
                <DownloadQueue
                  downloads={downloads}
                  queueStatus={queueStatus}
                  queueDone={queueDone}
                  onClear={clearDownloads}
                />
              </div>
            </div>
          )}

          {section === 'convert' && (
            <div role="tabpanel" id="panel-convert" aria-labelledby="tab-convert">
              <ConvertPanel onConverted={() => setLibraryRefresh((prev) => prev + 1)} />
            </div>
          )}

          {section === 'library' && (
            <div role="tabpanel" id="panel-library" aria-labelledby="tab-library">
              <FileLibrary refreshTrigger={libraryRefresh} />
            </div>
          )}
        </div>

        <footer className="mt-12 pt-6 border-t-2 border-surface-light-300 dark:border-surface-800 text-center">
          <p className="text-xs text-slate-600 dark:text-zinc-400 font-display">
            Private Downloader v1.0 · Solo para uso personal
          </p>
        </footer>
      </div>
    </div>
  );
}
