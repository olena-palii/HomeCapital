import { fixedFields } from '../../../csv';
import type { FixedValues, ImportField, Mapping } from '../../../csv';
import { PreviewTable } from './PreviewTable';
import { RowCount } from './RowCount';

export type ConfirmStepProps = {
  fields: ImportField[];
  /** The rows to import, header first: those of the file the Filter step lets through. */
  rows: string[][];
  /** The data rows of the file. */
  total: number;
  mapping: Mapping;
  /** The values set by hand, by field. */
  fixed?: FixedValues;
};

/** Step 4: the first 5 rows to import of the fields with a column or a value set by hand, in field order. */
export function ConfirmStep({ fields, rows, total, mapping, fixed = {} }: ConfirmStepProps) {
  const indexOf = new Map(Object.entries(mapping).map(([index, key]) => [key, Number(index)]));
  const valueOf = new Map(fixedFields(fixed, fields).map(({ field, value }) => [field.key, value]));
  const shown = fields.filter((field) => indexOf.has(field.key) || valueOf.has(field.key));
  /** The cell of a field in a row: of its column, or the value set by hand. */
  const cell = (row: string[], field: ImportField) => {
    const index = indexOf.get(field.key);
    return index === undefined ? (valueOf.get(field.key) ?? '') : (row[index] ?? '');
  };
  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-subheading text-heading">Data Preview (first 5 rows)</h3>
      <PreviewTable
        columns={shown.map((field) => field.label)}
        rows={rows.slice(1, 6).map((row) => shown.map((field) => cell(row, field)))}
      />
      <RowCount kept={rows.length - 1} total={total} />
    </div>
  );
}
