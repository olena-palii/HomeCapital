import { MultiSelect, Select } from '../../base';
import { formulaText } from './calculation';
import type { ColumnCalculation } from './calculation';

const nothing = '-';

export type CalculationInputProps = {
  label: string;
  header: string[];
  value: ColumnCalculation;
  onChange: (value: ColumnCalculation) => void;
};

export function CalculationInput({ label, header, value, onChange }: CalculationInputProps) {
  const { multiply, divide } = value;
  const columns = header.map((name, index) => ({ value: String(index), label: name }));
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <span className="font-body shrink-0 text-text-muted">Multiply</span>
        <div role="group" aria-label={`Columns to multiply for ${label}`} className="flex min-w-0 justify-end">
          <MultiSelect
            value={multiply.map(String)}
            options={columns}
            placeholder="Choose columns"
            onChange={(chosen) => onChange({ ...value, multiply: chosen.map(Number) })}
          />
        </div>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="font-body shrink-0 text-text-muted">Divide by</span>
        <Select
          aria-label={`Column to divide by for ${label}`}
          value={divide === undefined ? nothing : String(divide)}
          options={[{ value: nothing, label: 'Nothing' }, ...columns]}
          onChange={(chosen) => onChange({ multiply, ...(chosen === nothing ? {} : { divide: Number(chosen) }) })}
        />
      </div>
      {multiply.length > 0 && (
        <p className="font-caption text-right text-text-muted">
          {`${label} = ${formulaText(
            multiply.map((index) => header[index]),
            divide === undefined ? undefined : header[divide],
          )}`}
        </p>
      )}
    </div>
  );
}
