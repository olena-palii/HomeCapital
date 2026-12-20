import type { ReactNode } from 'react';

export type PageContext<TChoices> = {
  choices: Partial<TChoices>;
  scope: { year: number | 'all'; currency: string } | undefined;
};

export type FieldControl<V, TValues = unknown> = {
  value: V;
  values: TValues;
  onChange: (value: V) => void;
  error?: string;
  errors?: Partial<Record<string, string>>;
  disabled: boolean;
  setValues: (patch: Partial<TValues>) => void;
  mode: 'add' | 'edit' | 'bulk';
};

export type FormField<TValues, K extends keyof TValues = keyof TValues, TChoices = object> = {
  id: K & string;
  label: string;
  defaultValue: TValues[K];
  initialValue?: (choices: Partial<TChoices>) => TValues[K];
  row?: string;
  track?: string;
  render: (control: FieldControl<TValues[K], TValues>, page: PageContext<TChoices>) => ReactNode;
};

export type FormFields<TValues, TChoices = object> = {
  [K in keyof TValues & string]: FormField<TValues, K, TChoices>;
}[keyof TValues & string][];

export const rendersNothing = (control: ReactNode) => control === null || control === undefined || control === false;

export const noPageContext = <TChoices>(): PageContext<TChoices> => ({ choices: {}, scope: undefined });

export type BulkField<TValues, TChoices = object> = {
  field: keyof TValues & string;
  value?: TValues[keyof TValues] | ((choices: Partial<TChoices>) => TValues[keyof TValues]);
};

export type SaveErrors = { fields: Partial<Record<string, string>>; message: string | null };
