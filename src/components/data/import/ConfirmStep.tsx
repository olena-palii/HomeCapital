import { fixedFields } from '../../../csv';
import type { FixedValues, Mapping } from '../../../csv';
import { countOf } from '../../../format/formatters';
import type { WizardField } from './MapStep';
import { PreviewTable } from './PreviewTable';

/** A date of the Confirm step that goes with the import, such as the start of the period of a statement. */
export type ConfirmField = { key: string; label: string };

export type ConfirmStepProps = {
  fields: WizardField[];
  /** The rows to import, header first: those of the file the Filter step lets through. */
  rows: string[][];
  /** The heading of the preview. */
  title: string;
  mapping: Mapping;
  /** The values set by hand, by field. */
  fixed?: FixedValues;
  /** The amount of each row as the import stores it, in place of the amount cell; a `null` keeps the cell. */
  amounts?: (number | null)[];
  /** A line beside the row count about how the import reads the rows shown; none by default. */
  note?: string;
};

/**
 * The preview of a step: the first 5 rows to import of the fields with a column or a value set by hand, in field order; a field set
 * only by hand, such as the institution of a statement, is left out.
 */
export function ConfirmStep({ fields, rows, title, mapping, fixed = {}, amounts, note }: ConfirmStepProps) {
  const indexOf = new Map(Object.entries(mapping).map(([index, key]) => [key, Number(index)]));
  const valueOf = new Map(fixedFields(fixed, fields).map(({ field, value }) => [field.key, value]));
  const shown = fields.filter((field) => !field.handOnly && (indexOf.has(field.key) || valueOf.has(field.key)));
  /** The cell of a field in a data row: the amount as the import stores it, of its column, or the value set by hand. */
  const cell = (row: string[], at: number, field: WizardField) => {
    const amount = field.amount ? amounts?.[at] : undefined;
    if (amount !== undefined && amount !== null) return String(amount);
    const index = indexOf.get(field.key);
    return index === undefined ? (valueOf.get(field.key) ?? '') : (row[index] ?? '');
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <h3 className="font-subheading text-heading">{title}</h3>
        <PreviewTable
          columns={shown.map((field) => field.label)}
          rows={rows.slice(1, 6).map((row, at) => shown.map((field) => cell(row, at, field)))}
        />
        {/* The note stands to the right of the count, which keeps its place. */}
        <div className="flex items-baseline justify-between gap-4">
          <p className="font-body text-text-muted">{`${countOf(rows.length - 1, 'row')} to import`}</p>
          {note && <p className="font-caption text-text-muted">{note}</p>}
        </div>
      </div>
    </div>
  );
}
