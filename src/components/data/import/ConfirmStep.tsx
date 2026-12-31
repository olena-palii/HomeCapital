import { fixedFields } from '../../../csv';
import type { FixedValues, Mapping } from '../../../csv';
import { countOf } from '../../../format/formatters';
import type { WizardField } from './MapStep';
import { PREVIEW_ROW_COUNT } from './formatSteps';
import { PreviewTable } from './PreviewTable';

const notCalculated = 'Cannot be calculated';

export type ConfirmField = { key: string; label: string };

export type ConfirmStepProps = {
  fields: WizardField[];
  rows: string[][];
  title: string;
  mapping: Mapping;
  fixed?: FixedValues;
  amounts?: Partial<Record<string, (number | null)[]>>;
  calculated?: string[];
  note?: string;
};

export function ConfirmStep({
  fields,
  rows,
  title,
  mapping,
  fixed = {},
  amounts = {},
  calculated = [],
  note,
}: ConfirmStepProps) {
  const indexOf = new Map(Object.entries(mapping).map(([index, key]) => [key, Number(index)]));
  const valueOf = new Map(fixedFields(fixed, fields).map(({ field, value }) => [field.key, value]));
  const shown = fields.filter(
    (field) => !field.handOnly && (indexOf.has(field.key) || valueOf.has(field.key) || calculated.includes(field.key)),
  );
  const cell = (row: string[], at: number, field: WizardField) => {
    const amount = amounts[field.key]?.[at];
    if (amount !== undefined && amount !== null) return String(amount);
    if (calculated.includes(field.key)) return amount === null ? notCalculated : '';
    const index = indexOf.get(field.key);
    return index === undefined ? (valueOf.get(field.key) ?? '') : (row[index] ?? '');
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <h3 className="font-subheading text-heading">{title}</h3>
        <PreviewTable
          columns={shown.map((field) => field.label)}
          rows={rows.slice(1, 1 + PREVIEW_ROW_COUNT).map((row, at) => shown.map((field) => cell(row, at, field)))}
        />
        <div className="flex items-baseline justify-between gap-4">
          <p className="font-body text-text-muted">{`${countOf(rows.length - 1, 'row')} to import`}</p>
          {note && <p className="font-caption text-text-muted">{note}</p>}
        </div>
      </div>
    </div>
  );
}
