import { useEffect, useState } from 'react';
import { useSocket } from './hooks/useSocket';
import { classifyLinks } from './utils/fileParser';
import { downloadDisabledReason } from './ui';
import { TrashIcon as Trash } from '@phosphor-icons/react/dist/csr/Trash';
import { XIcon as X } from '@phosphor-icons/react/dist/csr/X';
import StatusBanner from './components/StatusBanner';
import FormatSelector from './components/FormatSelector';
import UrlInput from './components/UrlInput';
import DownloadQueue from './components/DownloadQueue';
import ConvertPanel from './components/ConvertPanel';
import FileLibrary from './components/FileLibrary';
import ActionButton from './components/ActionButton';
import ThemeToggle from './components/ThemeToggle';
import BrandTower from './components/BrandTower';
import SectionTabs from './components/SectionTabs';
import { SECTIONS, Section, sectionFromHash } from './sections';
import { version } from '../../desktop/package.json';

export default function App() {
  const [urlText, setUrlText] = useState<string>('');
  const [format, setFormat] = useState<string>('mp3');
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [isConverting, setIsConverting] = useState<boolean>(false);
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
    prepareDownload,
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

  // Sin conexión no hay cola en curso: nadie va a mandar queue:done
  if (isDownloading && !isConnected) setIsDownloading(false);

  // Al dejar de escribir se manda la lista al servidor para que la vaya preparando
  useEffect(() => {
    if (!isConnected || isDownloading) return;
    const timer = setTimeout(() => prepareDownload(classifyLinks(urlText).valid), 500);
    return () => clearTimeout(timer);
  }, [urlText, isConnected, isDownloading, prepareDownload]);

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

  // La torre del logo late mientras haya descargas (o una conversión) en curso
  const brandActive =
    isConverting ||
    Array.from(downloads.values()).some(
      (d) => d.phase === 'downloading' || d.phase === 'converting',
    );

  const parsedUrls = classifyLinks(urlText).valid;
  const canStart = parsedUrls.length > 0 && isConnected && !isDownloading;
  const disabledReason = downloadDisabledReason({
    connected: isConnected,
    validCount: parsedUrls.length,
    downloading: isDownloading,
  });

  const handleSubmitShortcut = (): void => {
    if (canStart) handleStartDownload();
  };

  const downloadActions = (
    <div className="flex w-full flex-col items-end gap-2">
      <div className="flex w-full items-center justify-end gap-3">
        {urlText.trim() && !isDownloading && (
          <button
            type="button"
            onClick={() => setUrlText('')}
            className="icon-btn"
            title="Borrar enlaces"
            aria-label="Borrar enlaces"
          >
            <Trash size={20} weight="duotone" aria-hidden="true" />
          </button>
        )}

        {!isDownloading ? (
          <ActionButton
            onClick={handleStartDownload}
            disabled={!canStart}
            aria-describedby={disabledReason ? 'download-reason' : undefined}
            className="flex-1 justify-between sm:flex-none"
          >
            Descargar
            {parsedUrls.length > 0 && <span className="mono"> ({parsedUrls.length})</span>}
          </ActionButton>
        ) : (
          <button
            type="button"
            onClick={handleCancel}
            className="ghost ghost-danger min-h-[52px] flex-1 justify-center px-6 text-sm sm:flex-none"
          >
            <X size={16} weight="regular" aria-hidden="true" />
            Cancelar
          </button>
        )}
      </div>
      {disabledReason && (
        <p id="download-reason" className="text-[12.5px] text-muted">
          {disabledReason}
        </p>
      )}
    </div>
  );

  return (
    <div className="mx-auto flex min-h-screen max-w-[720px] flex-col gap-7 px-4 py-12 sm:px-6">
      <header className="brand-band">
        <BrandTower active={brandActive} />
        <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <div className="brand-title-row flex items-end gap-[10px]">
            <h1 className="brand-title m-0 text-xl font-semibold leading-tight tracking-[-0.01em] text-[#F7F0E2]">
              Private Downloader
            </h1>
            {/* Ecualizador decorativo, estático */}
            <span className="brand-eq" aria-hidden="true">
              {[8, 16, 22, 12, 18, 6].map((h, i) => (
                <i key={i} style={{ height: h }} />
              ))}
            </span>
          </div>
          <p className="m-0 text-[12.5px] text-[rgba(247,240,226,0.72)]">
            <span className="whitespace-nowrap">Sin anuncios</span> ·{' '}
            <span className="whitespace-nowrap">Sin rastreo</span>
          </p>
        </div>
        <ThemeToggle />
      </header>

      <SectionTabs active={section} onChange={handleSectionChange} />

      <div className="flex flex-1 flex-col justify-center gap-7 pb-[clamp(120px,22vh,260px)]">
        {section === 'download' && (
          <div role="tabpanel" id="panel-download" aria-labelledby="tab-download">
            <UrlInput
              urlText={urlText}
              onUrlTextChange={setUrlText}
              onSubmitShortcut={handleSubmitShortcut}
              actions={downloadActions}
            >
              <FormatSelector format={format} onChange={setFormat} />
            </UrlInput>

            <footer className="mt-3 flex flex-wrap items-start justify-between gap-x-3 gap-y-3">
              <p className="m-0 pt-2 text-xs text-faint">
                Private Downloader v{version} · Solo para uso personal
              </p>
              <StatusBanner isConnected={isConnected} serverStatus={serverStatus} />
            </footer>

            <div className="mt-9">
              <DownloadQueue
                downloads={downloads}
                queueStatus={queueStatus}
                queueDone={queueDone}
                onClear={clearDownloads}
                format={format}
              />
            </div>
          </div>
        )}

        {/* Siempre montado: desmontarlo perdería la conversión en curso */}
        <div
          role="tabpanel"
          id="panel-convert"
          aria-labelledby="tab-convert"
          hidden={section !== 'convert'}
        >
          <ConvertPanel
            onConverted={() => setLibraryRefresh((prev) => prev + 1)}
            onBusyChange={setIsConverting}
          />
        </div>

        {section === 'library' && (
          <div role="tabpanel" id="panel-library" aria-labelledby="tab-library">
            <FileLibrary refreshTrigger={libraryRefresh} />
          </div>
        )}
      </div>
    </div>
  );
}
