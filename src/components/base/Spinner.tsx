import { classes } from '../../styles/classes';

export type SpinnerProps = {
  className?: string;
};

export function Spinner({ className }: SpinnerProps) {
  const noSizeClassGiven = !className?.includes('size-');

  return (
    <span
      role="status"
      aria-label="Loading"
      className={classes(
        'inline-block animate-spin rounded-full border-2 border-border border-t-primary',
        noSizeClassGiven && 'size-4',
        className,
      )}
    />
  );
}
