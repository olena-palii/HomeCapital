import type { ReactNode } from 'react';
import { FileText } from 'lucide-react';
import { missingGroups, missingRequired } from '../../../csv';
import type { CsvSettings, Encoding, FieldGroup, FixedValues, ImportField, Mapping, Separator } from '../../../csv';
import { countOf } from '../../../format/formatters';
import { FieldLabelHidden, MessageBox, Select, TextInput } from '../../base';
import type { SelectOption } from '../../base';

const separatorOptions: SelectOption<Separator>[] = [
  { value: ',', label: 'Comma ,' },
  { value: ';', label: 'Semicolon ;' },
  { value: '\t', label: 'Tab' },
  { value: '|', label: 'Pipe |' },
];

const encodingOptions: SelectOption<Encoding>[] = [
  { value: 'utf-8', label: 'UTF-8' },
  { value: 'windows-1251', label: 'Windows-1251 (Cyrillic)' },
  { value: 'windows-1250', label: 'Windows-1250 (Central European)' },
  { value: 'windows-1252', label: 'Windows-1252 (Western)' },
];

/** The value of "Do not import": a dropdown value cannot be empty, and a column is its index. */
const skip = '-';
/** The value of "Set a value": the field takes one value typed here for every row. */
const fixedValue = '=';

/** The control of a field for a value set by hand: what the Add dialog shows for the field. */
export type ValueControl = {
  /** What the control holds when Set a value is chosen. */
  start: unknown;
  /**
   * The control. Its own label is not shown: the row names it.
   * @param control - what it holds, and `values`: what the controls of the other fields with a value hold.
   * @returns the control; nothing when the field has none now, which shows a text field.
   */
  render: (control: {
    value: unknown;
    onChange: (value: unknown) => void;
    values: Record<string, unknown>;
  }) => ReactNode;
  /**
   * What the control holds as a cell of the file.
   * @param values - what the controls of the other fields with a value hold: a control may show a value they decide.
   */
  text: (value: unknown, values: Record<string, unknown>) => string;
};

/** A field of the wizard: a text field takes its value set by hand unless it has a control. */
export type WizardField = ImportField & {
  control?: ValueControl;
  /** The amount of the record: the Filter step offers what to do with the sign of its column. */
  amount?: true;
};

export type MapStepProps = {
  /** "category": "Map category fields to CSV columns". */
  recordName: string;
  fields: WizardField[];
  /** Groups of fields of which at least one has to take a column or a value. */
  oneOf?: FieldGroup[];
  /** Name of the file read. */
  fileName: string;
  /** The rows read, header first. */
  rows: string[][];
  /** The top rows of the file as they are: the rows that can head its table. */
  lead: string[][];
  /** The separator, encoding, and header row the rows were read with. */
  settings: CsvSettings;
  /** Reads the file again with these settings. */
  onSettingsChange: (settings: CsvSettings) => void;
  mapping: Mapping;
  /** The values set by hand, by field; a field is here, with a blank value at first, while Set a value is chosen. */
  fixed: FixedValues;
  /** What the controls of the fields with a value set by hand hold, by field. */
  held?: Record<string, unknown>;
  /** Called with the new mapping, values set by hand, and what their controls hold. */
  onChange: (mapping: Mapping, fixed: FixedValues, held: Record<string, unknown>) => void;
  /** True after Next with a required field or a group missing: the messages are errors then. */
  checked: boolean;
};

/** Step 2 of the import wizard: the file, how it is read, and where the value of each field comes from. */
export function MapStep({
  recordName,
  fields,
  oneOf,
  fileName,
  rows,
  lead,
  settings,
  onSettingsChange,
  mapping,
  fixed,
  held = {},
  onChange,
  checked,
}: MapStepProps) {
  const header = rows[0] ?? [];
  // A row heads the table when a row follows it: the file ends with the rows read.
  const fileRows = settings.headerRow - 1 + rows.length;
  const headerRowOptions = lead
    .map((cells, index) => ({ value: String(index + 1), label: `${index + 1}: ${cells.join(', ')}` }))
    .filter((_, index) => index + 1 < fileRows);
  const missing = missingRequired(mapping, fields, fixed);
  const missingOf = missingGroups(mapping, fields, oneOf, fixed);
  const labelOf = new Map(fields.map((field) => [field.key, field.label]));
  /** The column mapped to a field, as a dropdown value; none when it has no column. */
  const columnOf = (key: string) => Object.keys(mapping).find((index) => mapping[Number(index)] === key);
  const unmapped = header.filter((_, index) => mapping[index] === undefined);

  /**
   * Passes a change on with the cells of the controls as they are now: a control may read what the others hold, so a
   * change of one field can change the cell of another.
   */
  const change = (nextMapping: Mapping, nextFixed: FixedValues, nextHeld: Record<string, unknown>) =>
    onChange(
      nextMapping,
      Object.fromEntries(
        Object.entries(nextFixed).map(([key, text]) => {
          const control = fields.find((field) => field.key === key)?.control;
          if (!control || !(key in nextHeld)) return [key, text];
          const { [key]: value, ...others } = nextHeld;
          return [key, control.text(value, others)];
        }),
      ),
      nextHeld,
    );

  /** Gives a field another source: a column, a value set by hand, or nothing. */
  const setSource = (key: string, source: string) => {
    const nextMapping = Object.fromEntries(Object.entries(mapping).filter(([, mapped]) => mapped !== key));
    const { [key]: value, ...nextFixed } = fixed;
    const { [key]: heldValue, ...nextHeld } = held;
    if (source === fixedValue) {
      const control = fields.find((field) => field.key === key)?.control;
      // A control starts with its start value, which is a value already; a text field starts blank.
      const start = heldValue ?? control?.start ?? '';
      const text = value ?? (control ? control.text(start, nextHeld) : '');
      return change(nextMapping, { ...nextFixed, [key]: text }, { ...nextHeld, [key]: start });
    }
    if (source !== skip) nextMapping[Number(source)] = key;
    change(nextMapping, nextFixed, nextHeld);
  };

  /** Gives a field with a value set by hand another value. */
  const setValue = (field: WizardField, value: unknown) =>
    change(mapping, { ...fixed, [field.key]: String(value) }, { ...held, [field.key]: value });

  /** The input of a value set by hand: the control of the field, or a text field when it has or shows none. */
  const valueInput = (field: WizardField) => {
    const { [field.key]: value, ...others } = held;
    const control = field.control?.render({ value, onChange: (next) => setValue(field, next), values: others });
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

  return (
    <div className="@container flex flex-col gap-4">
      <div className="flex items-center gap-3 rounded-md border border-border p-3">
        <FileText className="size-5 shrink-0 text-text-muted" aria-hidden />
        <div className="flex min-w-0 flex-col">
          <p className="font-label truncate text-heading">{fileName}</p>
          <p className="font-caption text-text-muted">{`${countOf(header.length, 'column')} detected`}</p>
        </div>
      </div>
      {/* Side by side, a third of the row each; one under another in a dialog too narrow for that. */}
      <div className="grid grid-cols-1 items-start gap-4 @md:grid-cols-3">
        <Select
          label="Separator"
          value={settings.separator}
          options={separatorOptions}
          onChange={(separator) => onSettingsChange({ ...settings, separator })}
        />
        <Select
          label="Encoding"
          value={settings.encoding}
          options={encodingOptions}
          onChange={(encoding) => onSettingsChange({ ...settings, encoding })}
        />
        <Select
          label="Header row"
          value={String(settings.headerRow)}
          options={headerRowOptions}
          onChange={(headerRow) => onSettingsChange({ ...settings, headerRow: Number(headerRow) })}
        />
      </div>
      {header.length === 1 && <MessageBox kind="warning">Only one column was found. Check the separator.</MessageBox>}
      {missing.length === 0 && missingOf.length === 0 && (
        <MessageBox kind="success">All required fields are mapped</MessageBox>
      )}
      {missing.length > 0 && (
        <MessageBox kind={checked ? 'error' : 'warning'}>
          {`Please map all required fields: ${missing.map((field) => field.label).join(', ')}`}
        </MessageBox>
      )}
      {missingOf.map((group) => (
        <MessageBox key={group.name} kind={checked ? 'error' : 'warning'}>
          {`Please map at least one ${group.name} field: ${group.fields.map((field) => field.label).join(', ')}`}
        </MessageBox>
      ))}
      <div className="flex flex-col gap-2">
        <h3 className="font-subheading text-heading">{`Map ${recordName} fields to CSV columns`}</h3>
        <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
          {fields.map((field) => {
            const set = field.key in fixed;
            return (
              <li key={field.key} className="flex flex-col gap-2 px-3 py-2">
                <div className="flex items-center justify-between gap-4">
                  <span className="font-body shrink-0 text-text">
                    {field.required ? `${field.label} *` : field.label}
                  </span>
                  <Select
                    aria-label={`Column for ${field.label}`}
                    value={set ? fixedValue : (columnOf(field.key) ?? skip)}
                    options={[
                      { value: skip, label: 'Do not import' },
                      { value: fixedValue, label: 'Set a value' },
                      ...header.map((column, index) => {
                        // A column goes into one field: the one it is mapped to keeps it, the others cannot pick it.
                        const other = mapping[index] !== undefined && mapping[index] !== field.key;
                        return {
                          value: String(index),
                          label: column,
                          disabled: other,
                          hint: other ? `Mapped to ${labelOf.get(mapping[index]) ?? mapping[index]}` : undefined,
                        };
                      }),
                    ]}
                    onChange={(source) => setSource(field.key, source)}
                  />
                </div>
                {/* A second line of the same row: the input sits under the dropdown, as wide as a dropdown may be. */}
                {set && (
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-body shrink-0 text-text-muted">Value for every row</span>
                    <div className="flex w-60 max-w-full min-w-0 flex-col items-end">{valueInput(field)}</div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {unmapped.length > 0 && (
          <p className="font-caption text-text-muted">{`Not imported: ${unmapped.join(', ')}`}</p>
        )}
      </div>
    </div>
  );
}
