import type { ReactNode } from 'react';
import { missingGroups, missingNeeds, missingRequired } from '../../../csv';
import type { FieldGroup, FixedValues, ImportField, ImportMode, Mapping } from '../../../csv';
import { CalculationInput } from './CalculationInput';
import { withCalculated } from './calculation';
import type { ColumnCalculation, ColumnCalculations } from './calculation';
import { FieldLabelHidden, MessageBox, Select, TextInput } from '../../base';

const doNotImportOption = '-';
const setAValueOption = '=';
const calculateOption = '*';

type OtherFieldValues = Record<string, unknown>;
type ModeKey = string;

export type ValueControl = {
  start: unknown;
  render: (control: {
    value: unknown;
    onChange: (value: unknown) => void;
    values: OtherFieldValues;
    mode?: ModeKey;
    none?: string;
  }) => ReactNode;
  text: (value: unknown, otherValues: OtherFieldValues, modeKey?: ModeKey) => string;
  fileText?: (value: unknown, otherValues: OtherFieldValues) => string;
  short?: (text: string, otherValues: OtherFieldValues) => string;
  otherSide?: (text: string, otherValues: OtherFieldValues) => boolean;
  card?: { of: (value: unknown) => string | undefined; value: (account: string, card: string) => unknown };
};

export type WizardField = ImportField & {
  control?: ValueControl;
  amount?: true;
  handOnly?: true;
  currency?: true;
  institution?: true;
  account?: true;
  commission?: true;
};

export type MapStepProps = {
  recordName: string;
  fields: WizardField[];
  oneOf?: FieldGroup[];
  mode?: ImportMode;
  rows: string[][];
  mapping: Mapping;
  fixed: FixedValues;
  held?: Record<string, unknown>;
  calculated?: ColumnCalculations;
  onChange: (
    mapping: Mapping,
    fixed: FixedValues,
    held: Record<string, unknown>,
    calculated: ColumnCalculations,
  ) => void;
  context?: Record<string, unknown>;
  checked: boolean;
};

export function MapStep({
  recordName,
  fields,
  oneOf,
  mode,
  rows,
  mapping,
  fixed,
  held = {},
  calculated = {},
  onChange,
  context = {},
  checked,
}: MapStepProps) {
  const header = rows[0] ?? [];
  const given = withCalculated(fixed, calculated);
  const missing = missingRequired(mapping, fields, given);
  const missingOf = mode ? [] : missingGroups(mapping, fields, oneOf, given);
  const missingNeeded = mode ? missingNeeds(mapping, fields, mode, given) : [];
  const labelOf = new Map(fields.map((field) => [field.key, field.label]));
  const columnOf = (key: string) => Object.keys(mapping).find((index) => mapping[Number(index)] === key);
  const readByCalculations = Object.values(calculated).flatMap(({ multiply, divide }) => [...multiply, divide]);
  const unmapped = header.filter((_, index) => mapping[index] === undefined && !readByCalculations.includes(index));

  const changeWithControlCells = (
    nextMapping: Mapping,
    nextFixed: FixedValues,
    nextHeld: Record<string, unknown>,
    nextCalculated = calculated,
  ) =>
    onChange(
      nextMapping,
      Object.fromEntries(
        Object.entries(nextFixed).map(([key, text]) => {
          const control = fields.find((field) => field.key === key)?.control;
          if (!control || !(key in nextHeld)) return [key, text];
          const { [key]: value, ...others } = nextHeld;
          return [key, control.text(value, { ...context, ...others }, mode?.key)];
        }),
      ),
      nextHeld,
      nextCalculated,
    );

  const setSource = (key: string, source: string) => {
    const nextMapping = Object.fromEntries(Object.entries(mapping).filter(([, mapped]) => mapped !== key));
    const { [key]: value, ...nextFixed } = fixed;
    const { [key]: heldValue, ...nextHeld } = held;
    const { [key]: calculation, ...nextCalculated } = calculated;
    if (source === calculateOption) {
      const mappedColumn = columnOf(key);
      const start = calculation ?? { multiply: mappedColumn === undefined ? [] : [Number(mappedColumn)] };
      return changeWithControlCells(nextMapping, nextFixed, nextHeld, { ...nextCalculated, [key]: start });
    }
    if (source === setAValueOption) {
      const control = fields.find((field) => field.key === key)?.control;
      const start = heldValue ?? control?.start ?? '';
      const text = value ?? (control ? control.text(start, { ...context, ...nextHeld }, mode?.key) : '');
      return changeWithControlCells(
        nextMapping,
        { ...nextFixed, [key]: text },
        { ...nextHeld, [key]: start },
        nextCalculated,
      );
    }
    if (source !== doNotImportOption) nextMapping[Number(source)] = key;
    changeWithControlCells(nextMapping, nextFixed, nextHeld, nextCalculated);
  };

  const setCalculation = (key: string, calculation: ColumnCalculation) =>
    changeWithControlCells(mapping, fixed, held, { ...calculated, [key]: calculation });

  const setValue = (field: WizardField, value: unknown) =>
    changeWithControlCells(mapping, { ...fixed, [field.key]: String(value) }, { ...held, [field.key]: value });

  const valueInput = (field: WizardField) => {
    const { [field.key]: value, ...others } = held;
    const control = field.control?.render({
      value,
      onChange: (next) => setValue(field, next),
      values: { ...context, ...others },
      mode: mode?.key,
    });
    if (control === null || control === undefined || control === false)
      return (
        <TextInput
          aria-label={`Value for ${field.label}`}
          value={fixed[field.key]}
          onChange={(text) => setValue(field, text)}
        />
      );
    return (
      <div role="group" aria-label={`Value for ${field.label}`} className="flex flex-col">
        <FieldLabelHidden value>{control}</FieldLabelHidden>
      </div>
    );
  };

  const list = (keys: string[]) => (
    <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
      {keys.flatMap((key) => {
        const field = fields.find((each) => each.key === key);
        if (!field) return [];
        const set = field.key in fixed;
        const calculation = calculated[field.key];
        const calculable = field.amount === true || field.commission === true;
        const source = set ? setAValueOption : calculation ? calculateOption : columnOf(field.key);
        return (
          <li key={field.key} className="flex flex-col gap-2 px-3 py-2">
            <div className="flex items-center justify-between gap-4">
              <span className="font-body shrink-0 text-text">{field.required ? `${field.label} *` : field.label}</span>
              <Select
                aria-label={`Column for ${field.label}`}
                value={source ?? doNotImportOption}
                options={[
                  { value: doNotImportOption, label: 'Do not import' },
                  { value: setAValueOption, label: 'Set a value' },
                  ...(calculable ? [{ value: calculateOption, label: 'Calculate from columns' }] : []),
                  ...(field.handOnly ? [] : header).map((column, index) => {
                    const mappedToOtherField = mapping[index] !== undefined && mapping[index] !== field.key;
                    return {
                      value: String(index),
                      label: column,
                      disabled: mappedToOtherField,
                      hint: mappedToOtherField
                        ? `Mapped to ${labelOf.get(mapping[index]) ?? mapping[index]}`
                        : undefined,
                    };
                  }),
                ]}
                onChange={(chosen) => setSource(field.key, chosen)}
              />
            </div>
            {set && (
              <div className="flex items-center justify-between gap-4">
                <span className="font-body shrink-0 text-text-muted">Value for every row</span>
                <div className="flex w-60 max-w-full min-w-0 flex-col items-end">{valueInput(field)}</div>
              </div>
            )}
            {calculation && (
              <CalculationInput
                label={field.label}
                header={header}
                value={calculation}
                onChange={(next) => setCalculation(field.key, next)}
              />
            )}
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="@container flex flex-col gap-4">
      {header.length === 1 && <MessageBox kind="warning">Only one column was found. Check the separator.</MessageBox>}
      {missing.length === 0 && missingOf.length === 0 && missingNeeded.length === 0 && (
        <MessageBox kind="success">All required fields are mapped</MessageBox>
      )}
      {missing.length > 0 && (
        <MessageBox kind={checked ? 'error' : 'warning'}>
          {`Please map all required fields: ${missing.map((field) => field.label).join(', ')}`}
        </MessageBox>
      )}
      {missingNeeded.length > 0 && (
        <MessageBox kind={checked ? 'error' : 'warning'}>
          {mode?.message ?? `Please map: ${missingNeeded.join(', ')}`}
        </MessageBox>
      )}
      {missingOf.map((group) => (
        <MessageBox key={group.name} kind={checked ? 'error' : 'warning'}>
          {`Please map at least one ${group.name} field: ${group.fields.map((field) => field.label).join(', ')}`}
        </MessageBox>
      ))}
      <div className="flex flex-col gap-2">
        <h3 className="font-subheading text-heading">{`Map ${recordName} fields to CSV columns`}</h3>
        {mode ? (
          <>
            {mode.fields.length > 0 && list(mode.fields)}
            {mode.sections?.map((section) => (
              <section key={section.name} aria-label={section.name} className="flex flex-col gap-2">
                <h4 className="font-label text-heading">{section.name}</h4>
                {list(section.fields)}
              </section>
            ))}
          </>
        ) : (
          list(fields.map((field) => field.key))
        )}
        {unmapped.length > 0 && (
          <p className="font-caption text-text-muted">{`Not imported: ${unmapped.join(', ')}`}</p>
        )}
      </div>
    </div>
  );
}
