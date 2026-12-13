import { useMemo, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { distinctValues } from '../../../csv';
import type { AmountSign, ColumnFilter, CommissionPayer } from '../../../csv';
import { Button, Checkbox, IconButton, MultiSelect, Select, TextInput, ToggleGroup } from '../../base';
import type { SelectOption } from '../../base';
import { signLabels } from './formatSteps';
import { RowCount } from './RowCount';

const signOptions: SelectOption<AmountSign>[] = (Object.keys(signLabels) as AmountSign[]).map((value) => ({
  value,
  label: signLabels[value],
}));

/** Who paid the commission an amount includes. */
const payerOptions: SelectOption<CommissionPayer>[] = [
  { value: 'this-account', label: 'This account' },
  { value: 'other-side', label: 'The other side' },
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

/** How a blank cell is named among the values of a column. */
const blankLabel = '(blank)';

/** The values typed in a line, separated by commas: trimmed, without empty ones, `(blank)` as a blank cell. */
const typedValues = (text: string) =>
  text
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value !== '')
    .map((value) => (value === blankLabel ? '' : value));

export type FilterStepProps = {
  /** The rows read, header first. */
  rows: string[][];
  /** What the import does with the sign of the amount; without it the file has no amount column to read. */
  sign?: AmountSign;
  onSignChange: (sign: AmountSign) => void;
  /** Whether the amount includes the commission, under Amount, and who paid it; none hides the checkbox. */
  includesCommission?: {
    checked: boolean;
    disabled: boolean;
    onChange: (checked: boolean) => void;
    /** Who paid the commission, shown while the checkbox is ticked. */
    payer: CommissionPayer;
    onPayerChange: (payer: CommissionPayer) => void;
  };
  /** The filters, in the order they were added. */
  filters: ColumnFilter[];
  onFiltersChange: (filters: ColumnFilter[]) => void;
  /** The data rows the Amount rule and the filters let through. */
  kept: number;
  /**
   * Without rows to choose from, as in the format editor without a sample file: a filter of values takes them typed,
   * separated by commas, `(blank)` for a blank cell, and there is no count of rows.
   */
  typed?: boolean;
  /** A cell of a dash alone is a blank value among the choices, as a statement format reads it. */
  dashBlank?: boolean;
};

/** Filter of a step of a statement format: which rows of the file the step takes. */
export function FilterStep({
  rows,
  sign,
  onSignChange,
  includesCommission,
  filters,
  onFiltersChange,
  kept,
  typed = false,
  dashBlank = false,
}: FilterStepProps) {
  // The typed values of each line as typed, so a comma or a space at the end stays while the next value is typed.
  const [texts, setTexts] = useState<Record<number, string>>({});
  const header = rows[0] ?? [];
  // A key per line, kept while the line stays: a line that takes the place of a removed one is another element, so
  // the focus and the hover of the clicked remove button do not pass to it.
  const lastKey = useRef(filters.length);
  const [keys, setKeys] = useState(() => filters.map((_, index) => index));
  // The values of every column are read from the file once, however often the step renders.
  const columnValues = useMemo(
    () => (rows[0] ?? []).map((_, column) => distinctValues(rows, column, { dashBlank })),
    [rows, dashBlank],
  );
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

  /** Forgets the typed values of a line: its values are written anew, or it goes. */
  const forget = (index: number) => {
    const { [keys[index]]: dropped, ...rest } = texts;
    void dropped;
    setTexts(rest);
  };

  return (
    <div className="flex flex-col gap-4">
      {sign !== undefined && <Select label="Amount" value={sign} options={signOptions} onChange={onSignChange} />}
      {includesCommission && (
        <div className="flex flex-col gap-1">
          <Checkbox
            label="Amount includes commission"
            checked={includesCommission.checked}
            disabled={includesCommission.disabled}
            onChange={includesCommission.onChange}
          />
          {(includesCommission.disabled || !includesCommission.checked) && (
            <p className="font-caption text-text-muted">
              {includesCommission.disabled
                ? 'Not available while Amount removes the minus.'
                : 'The commission is taken out of the amount: -1010 with a commission of 10 is imported as -1000.'}
            </p>
          )}
        </div>
      )}
      {includesCommission?.checked && (
        <div className="flex flex-col gap-1">
          <ToggleGroup
            type="single"
            label="Commission paid by"
            value={includesCommission.payer}
            options={payerOptions}
            onChange={includesCommission.onPayerChange}
          />
          <p className="font-caption text-text-muted">
            This account: -1010 with a commission of 10 is imported as -1000.
          </p>
          <p className="font-caption text-text-muted">
            The other side: 1010 with a commission of 10 is imported as 1000, without the commission.
          </p>
        </div>
      )}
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
                onChange={(column) => {
                  forget(index);
                  set(index, withColumn(filter, Number(column)));
                }}
              />
              <Select
                aria-label="Condition"
                className="shrink-0"
                value={filter.condition}
                options={choices === null ? textConditions : [...choiceConditions, ...textConditions]}
                onChange={(condition) => {
                  forget(index);
                  set(index, withCondition(filter, condition));
                }}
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
                  {'values' in filter && typed && (
                    <TextInput
                      aria-label="Values"
                      placeholder="Values, separated by commas"
                      value={texts[keys[index]] ?? filter.values.map((value) => value || blankLabel).join(', ')}
                      onChange={(text) => {
                        setTexts({ ...texts, [keys[index]]: text });
                        set(index, { ...filter, values: typedValues(text) });
                      }}
                    />
                  )}
                  {'values' in filter && !typed && (
                    <MultiSelect
                      // A value is chosen by its place among the values: a blank one cannot be the value of an option.
                      value={filter.values.map((value) => String(values.indexOf(value)))}
                      options={values.map((value, at) => ({
                        value: String(at),
                        label: value === '' ? blankLabel : value,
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
                    forget(index);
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
      {/* Typed values have no rows to count. */}
      {!typed && <RowCount kept={kept} total={rows.length - 1} />}
    </div>
  );
}
