interface ProgressBarProps {
  label: string;
  percent: number | null;
}

import { formatPercent } from '../ui';

export default function ProgressBar({ label, percent }: ProgressBarProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-sm text-slate-800 dark:text-zinc-300">
        <span>{label}</span>
        {percent !== null && <span className="tabular-nums">{formatPercent(percent)}</span>}
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? undefined}
        className="relative h-2 bg-surface-light-300 dark:bg-surface-700 rounded-full overflow-hidden"
      >
        <div
          className={`absolute left-0 top-0 h-full rounded-full bg-accent-600 dark:bg-accent-500 ${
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
