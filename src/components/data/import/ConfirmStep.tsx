import { fixedFields } from '../../../csv';
import type { FixedValues, Mapping } from '../../../csv';
import { countOf } from '../../../format/formatters';
import { DateField, FormRow, MessageBox } from '../../base';
import type { WizardField } from './MapStep';
import { PreviewTable } from './PreviewTable';
import type { ImportQuestion } from './ResultStep';
import { RowCount } from './RowCount';

/** A date of the Confirm step that goes with the import, such as the start of the period of a statement. */
export type ConfirmField = { key: string; label: string };

export type ConfirmStepProps = {
  fields: WizardField[];
  /** The rows to import, header first: those of the file the Filter step lets through. */
  rows: string[][];
  /**
   * The data rows of the file: the count reads "3 of 4 rows will be imported". Without it, as in the statement wizard,
   * where the table shows only what is imported, it reads "3 rows to import".
   */
  total?: number;
  /** The heading of the preview: "Data Preview (first 5 rows)" by default. */
  title?: string;
  mapping: Mapping;
  /** The values set by hand, by field. */
  fixed?: FixedValues;
  /** The dates that go with the import, above the preview; none by default. */
  extraFields?: ConfirmField[];
  /** What the dates hold, by key. */
  values?: Record<string, string>;
  onValuesChange?: (values: Record<string, string>) => void;
  /** The question the import asked, above the dates; its buttons are in the footer. */
  question?: ImportQuestion;
  /** The amount of each row as the import stores it, in place of the amount cell; a `null` keeps the cell. */
  amounts?: (number | null)[];
  /** A line beside the row count about how the import reads the rows shown; none by default. */
  note?: string;
};

/**
 * Step 4: the first 5 rows to import of the fields with a column or a value set by hand, in field order; a field set
 * only by hand, such as the institution of a statement, is left out.
 */
export function ConfirmStep({
  fields,
  rows,
  total,
  title = 'Data Preview (first 5 rows)',
  mapping,
  fixed = {},
  extraFields = [],
  values = {},
  onValuesChange,
  question,
  amounts,
  note,
}: ConfirmStepProps) {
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
      {question && (
        <MessageBox kind="warning" title={question.title}>
          {question.lines.map((line, index) => (
            <p key={index}>{line}</p>
          ))}
        </MessageBox>
      )}
      {extraFields.length > 0 && (
        // Side by side, each as wide as its field, so the dates of one period read together.
        <FormRow tracks={extraFields.map(() => 'max-content')}>
          {extraFields.map((field) => (
            <DateField
              key={field.key}
              label={field.label}
              value={values[field.key] ?? ''}
              onChange={(value) => onValuesChange?.({ ...values, [field.key]: value })}
            />
          ))}
        </FormRow>
      )}
      <div className="flex flex-col gap-2">
        <h3 className="font-subheading text-heading">{title}</h3>
        <PreviewTable
          columns={shown.map((field) => field.label)}
          rows={rows.slice(1, 6).map((row, at) => shown.map((field) => cell(row, at, field)))}
        />
        {/* The note stands to the right of the count, which keeps its place. */}
        <div className="flex items-baseline justify-between gap-4">
          {total === undefined ? (
            <p className="font-body text-text-muted">{`${countOf(rows.length - 1, 'row')} to import`}</p>
          ) : (
            <RowCount kept={rows.length - 1} total={total} />
          )}
          {note && <p className="font-caption text-text-muted">{note}</p>}
        </div>
      </div>
    </div>
  );
}
