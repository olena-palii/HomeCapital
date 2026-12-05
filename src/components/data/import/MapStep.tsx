import type { ReactNode } from 'react';
import { ArrowUpDown, FileText } from 'lucide-react';
import { missingGroups, missingNeeds, missingRequired, swapFields, switchMode } from '../../../csv';
import type {
  CsvSettings,
  Encoding,
  FieldGroup,
  FixedValues,
  ImportField,
  ImportMode,
  Mapping,
  Separator,
} from '../../../csv';
import { countOf } from '../../../format/formatters';
import { Button, FieldLabelHidden, MessageBox, Select, TextInput, ToggleGroup } from '../../base';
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
   * @param control - what it holds, `values`: what the controls of the other fields with a value hold, and `mode`:
   * the key of the mode Map shows, in a wizard with modes.
   * @returns the control; nothing when the field has none now, which shows a text field.
   */
  render: (control: {
    value: unknown;
    onChange: (value: unknown) => void;
    values: Record<string, unknown>;
    mode?: string;
  }) => ReactNode;
  /**
   * What the control holds as a cell of the file.
   * @param values - what the controls of the other fields with a value hold: a control may show a value they decide.
   * @param mode - the key of the mode Map shows, in a wizard with modes: a control may show a value it decides.
   */
  text: (value: unknown, values: Record<string, unknown>, mode?: string) => string;
};

/** A field of the wizard: a text field takes its value set by hand unless it has a control. */
export type WizardField = ImportField & {
  control?: ValueControl;
  /** The amount of the record: the Filter step offers what to do with the sign of its column. */
  amount?: true;
  /** The field takes only a value set by hand, never a column, such as the institution of a statement. */
  handOnly?: true;
};

export type MapStepProps = {
  /** "category": "Map category fields to CSV columns". */
  recordName: string;
  fields: WizardField[];
  /** Groups of fields of which at least one has to take a column or a value. */
  oneOf?: FieldGroup[];
  /** Ways to map the file: a toggle of them shows above the list, and `oneOf` is not used. */
  modes?: ImportMode[];
  /** The key of the mode the list shows. */
  mode?: string;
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
  /** Called with the new mapping, values set by hand, what their controls hold, and the mode when it changes. */
  onChange: (mapping: Mapping, fixed: FixedValues, held: Record<string, unknown>, mode?: string) => void;
  /** True after Next with a required field or a group missing: the messages are errors then. */
  checked: boolean;
};

/** Step 2 of the import wizard: the file, how it is read, and where the value of each field comes from. */
export function MapStep({
  recordName,
  fields,
  oneOf,
  modes,
  mode: modeKey,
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
  const mode = modes?.find((each) => each.key === modeKey);
  const missingOf = mode ? [] : missingGroups(mapping, fields, oneOf, fixed);
  const missingNeeded = mode ? missingNeeds(mapping, fields, mode, fixed) : [];
  const labelOf = new Map(fields.map((field) => [field.key, field.label]));
  /** The column mapped to a field, as a dropdown value; none when it has no column. */
  const columnOf = (key: string) => Object.keys(mapping).find((index) => mapping[Number(index)] === key);
  const unmapped = header.filter((_, index) => mapping[index] === undefined);

  /**
   * Passes a change on with the cells of the controls as they are now: a control may read what the others hold, so a
   * change of one field can change the cell of another.
   */
  const change = (nextMapping: Mapping, nextFixed: FixedValues, nextHeld: Record<string, unknown>, nextMode?: string) =>
    onChange(
      nextMapping,
      Object.fromEntries(
        Object.entries(nextFixed).map(([key, text]) => {
          const control = fields.find((field) => field.key === key)?.control;
          if (!control || !(key in nextHeld)) return [key, text];
          const { [key]: value, ...others } = nextHeld;
          return [key, control.text(value, others, nextMode ?? modeKey)];
        }),
      ),
      nextHeld,
      nextMode,
    );

  /** Shows another mode: the fields it does not show lose their columns and values, its own are mapped by name. */
  const setMode = (key: string) => {
    const next = modes?.find((each) => each.key === key);
    if (!next || next === mode) return;
    const switched = switchMode(header, fields, next, { mapping, fixed, held });
    change(switched.mapping, switched.fixed, switched.held, next.key);
  };

  /** Exchanges the columns and the values set by hand of the paired fields of the mode, such as of the two sides. */
  const swap = (pairs: [string, string][]) => {
    const swapped = swapFields(pairs, { mapping, fixed, held });
    change(swapped.mapping, swapped.fixed, swapped.held);
  };

  /** Gives a field another source: a column, a value set by hand, or nothing. */
  const setSource = (key: string, source: string) => {
    const nextMapping = Object.fromEntries(Object.entries(mapping).filter(([, mapped]) => mapped !== key));
    const { [key]: value, ...nextFixed } = fixed;
    const { [key]: heldValue, ...nextHeld } = held;
    if (source === fixedValue) {
      const control = fields.find((field) => field.key === key)?.control;
      // A control starts with its start value, which is a value already; a text field starts blank.
      const start = heldValue ?? control?.start ?? '';
      const text = value ?? (control ? control.text(start, nextHeld, modeKey) : '');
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
    const control = field.control?.render({
      value,
      onChange: (next) => setValue(field, next),
      values: others,
      mode: modeKey,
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

  /** The rows of the given fields, in the given order: the name of each and where its value comes from. */
  const list = (keys: string[]) => (
    <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
      {keys.flatMap((key) => {
        const field = fields.find((each) => each.key === key);
        if (!field) return [];
        const set = field.key in fixed;
        return (
          <li key={field.key} className="flex flex-col gap-2 px-3 py-2">
            <div className="flex items-center justify-between gap-4">
              <span className="font-body shrink-0 text-text">{field.required ? `${field.label} *` : field.label}</span>
              <Select
                aria-label={`Column for ${field.label}`}
                value={set ? fixedValue : (columnOf(field.key) ?? skip)}
                options={[
                  { value: skip, label: 'Do not import' },
                  { value: fixedValue, label: 'Set a value' },
                  ...(field.handOnly ? [] : header).map((column, index) => {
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
  );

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
        {mode && modes && (
          <div className="flex items-center justify-between gap-4">
            <FieldLabelHidden value>
              <ToggleGroup
                type="single"
                label="Mode"
                value={mode.key}
                onChange={setMode}
                options={modes.map((each) => ({ value: each.key, label: each.label }))}
              />
            </FieldLabelHidden>
            {mode.swap && (
              <Button variant="secondary" icon={ArrowUpDown} onClick={() => swap(mode.swap ?? [])}>
                Swap
              </Button>
            )}
          </div>
        )}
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
