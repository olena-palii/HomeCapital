import { classes } from '../../styles/classes';

export type SpinnerProps = {
  /** Size and layout: 16px unless a `size-*` class is given. */
  className?: string;
};

/** A `border` ring with a rotating `primary` segment. */
export function Spinner({ className }: SpinnerProps) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={classes(
        'inline-block animate-spin rounded-full border-2 border-border border-t-primary',
        // Two size classes would conflict, so the default applies only when none is given.
        !className?.includes('size-') && 'size-4',
        className,
      )}
    />
  );
}
