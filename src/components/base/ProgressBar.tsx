import { classes } from '../../styles/classes';

export type ProgressBarProps = {
  value: number;
  label: string;
  'aria-label': string;
  className?: string;
};

export function ProgressBar({ value, label, 'aria-label': ariaLabel, className }: ProgressBarProps) {
  const width = Math.max(0, Math.min(100, value));
  return (
    <span className={classes('inline-flex items-center gap-2', className)}>
      <span
        role="progressbar"
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value)}
        aria-valuetext={label}
        className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-border"
      >
        <span className="block h-full rounded-full bg-success" style={{ width: `${width}%` }} />
      </span>
      <span className="font-numeric text-text">{label}</span>
    </span>
  );
}
