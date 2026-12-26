import { CaretLeftIcon as CaretLeft } from '@phosphor-icons/react/dist/csr/CaretLeft';
import { CaretRightIcon as CaretRight } from '@phosphor-icons/react/dist/csr/CaretRight';
import { pageWindow } from '../library';

interface PagerProps {
  page: number;
  totalPages: number;
  onPage: (page: number) => void;
}

// Paginador en pastilla: anterior / siguiente y ventana de números con elipsis
export default function Pager({ page, totalPages, onPage }: PagerProps) {
  const go = (target: number): void => {
    if (target >= 1 && target <= totalPages && target !== page) onPage(target);
  };

  return (
    <nav aria-label="Paginación" className="lib-pager">
      <button
        type="button"
        aria-label="Página anterior"
        aria-disabled={page <= 1}
        onClick={() => go(page - 1)}
        className="lib-pg"
      >
        <CaretLeft size={16} weight="regular" aria-hidden="true" />
      </button>
      <span className="lib-pg-compact font-data" aria-live="polite">
        {page} de {totalPages}
      </span>
      <span className="lib-pg-nums">
        {pageWindow(page, totalPages).map((item, i) =>
          item === 'gap' ? (
            <span key={`gap-${i}`} aria-hidden="true" className="lib-pg-gap">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              aria-label={`Página ${item}`}
              aria-current={item === page ? 'page' : undefined}
              onClick={() => go(item)}
              className="lib-pg font-data"
            >
              {item}
            </button>
          ),
        )}
      </span>
      <button
        type="button"
        aria-label="Página siguiente"
        aria-disabled={page >= totalPages}
        onClick={() => go(page + 1)}
        className="lib-pg"
      >
        <CaretRight size={16} weight="regular" aria-hidden="true" />
      </button>
    </nav>
  );
}
