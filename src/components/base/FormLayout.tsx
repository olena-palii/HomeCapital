import type { ReactNode } from 'react';

export type FormLayoutProps = {
  children: ReactNode;
};

export function FormStack({ children }: FormLayoutProps) {
  return <div className="flex flex-col gap-4">{children}</div>;
}

export type FormRowProps = FormLayoutProps & {
  tracks?: string[];
};

export function FormRow({ children, tracks }: FormRowProps) {
  return (
    <div className="grid grid-cols-2 items-start gap-4" style={tracks && { gridTemplateColumns: tracks.join(' ') }}>
      {children}
    </div>
  );
}
