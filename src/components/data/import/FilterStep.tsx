import { useMemo, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { distinctValues } from '../../../csv';
import type { AmountSign, ColumnFilter, CommissionPayer } from '../../../csv';
import { Button, Checkbox, IconButton, MultiSelect, Select, TextInput, ToggleGroup } from '../../base';
import type { SelectOption } from '../../base';
import { BLANK_LABEL, signLabels } from './formatSteps';
import { RowCount } from './RowCount';

const signOptions: SelectOption<AmountSign>[] = (Object.keys(signLabels) as AmountSign[]).map((value) => ({
  value,
  label: signLabels[value],
}));

const payerOptions: SelectOption<CommissionPayer>[] = [
  { value: 'this-account', label: 'This account' },
  { value: 'other-side', label: 'The other side' },
];

type Condition = ColumnFilter['condition'];

const choiceConditions: SelectOption<Condition>[] = [
  { value: 'one-of', label: 'is one of' },
  { value: 'not-one-of', label: 'is not one of' },
];

const textConditions: SelectOption<Condition>[] = [
  { value: 'contains', label: 'contains' },
  { value: 'not-contains', label: 'does not contain' },
];

const typedValues = (text: string) =>
  text
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value !== '')
    .map((value) => (value === BLANK_LABEL ? '' : value));

export type FilterStepProps = {
  rows: string[][];
  sign?: AmountSign;
  onSignChange: (sign: AmountSign) => void;
  includesCommission?: {
    checked: boolean;
    disabled: boolean;
    onChange: (checked: boolean) => void;
    payer: CommissionPayer;
    onPayerChange: (payer: CommissionPayer) => void;
  };
  filters: ColumnFilter[];
  onFiltersChange: (filters: ColumnFilter[]) => void;
  kept: number;
  typed?: boolean;
  dashBlank?: boolean;
};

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
  const [textsAsTyped, setTextsAsTyped] = useState<Record<number, string>>({});
  const header = rows[0] ?? [];
  const lastLineKey = useRef(filters.length);
  const [lineKeys, setLineKeys] = useState(() => filters.map((_, index) => index));
  const columnValues = useMemo(
    () => (rows[0] ?? []).map((_, column) => distinctValues(rows, column, { dashBlank })),
    [rows, dashBlank],
  );
  const valuesOf = (column: number) => columnValues[column] ?? null;
  const columnOptions = header.map((name, index) => ({ value: String(index), label: name }));

  const emptyFilterOf = (column: number): ColumnFilter =>
    valuesOf(column) === null
      ? { column, condition: 'contains', text: '' }
      : { column, condition: 'one-of', values: [] };

  const withCondition = (filter: ColumnFilter, condition: Condition): ColumnFilter =>
    condition === 'one-of' || condition === 'not-one-of'
      ? { column: filter.column, condition, values: 'values' in filter ? filter.values : [] }
      : { column: filter.column, condition, text: 'text' in filter ? filter.text : '' };

  const withColumn = (filter: ColumnFilter, column: number): ColumnFilter => {
    if ('text' in filter) return { ...filter, column };
    return valuesOf(column) === null ? emptyFilterOf(column) : { ...filter, column, values: [] };
  };

  const set = (index: number, filter: ColumnFilter) =>
    onFiltersChange(filters.map((other, at) => (at === index ? filter : other)));

  const forgetTextAsTyped = (index: number) => {
    const { [lineKeys[index]]: dropped, ...rest } = textsAsTyped;
    void dropped;
    setTextsAsTyped(rest);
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
              key={lineKeys[index]}
              role="group"
              aria-label={`Filter ${index + 1}`}
              className="flex w-full flex-wrap items-center gap-2 @md:flex-nowrap"
            >
              <Select
                aria-label="Column"
                className="min-w-0 shrink"
                value={String(filter.column)}
                options={columnOptions}
                onChange={(column) => {
                  forgetTextAsTyped(index);
                  set(index, withColumn(filter, Number(column)));
                }}
              />
              <Select
                aria-label="Condition"
                className="shrink-0"
                value={filter.condition}
                options={choices === null ? textConditions : [...choiceConditions, ...textConditions]}
                onChange={(condition) => {
                  forgetTextAsTyped(index);
                  set(index, withCondition(filter, condition));
                }}
              />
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
                      value={
                        textsAsTyped[lineKeys[index]] ?? filter.values.map((value) => value || BLANK_LABEL).join(', ')
                      }
                      onChange={(text) => {
                        setTextsAsTyped({ ...textsAsTyped, [lineKeys[index]]: text });
                        set(index, { ...filter, values: typedValues(text) });
                      }}
                    />
                  )}
                  {'values' in filter && !typed && (
                    <MultiSelect
                      value={filter.values.map((value) => String(values.indexOf(value)))}
                      options={values.map((value, at) => ({
                        value: String(at),
                        label: value === '' ? BLANK_LABEL : value,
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
                    forgetTextAsTyped(index);
                    setLineKeys(lineKeys.filter((_, at) => at !== index));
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
            lastLineKey.current += 1;
            setLineKeys([...lineKeys, lastLineKey.current]);
            onFiltersChange([...filters, emptyFilterOf(0)]);
          }}
        >
          Add filter
        </Button>
      </div>
      {!typed && <RowCount kept={kept} total={rows.length - 1} />}
    </div>
  );
}
