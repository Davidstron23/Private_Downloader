import { DownloadSimpleIcon as DownloadSimple } from '@phosphor-icons/react/dist/csr/DownloadSimple';
import { FilmStripIcon as FilmStrip } from '@phosphor-icons/react/dist/csr/FilmStrip';
import { TrashIcon as Trash } from '@phosphor-icons/react/dist/csr/Trash';
import { WaveformIcon as Waveform } from '@phosphor-icons/react/dist/csr/Waveform';
import { relativeDate, type FileItem } from '../library';
import Checkbox from './Checkbox';

interface LibraryRowProps {
  file: FileItem;
  selected: boolean;
  now: Date;
  onToggle: () => void;
  onDelete: () => void;
}

export default function LibraryRow({ file, selected, now, onToggle, onDelete }: LibraryRowProps) {
  const when = relativeDate(file.createdAt, now);

  return (
    <div className="lib-row" data-on={selected}>
      <Checkbox checked={selected} ariaLabel={`Seleccionar ${file.filename}`} onChange={onToggle} />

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
        className="lib-ico lib-ico-accent"
        aria-label={`Guardar ${file.filename}`}
        title={`Guardar ${file.filename}`}
      >
        <DownloadSimple size={23} weight="regular" aria-hidden="true" />
      </a>
      {/* FileLibrary busca estos dos data-* para recolocar el foco tras borrar */}
      <button
        type="button"
        data-row-delete
        data-path={file.path}
        onClick={onDelete}
        className="lib-ico lib-ico-danger"
        aria-label={`Borrar ${file.filename}`}
        title={`Borrar ${file.filename}`}
      >
        <Trash size={23} weight="duotone" aria-hidden="true" />
      </button>
    </div>
  );
}
