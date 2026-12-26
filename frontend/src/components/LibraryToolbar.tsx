import { useEffect, useRef } from 'react';
import { ArrowsDownUpIcon as ArrowsDownUp } from '@phosphor-icons/react/dist/csr/ArrowsDownUp';
import { MagnifyingGlassIcon as MagnifyingGlass } from '@phosphor-icons/react/dist/csr/MagnifyingGlass';
import { XIcon as X } from '@phosphor-icons/react/dist/csr/X';
import type { KindFilter, LibraryFilters, LibrarySort } from '../library';
import Listbox from './Listbox';
import Segmented from './Segmented';

const KIND_OPTIONS: { value: KindFilter; label: string }[] = [
  { value: 'all', label: 'Todo' },
  { value: 'audio', label: 'Audio' },
  { value: 'video', label: 'Vídeo' },
];

const SORT_OPTIONS: { value: LibrarySort; label: string }[] = [
  { value: 'newest', label: 'Más recientes' },
  { value: 'oldest', label: 'Más antiguos' },
  { value: 'name-asc', label: 'Nombre A-Z' },
  { value: 'name-desc', label: 'Nombre Z-A' },
  { value: 'largest', label: 'Más grandes' },
  { value: 'smallest', label: 'Más pequeños' },
];

interface LibraryToolbarProps {
  filters: LibraryFilters;
  formats: string[];
  sort: LibrarySort;
  searchOpen: boolean;
  onFilter: (changes: Partial<LibraryFilters>) => void;
  onSort: (sort: LibrarySort) => void;
  onSearchOpen: (open: boolean) => void;
}

export default function LibraryToolbar({
  filters,
  formats,
  sort,
  searchOpen,
  onFilter,
  onSort,
  onSearchOpen,
}: LibraryToolbarProps) {
  const { query, kind, format } = filters;
  const hasQuery = query.trim() !== '';
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const restoreSearchFocus = useRef(false);
  const wasOpen = useRef(searchOpen);

  // Al abrir la búsqueda el foco va al campo; al cerrarla con Esc o la X, de vuelta a la lupa.
  // Solo cuando cambia: si la barra se vuelve a montar (tras «Reintentar») no debe robar el foco
  useEffect(() => {
    if (wasOpen.current === searchOpen) return;
    wasOpen.current = searchOpen;
    if (searchOpen) searchInputRef.current?.focus();
    else if (restoreSearchFocus.current) {
      restoreSearchFocus.current = false;
      searchButtonRef.current?.focus();
    }
  }, [searchOpen]);

  const closeSearch = (): void => {
    restoreSearchFocus.current = true;
    onSearchOpen(false);
    onFilter({ query: '' });
  };

  return (
    <div className="lib-toolbar" data-search={searchOpen}>
      <div className="lib-ctl lib-ctl-seg" data-hidden={searchOpen}>
        <Segmented
          ariaLabel="Tipo"
          value={kind}
          options={KIND_OPTIONS}
          onChange={(value) => onFilter({ kind: value })}
        />
      </div>
      <div className="lib-ctl lib-ctl-fmt" data-hidden={searchOpen}>
        <Listbox
          id="library-format"
          ariaLabel="Formato"
          compact
          className="lib-dd"
          value={format}
          groups={[
            {
              options: [
                { value: 'all', label: 'Todos' },
                ...formats.map((f) => ({ value: f, label: f.toUpperCase() })),
              ],
            },
          ]}
          onChange={(value) => onFilter({ format: value })}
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
          groups={[{ options: SORT_OPTIONS }]}
          onChange={(value) => onSort(value as LibrarySort)}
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
        onClick={() => onSearchOpen(true)}
        style={{ visibility: searchOpen ? 'hidden' : 'visible' }}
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
        <span className="lib-search-ico">
          <MagnifyingGlass size={19} weight="regular" aria-hidden="true" />
        </span>
        <input
          ref={searchInputRef}
          id="library-search"
          type="search"
          aria-label="Buscar por nombre"
          placeholder="Buscar por nombre…"
          value={query}
          onChange={(e) => onFilter({ query: e.target.value })}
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
  );
}
