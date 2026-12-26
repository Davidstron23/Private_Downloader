import { useState, useEffect, useRef } from 'react';
import { ArrowsDownUpIcon as ArrowsDownUp } from '@phosphor-icons/react/dist/csr/ArrowsDownUp';
import { DownloadSimpleIcon as DownloadSimple } from '@phosphor-icons/react/dist/csr/DownloadSimple';
import { FilmStripIcon as FilmStrip } from '@phosphor-icons/react/dist/csr/FilmStrip';
import { MagnifyingGlassIcon as MagnifyingGlass } from '@phosphor-icons/react/dist/csr/MagnifyingGlass';
import { TrashIcon as Trash } from '@phosphor-icons/react/dist/csr/Trash';
import { WaveformIcon as Waveform } from '@phosphor-icons/react/dist/csr/Waveform';
import { XIcon as X } from '@phosphor-icons/react/dist/csr/X';
import {
  availableFormats,
  filterLibrary,
  paginate,
  selectionState,
  setAllSelected,
  sortLibrary,
  toggleSelected,
  libraryCounterText,
  libraryRangeText,
  relativeDate,
  PAGE_SIZES,
  type KindFilter,
  type LibrarySort,
} from '../library';
import { cachedLibrary, invalidateLibrary, libraryVersion, storeLibrary } from '../libraryCache';
import ConfirmDialog from './ConfirmDialog';
import Listbox from './Listbox';
import Segmented from './Segmented';
import Checkbox from './Checkbox';
import Pager from './Pager';
import { bulkDeleteMessage, selectedCountLabel } from '../ui';

interface FileItem {
  filename: string;
  path: string;
  format: string;
  size: number;
  sizeFormatted: string;
  createdAt: string;
  kind: 'audio' | 'video';
}

type PendingDelete = { type: 'single'; file: FileItem } | { type: 'bulk' } | null;

interface FileLibraryProps {
  refreshTrigger: number;
}

export default function FileLibrary({ refreshTrigger }: FileLibraryProps) {
  // Con lista guardada se pinta al momento y se vuelve a pedir por detrás
  const [files, setFiles] = useState<FileItem[]>(() => cachedLibrary<FileItem>() ?? []);
  const [loading, setLoading] = useState<boolean>(() => cachedLibrary() === null);
  const requestRef = useRef<AbortController | null>(null);
  const [query, setQuery] = useState<string>('');
  const [kind, setKind] = useState<KindFilter>('all');
  const [format, setFormat] = useState<string>('all');
  const [sort, setSort] = useState<LibrarySort>('newest');
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZES[0]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState<boolean>(false);
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);
  const [loadError, setLoadError] = useState<boolean>(false);
  const [retryTick, setRetryTick] = useState<number>(0);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  // Al cerrar la búsqueda el foco vuelve a la lupa (pero no al montar)
  const restoreSearchFocus = useRef(false);
  // Dónde poner el foco cuando la lista cambie tras un borrado
  const pendingFocus = useRef<{ index: number } | 'heading' | null>(null);
  // Solo cuentan los seleccionados que siguen en la lista (p. ej. tras recargarla)
  const selectedPaths = files.filter((f) => selected.has(f.path)).map((f) => f.path);

  useEffect(() => {
    const request = new AbortController();
    requestRef.current = request;
    const fetchFiles = async (): Promise<void> => {
      const requestedAt = libraryVersion();
      try {
        const res = await fetch('/api/files', { signal: request.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: FileItem[] = await res.json();
        setFiles(data);
        storeLibrary(data, requestedAt);
        setLoadError(false);
      } catch (err) {
        if (request.signal.aborted) return;
        console.error('Failed to fetch files:', err);
        setLoadError(true);
      }
      setLoading(false);
    };

    fetchFiles();
    return () => request.abort();
  }, [refreshTrigger, retryTick]);

  // Tras borrar, el foco pasa a la fila vecina (o al título si no queda ninguna en la página).
  // Se espera un frame: el <dialog> nativo devuelve el foco al cerrarse y lo pisaría.
  useEffect(() => {
    const request = pendingFocus.current;
    if (!request) return;
    pendingFocus.current = null;
    const frame = requestAnimationFrame(() => {
      const buttons = rootRef.current?.querySelectorAll<HTMLButtonElement>('[data-row-delete]');
      if (request === 'heading' || !buttons || buttons.length === 0) {
        document.getElementById('library-heading')?.focus();
        return;
      }
      buttons[Math.min(request.index, buttons.length - 1)].focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [files]);

  // Al abrir la búsqueda el foco va al campo; al cerrarla, de vuelta a la lupa
  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
    else if (restoreSearchFocus.current) {
      restoreSearchFocus.current = false;
      searchButtonRef.current?.focus();
    }
  }, [searchOpen]);

  // El aviso de borrado desaparece solo pasados unos segundos
  useEffect(() => {
    if (!bulkNotice) return;
    const timer = setTimeout(() => setBulkNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [bulkNotice]);

  const retryLoad = (): void => {
    setLoading(true);
    setLoadError(false);
    setRetryTick((tick) => tick + 1);
  };

  // Una lectura en marcha traería la lista anterior al borrado
  const dropCache = (): void => {
    requestRef.current?.abort();
    invalidateLibrary();
  };

  const deleteFile = async (file: FileItem): Promise<void> => {
    dropCache();
    setBulkError(null);
    setBulkNotice(null);
    try {
      const res = await fetch(`/api/files?path=${encodeURIComponent(file.path)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      // Posición de la fila en pantalla, para devolver el foco a su vecina
      const buttons = Array.from(
        rootRef.current?.querySelectorAll<HTMLButtonElement>('[data-row-delete]') ?? [],
      );
      const index = buttons.findIndex((b) => b.dataset.path === file.path);
      pendingFocus.current = buttons.length <= 1 || index === -1 ? 'heading' : { index };
      setFiles((prev) => prev.filter((f) => f.path !== file.path));
      setSelected((prev) => {
        if (!prev.has(file.path)) return prev;
        const next = new Set(prev);
        next.delete(file.path);
        return next;
      });
    } catch (err) {
      console.error('Failed to delete file:', err);
      setBulkError(`No se pudo borrar «${file.filename}»`);
    } finally {
      // Otra visita a la pestaña pudo guardar la lista mientras se borraba
      invalidateLibrary();
    }
  };

  // Cambiar búsqueda o filtros descarta la selección y su error
  const resetSelection = (): void => {
    setSelected(new Set());
    setBulkError(null);
    setBulkNotice(null);
  };

  const deleteSelected = async (): Promise<void> => {
    const paths = selectedPaths;
    dropCache();
    setBulkDeleting(true);
    setBulkError(null);
    setBulkNotice(null);
    try {
      const res = await fetch('/api/files/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paths }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const result: { deleted: string[]; failed: { path: string; error: string }[] } =
        await res.json();

      // Un fichero que ya no existe en disco cuenta como borrado: sale de la lista y de la selección
      const gone = new Set([
        ...result.deleted,
        ...result.failed.filter((f) => f.error === 'File not found').map((f) => f.path),
      ]);
      if (gone.size > 0) pendingFocus.current = 'heading';
      setFiles((prev) => prev.filter((f) => !gone.has(f.path)));
      setSelected((prev) => new Set([...prev].filter((p) => !gone.has(p))));
      if (gone.size > 0) setBulkNotice(bulkDeleteMessage(gone.size));
      const k = result.failed.filter((f) => !gone.has(f.path)).length;
      if (k > 0)
        setBulkError(
          k === 1 ? 'No se pudo borrar 1 fichero' : `No se pudieron borrar ${k} ficheros`,
        );
    } catch (err) {
      console.error('Failed to delete files:', err);
      setBulkError('No se pudo completar el borrado');
    } finally {
      invalidateLibrary();
      setBulkDeleting(false);
    }
  };

  const confirmDelete = (): void => {
    const pending = pendingDelete;
    setPendingDelete(null);
    if (pending?.type === 'single') void deleteFile(pending.file);
    else if (pending?.type === 'bulk') void deleteSelected();
  };

  const loadErrorBlock = (
    <div role="alert" className="flex flex-col items-center gap-2 py-6 text-center">
      <p className="lib-error">No se pudo cargar la biblioteca</p>
      <button type="button" onClick={retryLoad} className="lib-ghost lib-ghost-accent">
        Reintentar
      </button>
    </div>
  );

  if (loading) {
    return (
      <div className="lib-card">
        <div role="status" className="lib-state" style={{ color: 'var(--muted)' }}>
          Cargando ficheros…
        </div>
      </div>
    );
  }

  if (files.length === 0 && loadError) return <div className="lib-card">{loadErrorBlock}</div>;

  if (files.length === 0) {
    return (
      <div className="lib-card">
        <div id="library-heading" tabIndex={-1} className="lib-state">
          <span className="lib-state-tile">
            <Waveform size={24} weight="regular" aria-hidden="true" />
          </span>
          <p style={{ margin: 0, fontSize: 14.5, color: 'var(--ink)' }}>Todavía no hay ficheros</p>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
            Aquí aparecerá lo que descargues o conviertas
          </p>
        </div>
      </div>
    );
  }

  // Si el formato elegido ya no existe para este tipo (p. ej. tras borrar), se ignora
  const formats = availableFormats(files, kind);
  const activeFormat = formats.includes(format) ? format : 'all';
  const filtered = filterLibrary(files, { query, kind, format: activeFormat });
  const sorted = sortLibrary(filtered, sort);
  // currentPage es la página ya ajustada al rango válido (p. ej. tras borrar la última)
  const { items: pageItems, page: currentPage, totalPages } = paginate(sorted, page, pageSize);

  const clearFilters = (): void => {
    setQuery('');
    setKind('all');
    setFormat('all');
    setPage(1);
    setSearchOpen(false);
    resetSelection();
  };

  const closeSearch = (): void => {
    restoreSearchFocus.current = true;
    setSearchOpen(false);
    setQuery('');
    setPage(1);
    resetSelection();
  };

  const goToPage = (target: number): void => {
    setPage(target);
    rootRef.current?.scrollIntoView({
      block: 'start',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  };

  // La casilla de la cabecera actúa sobre la página visible
  const pagePaths = pageItems.map((f) => f.path);
  const pageSelection = selectionState(selected, pagePaths);
  const now = new Date();
  const hasQuery = query.trim() !== '';
  const kindOptions: { value: KindFilter; label: string }[] = [
    { value: 'all', label: 'Todo' },
    { value: 'audio', label: 'Audio' },
    { value: 'video', label: 'Vídeo' },
  ];
  const sortOptions: { value: LibrarySort; label: string }[] = [
    { value: 'newest', label: 'Más recientes' },
    { value: 'oldest', label: 'Más antiguos' },
    { value: 'name-asc', label: 'Nombre A-Z' },
    { value: 'name-desc', label: 'Nombre Z-A' },
    { value: 'largest', label: 'Más grandes' },
    { value: 'smallest', label: 'Más pequeños' },
  ];

  return (
    <div ref={rootRef} className="lib-card">
      <h2 id="library-heading" tabIndex={-1} className="sr-only">
        Biblioteca
      </h2>

      {loadError && loadErrorBlock}

      <div className="lib-toolbar" data-search={searchOpen}>
        <div className="lib-ctl lib-ctl-seg" data-hidden={searchOpen}>
          <Segmented
            ariaLabel="Tipo"
            value={kind}
            options={kindOptions}
            onChange={(value) => {
              setKind(value);
              setPage(1);
              resetSelection();
            }}
          />
        </div>
        <div className="lib-ctl lib-ctl-fmt" data-hidden={searchOpen}>
          <Listbox
            id="library-format"
            ariaLabel="Formato"
            compact
            className="lib-dd"
            value={activeFormat}
            groups={[
              {
                options: [
                  { value: 'all', label: 'Todos' },
                  ...formats.map((f) => ({ value: f, label: f.toUpperCase() })),
                ],
              },
            ]}
            onChange={(value) => {
              setFormat(value);
              setPage(1);
              resetSelection();
            }}
          />
        </div>
        <div className="lib-ctl lib-ctl-sort" data-hidden={searchOpen}>
          <span className="lib-sort-ico" aria-hidden="true">
            <ArrowsDownUp size={16} weight="regular" />
          </span>
          <Listbox
            id="library-sort"
            ariaLabel="Orden"
            compact
            className="lib-dd"
            value={sort}
            groups={[{ options: sortOptions }]}
            onChange={(value) => {
              setSort(value as LibrarySort);
              setPage(1);
            }}
          />
        </div>

        <button
          ref={searchButtonRef}
          type="button"
          className="lib-ico"
          aria-label={
            hasQuery ? `Buscar por nombre (filtro activo: ${query.trim()})` : 'Buscar por nombre'
          }
          aria-expanded={searchOpen}
          aria-controls="library-search-field"
          data-hidden={searchOpen}
          onClick={() => setSearchOpen(true)}
          style={{ color: 'var(--ink)', visibility: searchOpen ? 'hidden' : 'visible' }}
        >
          <MagnifyingGlass size={22} weight="regular" aria-hidden="true" />
          {hasQuery && <span className="lib-dot" aria-hidden="true" />}
        </button>

        <div
          id="library-search-field"
          className="lib-search"
          data-open={searchOpen}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              closeSearch();
            }
          }}
        >
          <span style={{ display: 'flex', color: 'var(--accent)' }}>
            <MagnifyingGlass size={19} weight="regular" aria-hidden="true" />
          </span>
          <input
            ref={searchInputRef}
            id="library-search"
            type="search"
            aria-label="Buscar por nombre"
            placeholder="Buscar por nombre…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
              resetSelection();
            }}
          />
          <button
            type="button"
            className="lib-ico lib-search-x"
            aria-label="Cerrar la búsqueda"
            onClick={closeSearch}
          >
            <X size={16} weight="regular" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="lib-head">
        <div className="lib-head-left">
          {filtered.length > 0 && (
            <>
              <Checkbox
                checked={
                  pageSelection === 'all' ? true : pageSelection === 'some' ? 'mixed' : false
                }
                ariaLabel="Seleccionar todos los de esta página"
                ariaDescribedBy={selectedPaths.length > 0 ? 'library-selected-count' : undefined}
                onChange={() => {
                  setBulkNotice(null);
                  setSelected(setAllSelected(selected, pagePaths, pageSelection !== 'all'));
                }}
              />
              {selectedPaths.length > 0 ? (
                <div
                  role="region"
                  aria-label="Acciones de selección"
                  style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}
                >
                  <span
                    id="library-selected-count"
                    style={{
                      paddingRight: 6,
                      fontSize: 13.5,
                      fontWeight: 500,
                      color: 'var(--ink)',
                    }}
                  >
                    {selectedCountLabel(selectedPaths.length)}
                  </span>
                  <button
                    type="button"
                    onClick={resetSelection}
                    disabled={bulkDeleting}
                    className="lib-ghost"
                  >
                    Quitar selección
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDelete({ type: 'bulk' })}
                    disabled={bulkDeleting}
                    aria-busy={bulkDeleting}
                    aria-label="Borrar seleccionados"
                    className="lib-ghost lib-ghost-danger"
                  >
                    <Trash size={18} weight="duotone" aria-hidden="true" />
                    {bulkDeleting ? 'Borrando…' : 'Borrar'}
                  </button>
                </div>
              ) : (
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>Seleccionar todo</span>
              )}
            </>
          )}
        </div>
        <span aria-live="polite" className="lib-counter">
          {libraryCounterText(filtered.length, files.length)}
        </span>
      </div>

      {/* Región viva siempre montada para que el aviso se anuncie */}
      <div role="status" className="lib-notice" style={{ display: bulkNotice ? 'block' : 'none' }}>
        {bulkNotice}
      </div>

      {bulkError && (
        <p role="alert" className="lib-error" style={{ margin: 0 }}>
          {bulkError}
        </p>
      )}

      {filtered.length === 0 && (
        <div className="lib-state">
          <span className="lib-state-tile">
            <MagnifyingGlass size={24} weight="regular" aria-hidden="true" />
          </span>
          <span style={{ fontSize: 14.5, color: 'var(--ink)' }}>
            {hasQuery
              ? `Nada coincide con «${query.trim()}».`
              : 'No hay ficheros con estos filtros.'}
          </span>
          <button type="button" onClick={clearFilters} className="lib-ghost lib-ghost-accent">
            Quitar filtros
          </button>
        </div>
      )}

      {filtered.length > 0 && (
        <div className="lib-rows">
          {pageItems.map((file) => {
            const on = selected.has(file.path);
            const when = relativeDate(file.createdAt, now);
            return (
              <div key={file.path} className="lib-row" data-on={on}>
                <Checkbox
                  checked={on}
                  ariaLabel={`Seleccionar ${file.filename}`}
                  onChange={() => {
                    setBulkNotice(null);
                    setSelected(toggleSelected(selected, file.path));
                  }}
                />

                <span className="lib-tile" aria-hidden="true">
                  {file.kind === 'video' ? (
                    <FilmStrip size={22} weight="duotone" />
                  ) : (
                    <Waveform size={22} weight="regular" />
                  )}
                </span>

                <div className="lib-info">
                  <span className="lib-name" title={file.filename}>
                    {file.filename}
                  </span>
                  <span className="lib-meta">
                    <span className="lib-ext font-data">{file.format.toUpperCase()}</span>
                    <span className="lib-meta-text">
                      {when ? `${file.sizeFormatted} · ${when}` : file.sizeFormatted}
                    </span>
                  </span>
                </div>

                <a
                  href={`/api/download?path=${encodeURIComponent(file.path)}`}
                  download
                  className="lib-ico"
                  style={{ color: 'var(--accent)' }}
                  aria-label={`Guardar ${file.filename}`}
                  title={`Guardar ${file.filename}`}
                >
                  <DownloadSimple size={23} weight="regular" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  data-row-delete
                  data-path={file.path}
                  onClick={() => setPendingDelete({ type: 'single', file })}
                  className="lib-ico"
                  style={{ color: 'var(--danger)' }}
                  aria-label={`Borrar ${file.filename}`}
                  title={`Borrar ${file.filename}`}
                >
                  <Trash size={23} weight="duotone" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {filtered.length > 0 && (
        <div className="lib-foot">
          <span className="lib-range font-data">
            {libraryRangeText(currentPage, pageSize, filtered.length)}
          </span>
          {totalPages > 1 && <Pager page={currentPage} totalPages={totalPages} onPage={goToPage} />}
          {filtered.length > PAGE_SIZES[0] && (
            <div className="lib-per">
              <span aria-hidden="true">Por página</span>
              <Listbox
                id="library-page-size"
                ariaLabel="Por página"
                compact
                className="lib-dd lib-dd-up"
                value={String(pageSize)}
                groups={[
                  {
                    options: PAGE_SIZES.map((size) => ({
                      value: String(size),
                      label: String(size),
                    })),
                  },
                ]}
                onChange={(value) => {
                  setPageSize(Number(value));
                  setPage(1);
                }}
              />
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={
          pendingDelete?.type === 'bulk'
            ? selectedPaths.length === 1
              ? '¿Borrar 1 fichero?'
              : `¿Borrar ${selectedPaths.length} ficheros?`
            : '¿Borrar este fichero?'
        }
        message={
          pendingDelete?.type === 'single'
            ? `Se borrará «${pendingDelete.file.filename}». No se puede deshacer.`
            : 'No se puede deshacer.'
        }
        confirmLabel="Borrar"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
