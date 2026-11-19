import type { ReactNode } from 'react';

export type FormLayoutProps = {
  /** Fields, checkboxes, and rows of them. */
  children: ReactNode;
};

/** Fields one under another, 16px apart ([user-interface.md 2.5](../../../docs/design/user-interface.md#25-form-fields)). */
export function FormStack({ children }: FormLayoutProps) {
  return <div className="flex flex-col gap-4">{children}</div>;
}

/** Two fields side by side, each taking half of the row, 16px apart. */
export function FormRow({ children }: FormLayoutProps) {
  return <div className="grid grid-cols-2 items-start gap-4">{children}</div>;
}
