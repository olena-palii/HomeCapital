import { Plus, Trash2 } from 'lucide-react';
import { Button, IconButton, Select } from '../../base';
import { formulaText, isCalculated, namedCalculation, operationSigns, withoutTerm } from './calculation';
import type { CalculationTerm, ColumnCalculation, Operation } from './calculation';

const operations: { value: Operation; label: string; description: string }[] = [
  { value: 'multiply', label: operationSigns.multiply, description: 'Multiply' },
  { value: 'divide', label: operationSigns.divide, description: 'Divide' },
];

const fewestTerms = 2;

export type CalculationInputProps = {
  label: string;
  header: string[];
  value: ColumnCalculation;
  onChange: (value: ColumnCalculation) => void;
};

export function CalculationInput({ label, header, value, onChange }: CalculationInputProps) {
  const columns = header.map((name, index) => ({ value: String(index), label: name }));
  const set = (at: number, term: CalculationTerm) =>
    onChange(value.map((other, index) => (index === at ? term : other)));
  return (
    <div role="group" aria-label={`Calculation of ${label}`} className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 @md:flex-row @md:items-start @md:justify-between @md:gap-4">
        <span className="font-body shrink-0 text-text-muted @md:py-1.5">Calculated for every row</span>
        <div className="flex min-w-0 flex-col items-end gap-2">
          {value.map((term, at) => (
            <div key={at} className="flex max-w-full min-w-0 items-center gap-2">
              {at > 0 && (
                <Select
                  aria-label={`Operation ${at}`}
                  className="shrink-0"
                  value={term.operation}
                  options={operations}
                  onChange={(operation) => set(at, { ...term, operation })}
                />
              )}
              <Select
                aria-label={`Column ${at + 1}`}
                className="min-w-0 shrink"
                placeholder="Choose column"
                value={term.column === undefined ? undefined : String(term.column)}
                options={columns}
                onChange={(column) => set(at, { ...term, column: Number(column) })}
              />
              {value.length > fewestTerms && (
                <IconButton icon={Trash2} label="Remove column" onClick={() => onChange(withoutTerm(value, at))} />
              )}
            </div>
          ))}
          <Button
            variant="secondary"
            icon={Plus}
            onClick={() => onChange([...value, { operation: 'multiply', column: undefined }])}
          >
            Add column
          </Button>
        </div>
      </div>
      {isCalculated(value) && (
        <p className="font-caption text-right text-text-muted">
          {`${label} = ${formulaText(namedCalculation(value, header))}`}
        </p>
      )}
    </div>
  );
}
