import type { ImportField, Mapping } from '../../../csv';
import { PreviewTable } from './PreviewTable';

export type ConfirmStepProps = {
  fields: ImportField[];
  /** The rows read, header first. */
  rows: string[][];
  mapping: Mapping;
};

/** Step 3: the first 5 rows of the mapped columns, in field order. */
export function ConfirmStep({ fields, rows, mapping }: ConfirmStepProps) {
  const indexOf = new Map(Object.entries(mapping).map(([index, key]) => [key, Number(index)]));
  const mapped = fields.filter((field) => indexOf.has(field.key));
  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-subheading text-heading">Data Preview (first 5 rows)</h3>
      <PreviewTable
        columns={mapped.map((field) => field.label)}
        rows={rows.slice(1, 6).map((row) => mapped.map((field) => row[indexOf.get(field.key) as number] ?? ''))}
      />
    </div>
  );
}
