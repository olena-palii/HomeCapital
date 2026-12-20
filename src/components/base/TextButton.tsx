import type { ButtonHTMLAttributes } from 'react';
import { classes, focusRing } from '../../styles/classes';

export type TextButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

export function TextButton({ className, type = 'button', ...props }: TextButtonProps) {
  return (
    <button
      type={type}
      className={classes(
        'font-label cursor-pointer rounded-sm text-link hover:text-link-hover',
        'disabled:pointer-events-none disabled:opacity-50',
        focusRing,
        className,
      )}
      {...props}
    />
  );
}
