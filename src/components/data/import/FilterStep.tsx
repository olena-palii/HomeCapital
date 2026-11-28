import { useMemo, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { distinctValues } from '../../../csv';
import type { AmountSign, ColumnFilter } from '../../../csv';
import { Button, IconButton, MultiSelect, Select, TextInput } from '../../base';
import type { SelectOption } from '../../base';
import { RowCount } from './RowCount';

const signOptions: SelectOption<AmountSign>[] = [
  { value: 'as-is', label: 'As is' },
  { value: 'absolute', label: 'Absolute' },
  { value: 'invert', label: 'Invert' },
  { value: 'negative', label: 'Only negative' },
  { value: 'positive', label: 'Only positive' },
  { value: 'non-negative', label: 'Non-negative' },
  { value: 'non-positive', label: 'Non-positive' },
];

type Condition = ColumnFilter['condition'];

/** The conditions that choose among the values of a column: offered while the column has few enough of them. */
const choiceConditions: SelectOption<Condition>[] = [
  { value: 'one-of', label: 'is one of' },
  { value: 'not-one-of', label: 'is not one of' },
];

/** The conditions on the text of a cell: offered for every column. */
const textConditions: SelectOption<Condition>[] = [
  { value: 'contains', label: 'contains' },
  { value: 'not-contains', label: 'does not contain' },
];

export type FilterStepProps = {
  /** The rows read, header first. */
  rows: string[][];
  /** What the import does with the sign of the amount; without it the file has no amount column to read. */
  sign?: AmountSign;
  onSignChange: (sign: AmountSign) => void;
  /** The filters, in the order they were added. */
  filters: ColumnFilter[];
  onFiltersChange: (filters: ColumnFilter[]) => void;
  /** The data rows the Amount rule and the filters let through. */
  kept: number;
  /** True after Next with no row to import: the count line is an error then, while no row passes. */
  checked: boolean;
};

/** Step 3 of the import wizard: which rows of the file are imported. */
export function FilterStep({ rows, sign, onSignChange, filters, onFiltersChange, kept, checked }: FilterStepProps) {
  const header = rows[0] ?? [];
  // A key per line, kept while the line stays: a line that takes the place of a removed one is another element, so
  // the focus and the hover of the clicked remove button do not pass to it.
  const lastKey = useRef(filters.length);
  const [keys, setKeys] = useState(() => filters.map((_, index) => index));
  // The values of every column are read from the file once, however often the step renders.
  const columnValues = useMemo(() => (rows[0] ?? []).map((_, column) => distinctValues(rows, column)), [rows]);
  const valuesOf = (column: number) => columnValues[column] ?? null;
  const columnOptions = header.map((name, index) => ({ value: String(index), label: name }));

  /** A filter of a column with nothing chosen: by a choice of its values when it has few enough, else by a text. */
  const blank = (column: number): ColumnFilter =>
    valuesOf(column) === null
      ? { column, condition: 'contains', text: '' }
      : { column, condition: 'one-of', values: [] };

  /** The filter of a line under another condition: the value stays while the condition takes the same kind of value. */
  const withCondition = (filter: ColumnFilter, condition: Condition): ColumnFilter =>
    condition === 'one-of' || condition === 'not-one-of'
      ? { column: filter.column, condition, values: 'values' in filter ? filter.values : [] }
      : { column: filter.column, condition, text: 'text' in filter ? filter.text : '' };

  /**
   * The filter of a line on another column: a text condition stays with its text; a choice of values starts empty, or
   * becomes "contains" when the column has too many values to choose from.
   */
  const withColumn = (filter: ColumnFilter, column: number): ColumnFilter => {
    if ('text' in filter) return { ...filter, column };
    return valuesOf(column) === null ? blank(column) : { ...filter, column, values: [] };
  };

  /** Replaces the filter of a line. */
  const set = (index: number, filter: ColumnFilter) =>
    onFiltersChange(filters.map((other, at) => (at === index ? filter : other)));

  return (
    <div className="flex flex-col gap-4">
      {sign !== undefined && <Select label="Amount" value={sign} options={signOptions} onChange={onSignChange} />}
      <div className="@container flex flex-col items-start gap-2">
        <h3 className="font-subheading text-heading">Filters</h3>
        {filters.map((filter, index) => {
          const choices = valuesOf(filter.column);
          const values = choices ?? [];
          return (
            <div
              key={keys[index]}
              role="group"
              aria-label={`Filter ${index + 1}`}
              // Where the dialog has room for one line, the line never wraps: the column gives way and cuts its
              // text, whole in a tooltip. In a narrower one the value goes to a line of its own.
              className="flex w-full flex-wrap items-center gap-2 @md:flex-nowrap"
            >
              <Select
                aria-label="Column"
                className="min-w-0 shrink"
                value={String(filter.column)}
                options={columnOptions}
                onChange={(column) => set(index, withColumn(filter, Number(column)))}
              />
              <Select
                aria-label="Condition"
                className="shrink-0"
                value={filter.condition}
                options={choices === null ? textConditions : [...choiceConditions, ...textConditions]}
                onChange={(condition) => set(index, withCondition(filter, condition))}
              />
              {/*
                The value takes the room the dropdowns leave, so the remove buttons line up on the right; in a dialog
                too narrow for one line it goes to a line of its own, and the remove button goes with it, never alone.
              */}
              <div className="flex min-w-48 flex-1 items-center gap-2">
                <div className="flex min-w-0 flex-1 flex-col">
                  {'text' in filter && (
                    <TextInput
                      aria-label="Text"
                      placeholder="Enter text"
                      value={filter.text}
                      onChange={(text) => set(index, { ...filter, text })}
                    />
                  )}
                  {'values' in filter && (
                    <MultiSelect
                      // A value is chosen by its place among the values: a blank one cannot be the value of an option.
                      value={filter.values.map((value) => String(values.indexOf(value)))}
                      options={values.map((value, at) => ({
                        value: String(at),
                        label: value === '' ? '(blank)' : value,
                      }))}
                      placeholder="Choose values"
                      allLabel="All values"
                      onChange={(chosen) => set(index, { ...filter, values: chosen.map((at) => values[Number(at)]) })}
                    />
                  )}
                </div>
                <IconButton
                  icon={Trash2}
                  label="Remove filter"
                  onClick={() => {
                    setKeys(keys.filter((_, at) => at !== index));
                    onFiltersChange(filters.filter((_, at) => at !== index));
                  }}
                />
              </div>
            </div>
          );
        })}
        <Button
          variant="secondary"
          icon={Plus}
          onClick={() => {
            lastKey.current += 1;
            setKeys([...keys, lastKey.current]);
            onFiltersChange([...filters, blank(0)]);
          }}
        >
          Add filter
        </Button>
      </div>
      {checked && kept === 0 ? (
        <p role="alert" className="font-body text-danger-light">
          No rows match the filters
        </p>
      ) : (
        <RowCount kept={kept} total={rows.length - 1} />
      )}
    </div>
  );
}
