import { useState, useEffect, useRef } from 'react';
import { MagnifyingGlassIcon as MagnifyingGlass } from '@phosphor-icons/react/dist/csr/MagnifyingGlass';
import { TrashIcon as Trash } from '@phosphor-icons/react/dist/csr/Trash';
import { WaveformIcon as Waveform } from '@phosphor-icons/react/dist/csr/Waveform';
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
  PAGE_SIZES,
  type FileItem,
  type LibraryFilters,
  type LibrarySort,
} from '../library';
import { cachedLibrary, invalidateLibrary, libraryVersion, storeLibrary } from '../libraryCache';
import ConfirmDialog from './ConfirmDialog';
import Listbox from './Listbox';
import LibraryRow from './LibraryRow';
import LibraryToolbar from './LibraryToolbar';
import Checkbox from './Checkbox';
import Pager from './Pager';
import { bulkDeleteMessage, selectedCountLabel } from '../ui';

type PendingDelete = { type: 'single'; file: FileItem } | { type: 'bulk' } | null;

const NO_FILTERS: LibraryFilters = { query: '', kind: 'all', format: 'all' };

interface FileLibraryProps {
  refreshTrigger: number;
}

export default function FileLibrary({ refreshTrigger }: FileLibraryProps) {
  // Con lista guardada se pinta al momento y se vuelve a pedir por detrás
  const [files, setFiles] = useState<FileItem[]>(() => cachedLibrary<FileItem>() ?? []);
  const [loading, setLoading] = useState<boolean>(() => cachedLibrary() === null);
  const requestRef = useRef<AbortController | null>(null);
  const [filters, setFilters] = useState<LibraryFilters>(NO_FILTERS);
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

  // Borra en el servidor y quita las filas. Devuelve cuántas salieron, o null si la petición falló
  const removeFiles = async (
    paths: string[],
    focusTarget: () => { index: number } | 'heading',
  ): Promise<number | null> => {
    dropCache();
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
      if (gone.size > 0) pendingFocus.current = focusTarget();
      setFiles((prev) => prev.filter((f) => !gone.has(f.path)));
      setSelected((prev) => new Set([...prev].filter((p) => !gone.has(p))));
      return gone.size;
    } catch (err) {
      console.error('Failed to delete files:', err);
      return null;
    } finally {
      // Otra visita a la pestaña pudo guardar la lista mientras se borraba
      invalidateLibrary();
    }
  };

  // El foco va a la fila vecina: hay que mirar su posición antes de quitarla
  const neighbourOf = (path: string): { index: number } | 'heading' => {
    const buttons = Array.from(
      rootRef.current?.querySelectorAll<HTMLButtonElement>('[data-row-delete]') ?? [],
    );
    const index = buttons.findIndex((b) => b.dataset.path === path);
    return buttons.length <= 1 || index === -1 ? 'heading' : { index };
  };

  const deleteFile = async (file: FileItem): Promise<void> => {
    const gone = await removeFiles([file.path], () => neighbourOf(file.path));
    if (!gone) setBulkError(`No se pudo borrar «${file.filename}»`);
  };

  // Cambiar búsqueda o filtros descarta la selección y su error
  const resetSelection = (): void => {
    setSelected(new Set());
    setBulkError(null);
    setBulkNotice(null);
  };

  const changeFilters = (changes: Partial<LibraryFilters>): void => {
    setFilters((prev) => ({ ...prev, ...changes }));
    setPage(1);
    resetSelection();
  };

  const deleteSelected = async (): Promise<void> => {
    const paths = selectedPaths;
    setBulkDeleting(true);
    const gone = await removeFiles(paths, () => 'heading');
    setBulkDeleting(false);
    if (gone === null) {
      setBulkError('No se pudo completar el borrado');
      return;
    }
    if (gone > 0) setBulkNotice(bulkDeleteMessage(gone));
    const k = paths.length - gone;
    if (k > 0)
      setBulkError(k === 1 ? 'No se pudo borrar 1 fichero' : `No se pudieron borrar ${k} ficheros`);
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
        <div role="status" className="lib-state lib-loading">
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
          <p className="lib-state-title">Todavía no hay ficheros</p>
          <p className="lib-hint">Aquí aparecerá lo que descargues o conviertas</p>
        </div>
      </div>
    );
  }

  // Si el formato elegido ya no existe para este tipo (p. ej. tras borrar), se ignora
  const formats = availableFormats(files, filters.kind);
  const activeFilters: LibraryFilters = {
    ...filters,
    format: formats.includes(filters.format) ? filters.format : 'all',
  };
  const filtered = filterLibrary(files, activeFilters);
  const sorted = sortLibrary(filtered, sort);
  // currentPage es la página ya ajustada al rango válido (p. ej. tras borrar la última)
  const { items: pageItems, page: currentPage, totalPages } = paginate(sorted, page, pageSize);

  const clearFilters = (): void => {
    setSearchOpen(false);
    changeFilters(NO_FILTERS);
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
  const query = filters.query.trim();

  return (
    <div ref={rootRef} className="lib-card">
      <h2 id="library-heading" tabIndex={-1} className="sr-only">
        Biblioteca
      </h2>

      {loadError && loadErrorBlock}

      <LibraryToolbar
        filters={activeFilters}
        formats={formats}
        sort={sort}
        searchOpen={searchOpen}
        onFilter={changeFilters}
        onSort={(value) => {
          setSort(value);
          setPage(1);
        }}
        onSearchOpen={setSearchOpen}
      />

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
                <div role="region" aria-label="Acciones de selección" className="lib-selection">
                  <span id="library-selected-count" className="lib-selection-count">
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
                <span className="lib-hint">Seleccionar todo</span>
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
        <p role="alert" className="lib-error">
          {bulkError}
        </p>
      )}

      {filtered.length === 0 && (
        <div className="lib-state">
          <span className="lib-state-tile">
            <MagnifyingGlass size={24} weight="regular" aria-hidden="true" />
          </span>
          <span className="lib-state-title">
            {query ? `Nada coincide con «${query}».` : 'No hay ficheros con estos filtros.'}
          </span>
          <button type="button" onClick={clearFilters} className="lib-ghost lib-ghost-accent">
            Quitar filtros
          </button>
        </div>
      )}

      {filtered.length > 0 && (
        <div className="lib-rows">
          {pageItems.map((file) => (
            <LibraryRow
              key={file.path}
              file={file}
              selected={selected.has(file.path)}
              now={now}
              onToggle={() => {
                setBulkNotice(null);
                setSelected(toggleSelected(selected, file.path));
              }}
              onDelete={() => setPendingDelete({ type: 'single', file })}
            />
          ))}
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
