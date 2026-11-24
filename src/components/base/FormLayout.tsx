import type { ReactNode } from 'react';

export type FormLayoutProps = {
  /** Fields, checkboxes, and rows of them. */
  children: ReactNode;
};

/** Fields one under another, 16px apart ([user-interface.md 2.5](../../../docs/design/user-interface.md#25-form-fields)). */
export function FormStack({ children }: FormLayoutProps) {
  return <div className="flex flex-col gap-4">{children}</div>;
}

export type FormRowProps = FormLayoutProps & {
  /**
   * The width of each field as a grid track, when they are not two halves: `['minmax(0, 1fr)', '10rem', 'auto']`
   * for a field that takes the room left, a field of a fixed width, and a field as wide as its content.
   */
  tracks?: string[];
};

/** Fields side by side, 16px apart: two halves of the row, or the widths of `tracks`. */
export function FormRow({ children, tracks }: FormRowProps) {
  return (
    <div className="grid grid-cols-2 items-start gap-4" style={tracks && { gridTemplateColumns: tracks.join(' ') }}>
      {children}
    </div>
  );
}
