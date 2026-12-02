import { CheckStroke } from './icons';
import './library.css';

interface CheckboxProps {
  checked: boolean | 'mixed';
  onChange: () => void;
  ariaLabel: string;
  ariaDescribedBy?: string;
}

// Casilla propia: botón de 44 px con role checkbox y estado true / false / mixed
export default function Checkbox({ checked, onChange, ariaLabel, ariaDescribedBy }: CheckboxProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      onClick={onChange}
      className="lib-chk"
    >
      <span className="lib-chk-box">
        <span className="lib-chk-mark">
          <CheckStroke size={13} />
        </span>
        <span className="lib-chk-dash" />
      </span>
    </button>
  );
}
