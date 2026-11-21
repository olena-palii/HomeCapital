import { useRef } from 'react';
import { FileText } from 'lucide-react';
import { missingRequired } from '../../../csv';
import type { CsvSettings, Encoding, ImportField, Mapping, Separator } from '../../../csv';
import { countOf } from '../../../format/formatters';
import { FormRow, MessageBox, Select, Tooltip, useIsTextCut } from '../../base';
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

/** The value of "Do not import": a dropdown value cannot be empty. */
const skip = '-';

export type MapStepProps = {
  /** "category": "Map CSV columns to category fields". */
  recordName: string;
  fields: ImportField[];
  /** Name of the file read. */
  fileName: string;
  /** The rows read, header first. */
  rows: string[][];
  /** The separator and encoding the rows were read with. */
  settings: CsvSettings;
  /** Reads the file again with these settings. */
  onSettingsChange: (settings: CsvSettings) => void;
  mapping: Mapping;
  onMappingChange: (mapping: Mapping) => void;
  /** True after Next with a required field missing: the message is an error then. */
  checked: boolean;
};

/** A CSV column name, cut with "..." where it runs out of room and then shown whole in a tooltip. */
function ColumnName({ name }: { name: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const cut = useIsTextCut(ref, name);
  return (
    <Tooltip content={name} disabled={!cut}>
      <span ref={ref} className="font-body min-w-0 truncate text-text">
        {name}
      </span>
    </Tooltip>
  );
}

/** Step 2 of the import wizard: the file, its settings, and which column goes into which field. */
export function MapStep({
  recordName,
  fields,
  fileName,
  rows,
  settings,
  onSettingsChange,
  mapping,
  onMappingChange,
  checked,
}: MapStepProps) {
  const header = rows[0] ?? [];
  const missing = missingRequired(mapping, fields);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 rounded-md border border-border p-3">
        <FileText className="size-5 shrink-0 text-text-muted" aria-hidden />
        <div className="flex min-w-0 flex-col">
          <p className="font-label truncate text-heading">{fileName}</p>
          <p className="font-caption text-text-muted">{`${countOf(header.length, 'column')} detected`}</p>
        </div>
      </div>
      <FormRow>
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
      </FormRow>
      {header.length === 1 && <MessageBox kind="warning">Only one column was found. Check the separator.</MessageBox>}
      {missing.length === 0 ? (
        <MessageBox kind="success">All required fields are mapped</MessageBox>
      ) : (
        <MessageBox kind={checked ? 'error' : 'warning'}>
          {`Please map all required fields: ${missing.map((field) => field.label).join(', ')}`}
        </MessageBox>
      )}
      <div className="flex flex-col gap-2">
        <h3 className="font-subheading text-heading">{`Map CSV columns to ${recordName} fields`}</h3>
        <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
          {header.map((column, index) => (
            <li key={index} className="flex items-center justify-between gap-4 px-3 py-2">
              <ColumnName name={column} />
              <Select
                aria-label={`Field for ${column}`}
                value={mapping[index] ?? skip}
                options={[
                  { value: skip, label: 'Do not import' },
                  ...fields.map((field) => {
                    // A field takes one column: the one it is mapped to keeps it, the others cannot pick it.
                    const other = Object.entries(mapping).find(([i, key]) => key === field.key && Number(i) !== index);
                    return {
                      value: field.key,
                      label: field.required ? `${field.label} *` : field.label,
                      disabled: other !== undefined,
                      hint: other && `Mapped to ${header[Number(other[0])]}`,
                    };
                  }),
                ]}
                onChange={(key) => {
                  const next = { ...mapping };
                  if (key === skip) delete next[index];
                  else next[index] = key;
                  onMappingChange(next);
                }}
              />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
