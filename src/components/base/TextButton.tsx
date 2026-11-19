import type { ButtonHTMLAttributes } from 'react';
import { classes, focusRing } from '../../styles/classes';

export type TextButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

/**
 * Button that looks like a link ([user-interface.md 2](../../../docs/design/user-interface.md#2-components)): Reset in
 * the filter panel, Clear selection in the selection bar.
 */
export function TextButton({ className, type = 'button', ...props }: TextButtonProps) {
  return (
    <button
      type={type}
      className={classes(
        'font-label cursor-pointer rounded-sm text-accent hover:text-accent-strong',
        'disabled:pointer-events-none disabled:opacity-50',
        focusRing,
        className,
      )}
      {...props}
    />
  );
}
