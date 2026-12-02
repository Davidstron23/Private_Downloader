import { useState, useEffect, useRef } from 'react';
import {
  availableFormats,
  filterLibrary,
  paginate,
  selectionState,
  setAllSelected,
  sortLibrary,
  toggleSelected,
  libraryCounterText,
  PAGE_SIZES,
  type KindFilter,
  type LibrarySort,
} from '../library';
import ConfirmDialog from './ConfirmDialog';
import Select from './Select';
import { bulkDeleteMessage, selectAllLabel, selectAllShortLabel, selectedCountLabel } from '../ui';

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
  const [files, setFiles] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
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
  const rootRef = useRef<HTMLDivElement>(null);
  // Dónde poner el foco cuando la lista cambie tras un borrado
  const pendingFocus = useRef<{ index: number } | 'heading' | null>(null);
  const retryButtonClass =
    'px-3 py-2 rounded-lg text-sm font-semibold bg-white dark:bg-surface-800 border-2 border-surface-light-500 dark:border dark:border-surface-700 text-slate-900 dark:text-zinc-200 shadow-sm hover:bg-surface-light-200 dark:hover:bg-surface-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-surface-900 transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.97] disabled:active:scale-100';
  // Solo cuentan los seleccionados que siguen en la lista (p. ej. tras recargarla)
  const selectedPaths = files.filter((f) => selected.has(f.path)).map((f) => f.path);

  useEffect(() => {
    const fetchFiles = async (): Promise<void> => {
      try {
        const res = await fetch('/api/files');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: FileItem[] = await res.json();
        setFiles(data);
        setLoadError(false);
      } catch (err) {
        console.error('Failed to fetch files:', err);
        setLoadError(true);
      } finally {
        setLoading(false);
      }
    };

    fetchFiles();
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

  const deleteFile = async (file: FileItem): Promise<void> => {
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
      setBulkDeleting(false);
    }
  };

  const confirmDelete = (): void => {
    const pending = pendingDelete;
    setPendingDelete(null);
    if (pending?.type === 'single') void deleteFile(pending.file);
    else if (pending?.type === 'bulk') void deleteSelected();
  };

  if (loading) {
    return (
      <div className="text-center py-8 text-slate-600 dark:text-zinc-400 text-sm font-medium">
        Cargando ficheros…
      </div>
    );
  }

  const loadErrorBlock = (
    <div role="alert" className="flex flex-col items-center gap-2 py-6 text-center">
      <p className="text-sm font-semibold text-red-800 dark:text-red-400">
        No se pudo cargar la biblioteca
      </p>
      <button type="button" onClick={retryLoad} className={retryButtonClass}>
        Reintentar
      </button>
    </div>
  );

  if (files.length === 0 && loadError) return loadErrorBlock;

  if (files.length === 0) {
    return (
      <div id="library-heading" tabIndex={-1} className="text-center py-8 outline-none">
        <svg
          className="w-12 h-12 mx-auto text-slate-500 dark:text-zinc-400 mb-3"
          aria-hidden="true"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1}
            d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"
          />
        </svg>
        <p className="text-slate-700 dark:text-zinc-300 text-sm font-medium">
          Todavía no hay ficheros
        </p>
        <p className="text-slate-600 dark:text-zinc-400 text-xs mt-1">
          Aquí aparecerá lo que descargues o conviertas
        </p>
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
    resetSelection();
  };

  const goToPage = (target: number): void => {
    setPage(target);
    rootRef.current?.scrollIntoView({
      block: 'start',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  };

  const fieldClass = `
    w-full
    bg-white dark:bg-surface-800
    border-2 border-surface-light-500 dark:border dark:border-surface-700
    text-slate-900 dark:text-zinc-200 text-sm font-medium
    rounded-lg px-4 py-2.5
    placeholder:text-slate-600 dark:placeholder:text-zinc-400
    focus:outline-none
    focus:border-accent-600 dark:focus:border-accent-500/50
    focus:ring-2 focus:ring-accent-400 dark:focus:ring-accent-500/60
    transition-[border-color,box-shadow] duration-150 shadow-sm
  `;
  const pageButtonClass =
    'px-3 py-2.5 sm:py-1.5 rounded-lg text-sm font-semibold bg-white dark:bg-surface-800 border-2 border-surface-light-500 dark:border dark:border-surface-700 text-slate-900 dark:text-zinc-200 shadow-sm hover:bg-surface-light-200 dark:hover:bg-surface-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white dark:disabled:hover:bg-surface-800 transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.97] disabled:active:scale-100';
  const dangerButtonClass =
    'px-3 py-1.5 rounded-lg text-sm font-semibold bg-white dark:bg-surface-800 border-2 border-red-700 dark:border-danger text-red-800 dark:text-danger shadow-sm hover:bg-red-100 dark:hover:bg-danger/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 dark:focus-visible:ring-danger disabled:opacity-50 disabled:cursor-not-allowed transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.97] disabled:active:scale-100';
  const checkboxClass =
    'w-4 h-4 flex-shrink-0 cursor-pointer accent-accent-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-1';
  // Iconos de fila siempre visibles: slate-600 (7.6:1 sobre blanco) / zinc-400 (7:1 sobre surface-900)
  const iconButtonClass =
    'inline-flex items-center justify-center min-w-11 min-h-11 sm:min-w-0 sm:min-h-0 p-2 rounded-md text-slate-600 dark:text-zinc-400 focus:outline-none focus-visible:ring-2 transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.97] disabled:active:scale-100';
  const filteredPaths = filtered.map((f) => f.path);
  const selection = selectionState(selected, filteredPaths);
  const labelClass =
    'text-xs font-display text-slate-700 dark:text-zinc-400 uppercase tracking-wider font-semibold';

  return (
    <div ref={rootRef} className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2
          id="library-heading"
          tabIndex={-1}
          className="text-xs font-display text-slate-700 dark:text-zinc-400 uppercase tracking-wider font-semibold outline-none"
        >
          Biblioteca
        </h2>
        <span aria-live="polite" className="text-xs text-slate-700 dark:text-zinc-400 font-bold">
          {libraryCounterText(filtered.length, files.length)}
        </span>
      </div>

      {loadError && loadErrorBlock}

      <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:flex sm:flex-row">
        <div className="flex flex-col gap-1.5 col-span-2 sm:flex-1">
          <label htmlFor="library-search" className={labelClass}>
            Buscar
          </label>
          <input
            id="library-search"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
              resetSelection();
            }}
            placeholder="Buscar por nombre…"
            className={fieldClass}
          />
        </div>
        <div className="flex flex-col gap-1.5 sm:w-32">
          <label htmlFor="library-kind" className={labelClass}>
            Tipo
          </label>
          <Select
            id="library-kind"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as KindFilter);
              setPage(1);
              resetSelection();
            }}
          >
            <option value="all">Todos</option>
            <option value="audio">Audio</option>
            <option value="video">Vídeo</option>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5 sm:w-32">
          <label htmlFor="library-format" className={labelClass}>
            Formato
          </label>
          <Select
            id="library-format"
            value={activeFormat}
            onChange={(e) => {
              setFormat(e.target.value);
              setPage(1);
              resetSelection();
            }}
          >
            <option value="all">Todos</option>
            {formats.map((f) => (
              <option key={f} value={f}>
                {f.toUpperCase()}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5 col-span-2 sm:col-span-1 sm:w-44">
          <label htmlFor="library-sort" className={labelClass}>
            Ordenar por
          </label>
          <Select
            id="library-sort"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as LibrarySort);
              setPage(1);
            }}
          >
            <option value="newest">Más recientes</option>
            <option value="oldest">Más antiguos</option>
            <option value="name-asc">Nombre A-Z</option>
            <option value="name-desc">Nombre Z-A</option>
            <option value="largest">Más grandes</option>
            <option value="smallest">Más pequeños</option>
          </Select>
        </div>
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-6">
          <p className="text-slate-600 dark:text-zinc-400 text-sm font-medium">
            Ningún fichero coincide con la búsqueda
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-2 px-3 py-1.5 rounded-lg text-sm font-semibold text-accent-800 dark:text-accent-500 underline underline-offset-2 hover:bg-accent-200 dark:hover:bg-accent-500/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.97] disabled:active:scale-100"
          >
            Quitar filtros
          </button>
        </div>
      )}

      {filtered.length > 0 && (
        // Una sola fila: seleccionar todo a la izquierda y, a la derecha, las acciones o el aviso.
        // La altura mínima evita que la lista salte al aparecer la selección.
        <div className="flex flex-nowrap items-center justify-between gap-2 min-h-11">
          <label className="flex min-w-0 items-center gap-2 py-3 -my-1.5 sm:py-0 sm:my-0 text-sm font-medium text-slate-800 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={selection === 'all'}
              ref={(el) => {
                if (el) el.indeterminate = selection === 'some';
              }}
              onChange={(e) => {
                setBulkNotice(null);
                setSelected(setAllSelected(selected, filteredPaths, e.target.checked));
              }}
              // Nombre accesible estable aunque el texto visible cambie con la selección
              aria-label={selectAllLabel(filtered.length, totalPages)}
              aria-describedby={selectedPaths.length > 0 ? 'library-selected-count' : undefined}
              className={checkboxClass}
            />
            {selectedPaths.length > 0 ? (
              <span id="library-selected-count" className="min-w-0 truncate font-semibold">
                {selectedCountLabel(selectedPaths.length)}
              </span>
            ) : (
              <span className="min-w-0 truncate">
                <span className="sm:hidden">{selectAllShortLabel(filtered.length)}</span>
                <span className="hidden sm:inline">
                  {selectAllLabel(filtered.length, totalPages)}
                </span>
              </span>
            )}
          </label>
          <div className="flex shrink-0 items-center justify-end">
            {selectedPaths.length > 0 && (
              <div
                role="region"
                aria-label="Acciones de selección"
                className="flex items-center gap-2 sm:gap-3"
              >
                <button
                  type="button"
                  onClick={() => setPendingDelete({ type: 'bulk' })}
                  disabled={bulkDeleting}
                  aria-busy={bulkDeleting}
                  aria-label="Borrar seleccionados"
                  className={`${dangerButtonClass} min-h-11 sm:min-h-0`}
                >
                  {bulkDeleting ? (
                    'Borrando…'
                  ) : (
                    <>
                      <span className="sm:hidden">Borrar</span>
                      <span className="hidden sm:inline">Borrar seleccionados</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={resetSelection}
                  disabled={bulkDeleting}
                  aria-label="Quitar selección"
                  className={`${pageButtonClass} min-h-11 sm:min-h-0`}
                >
                  <span className="sm:hidden">Quitar</span>
                  <span className="hidden sm:inline">Quitar selección</span>
                </button>
              </div>
            )}
            <div
              role="status"
              className="max-w-[40vw] truncate text-sm font-semibold text-accent-800 dark:text-accent-400 sm:max-w-none"
            >
              {bulkNotice}
            </div>
          </div>
        </div>
      )}

      {bulkError && (
        <p role="alert" className="text-sm font-semibold text-red-800 dark:text-red-400">
          {bulkError}
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        {pageItems.map((file) => (
          <div
            key={file.path}
            className={`
              flex items-center gap-3
              border-2 dark:border
              shadow-sm
              rounded-lg px-4 py-3
              transition-colors duration-150
              ${
                selected.has(file.path)
                  ? 'bg-accent-50 dark:bg-accent-500/5 border-accent-600 dark:border-accent-500/40'
                  : 'bg-white dark:bg-surface-900 hover:bg-surface-light-200 dark:hover:bg-surface-800 border-surface-light-500 dark:border-surface-700 hover:border-accent-600 dark:hover:border-surface-600'
              }
            `}
          >
            <label className="flex items-center justify-center p-3.5 -m-3.5 sm:p-1 sm:-m-1 cursor-pointer">
              <input
                type="checkbox"
                aria-label={`Seleccionar ${file.filename}`}
                checked={selected.has(file.path)}
                onChange={() => {
                  setBulkNotice(null);
                  setSelected(toggleSelected(selected, file.path));
                }}
                className={checkboxClass}
              />
            </label>

            <div className="flex-shrink-0 w-8 h-8 rounded-md bg-accent-200 dark:bg-accent-500/10 border-2 border-accent-600 dark:border dark:border-accent-500/20 flex items-center justify-center">
              <svg
                className="w-4 h-4 text-accent-800 dark:text-accent-500/60"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden="true"
              >
                {file.kind === 'video' ? (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                  />
                ) : (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"
                  />
                )}
              </svg>
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-sm text-slate-900 dark:text-zinc-300 truncate font-medium">
                {file.filename}
              </p>
              <p className="text-xs text-slate-600 dark:text-zinc-400">
                {file.format} · {file.sizeFormatted}
              </p>
            </div>

            <div className="flex items-center gap-1">
              <a
                href={`/api/download?path=${encodeURIComponent(file.path)}`}
                download
                className={`${iconButtonClass} hover:bg-accent-200 dark:hover:bg-accent-500/10 hover:text-accent-800 dark:hover:text-accent-400 focus-visible:ring-accent-500`}
                aria-label={`Guardar ${file.filename}`}
                title={`Guardar ${file.filename}`}
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                  />
                </svg>
              </a>
              <button
                type="button"
                data-row-delete
                data-path={file.path}
                onClick={() => setPendingDelete({ type: 'single', file })}
                className={`${iconButtonClass} hover:bg-red-200 dark:hover:bg-danger/10 hover:text-red-800 dark:hover:text-red-400 focus-visible:ring-red-600 dark:focus-visible:ring-danger`}
                aria-label={`Borrar ${file.filename}`}
                title={`Borrar ${file.filename}`}
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                  />
                </svg>
              </button>
            </div>
          </div>
        ))}
      </div>

      {filtered.length > PAGE_SIZES[0] && (
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          {totalPages > 1 ? (
            <nav aria-label="Paginación" className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Página anterior"
                disabled={currentPage === 1}
                onClick={() => goToPage(currentPage - 1)}
                className={pageButtonClass}
              >
                Anterior
              </button>
              <span
                aria-live="polite"
                className="text-sm text-slate-700 dark:text-zinc-400 font-medium"
              >
                Página {currentPage} de {totalPages}
              </span>
              <button
                type="button"
                aria-label="Página siguiente"
                disabled={currentPage === totalPages}
                onClick={() => goToPage(currentPage + 1)}
                className={pageButtonClass}
              >
                Siguiente
              </button>
            </nav>
          ) : (
            <div />
          )}
          <div className="flex flex-col gap-1.5 sm:w-32">
            <label htmlFor="library-page-size" className={labelClass}>
              Por página
            </label>
            <Select
              id="library-page-size"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </Select>
          </div>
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
