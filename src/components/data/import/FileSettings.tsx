import type { CsvSettings, Encoding, Separator } from '../../../csv';
import { Select } from '../../base';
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

export type FileSettingsProps = {
  rows: string[][];
  lead: string[][];
  settings: CsvSettings;
  onChange: (settings: CsvSettings) => void;
};

export function FileSettings({ rows, lead, settings, onChange }: FileSettingsProps) {
  const lastFileRow = settings.headerRow - 1 + rows.length;
  const hasRowAfter = (rowNumber: number) => rowNumber < lastFileRow;
  const headerRowOptions = lead
    .map((cells, index) => ({ value: String(index + 1), label: `${index + 1}: ${cells.join(', ')}` }))
    .filter((_, index) => hasRowAfter(index + 1));
  return (
    <div className="@container">
      <div className="grid grid-cols-1 items-start gap-4 @md:grid-cols-3">
        <Select
          label="Separator"
          value={settings.separator}
          options={separatorOptions}
          onChange={(separator) => onChange({ ...settings, separator })}
        />
        <Select
          label="Encoding"
          value={settings.encoding}
          options={encodingOptions}
          onChange={(encoding) => onChange({ ...settings, encoding })}
        />
        <Select
          label="Header row"
          value={String(settings.headerRow)}
          options={headerRowOptions}
          onChange={(headerRow) => onChange({ ...settings, headerRow: Number(headerRow) })}
        />
      </div>
    </div>
  );
}
