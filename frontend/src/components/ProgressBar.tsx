interface ProgressBarProps {
  label: string;
  percent: number | null;
}

import { formatPercent } from '../ui';

export default function ProgressBar({ label, percent }: ProgressBarProps) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between text-sm text-muted">
        <span>{label}</span>
        {percent !== null && <span className="mono text-muted">{formatPercent(percent)}</span>}
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? undefined}
        className={`bar ${percent === null ? 'bar-clip' : ''}`}
      >
        <div
          className={`bar-fill ${
            percent === null
              ? 'w-1/3 animate-indeterminate motion-reduce:animate-none motion-reduce:w-full motion-reduce:opacity-50'
              : 'transition-[width] duration-300 ease-linear'
          }`}
          style={percent === null ? undefined : { width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
