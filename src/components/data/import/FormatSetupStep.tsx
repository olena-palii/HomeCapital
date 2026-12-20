import { useRef } from 'react';
import type { ReactNode } from 'react';
import { FileText, Trash2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { CsvSettings, RowOrder } from '../../../csv';
import { Button, IconButton, SearchSelect, Select, TextInput } from '../../base';
import type { SearchOption, SelectOption } from '../../base';
import { FileSettings } from './FileSettings';
import { PREVIEW_HEADING, PREVIEW_ROW_COUNT } from './formatSteps';
import { PreviewTable } from './PreviewTable';
import { clearSoSameFileFiresChange } from './fileInput';

const ROW_ORDERS: SelectOption<string>[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'oldest-first', label: 'Oldest first' },
  { value: 'newest-first', label: 'Newest first' },
];

export type FormatSetupStepProps = {
  format:
    | {
        kind: 'choose';
        options: SelectOption<string>[];
        value: string;
        found: boolean;
        onChange: (value: string) => void;
      }
    | { kind: 'name'; value: string; onChange: (value: string) => void; error?: string };
  institution:
    | { kind: 'text'; name: string; icon?: LucideIcon }
    | {
        kind: 'choose';
        options: SelectOption<string>[];
        value: string;
        onChange: (value: string) => void;
        error?: string;
      };
  account?: ReactNode;
  timeZone?: { options: SearchOption[]; value: string; onChange: (value: string) => void };
  rowOrder?: { value: RowOrder; onChange: (value: RowOrder) => void };
  file?: {
    name: string;
    rows: string[][];
    lead: string[][];
    settings: CsvSettings;
    onSettingsChange: (settings: CsvSettings) => void;
  };
  onFile: (file: File) => void;
  fileError?: string | null;
  onRemoveFile?: () => void;
  columns?: { text: string; onChange: (text: string) => void };
};

export function FormatSetupStep({
  format,
  institution,
  account,
  timeZone,
  rowOrder,
  file,
  onFile,
  fileError,
  onRemoveFile,
  columns,
}: FormatSetupStepProps) {
  const input = useRef<HTMLInputElement>(null);
  const [header = [], ...data] = file?.rows ?? [];
  return (
    <div className="flex flex-col gap-4">
      <div
        role="group"
        aria-label="Format and account"
        className="flex flex-col gap-4 rounded-lg border border-border bg-surface-muted p-4"
      >
        <div className="grid grid-cols-2 items-start gap-4">
          {format.kind === 'choose' ? (
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="font-label text-text">Format</span>
                {format.found && (
                  <span className="font-caption rounded-md border border-success-border bg-success-soft px-1.5 text-success-text">
                    found
                  </span>
                )}
              </div>
              <Select
                aria-label="Format"
                className="w-full max-w-none"
                value={format.value}
                options={format.options}
                onChange={format.onChange}
              />
            </div>
          ) : (
            <TextInput
              label="Format name"
              placeholder="Enter format name"
              value={format.value}
              error={format.error}
              onChange={format.onChange}
            />
          )}
          {institution.kind === 'text' ? (
            <div className="flex min-w-0 flex-col items-end self-end">
              <span className="font-caption text-text-muted">Institution</span>
              <div className="flex max-w-full min-w-0 items-center gap-1.5">
                {institution.icon && <institution.icon className="size-4 shrink-0 text-text-muted" aria-hidden />}
                <span className="font-label truncate text-heading">{institution.name}</span>
              </div>
            </div>
          ) : (
            <Select
              label="Institution"
              value={institution.value || undefined}
              placeholder="Select institution..."
              options={institution.options}
              error={institution.error}
              onChange={institution.onChange}
            />
          )}
        </div>
        {account && (
          <div className="flex flex-col gap-1">
            {account}
            <p className="font-caption text-text-muted">Used for rows that get no account from their step</p>
          </div>
        )}
        {timeZone && (
          <SearchSelect
            label="Time zone"
            value={timeZone.value}
            options={timeZone.options}
            searchPlaceholder="Search time zones..."
            onChange={timeZone.onChange}
          />
        )}
        {rowOrder && (
          <Select
            label="Row order"
            value={rowOrder.value}
            options={ROW_ORDERS}
            onChange={(value) => rowOrder.onChange(value as RowOrder)}
          />
        )}
      </div>
      <div className="flex items-center gap-1">
        <Button variant="secondary" icon={FileText} onClick={() => input.current?.click()}>
          {file ? `File: ${file.name}` : 'Open a sample file'}
        </Button>
        {file && onRemoveFile && <IconButton icon={Trash2} label="Remove file" onClick={onRemoveFile} />}
        <input
          ref={input}
          type="file"
          accept=".csv"
          aria-label="File"
          tabIndex={-1}
          className="hidden"
          onChange={(event) => {
            const picked = event.target.files?.[0];
            if (picked) onFile(picked);
            clearSoSameFileFiresChange(event.target);
          }}
        />
      </div>
      {fileError && <p className="font-body text-danger-light">{fileError}</p>}
      {file && (
        <>
          <FileSettings rows={file.rows} lead={file.lead} settings={file.settings} onChange={file.onSettingsChange} />
          <section aria-label={PREVIEW_HEADING} className="flex flex-col gap-2">
            <h3 className="font-subheading text-heading">{PREVIEW_HEADING}</h3>
            <PreviewTable columns={header} rows={data.slice(0, PREVIEW_ROW_COUNT)} />
          </section>
        </>
      )}
      {!file && columns && (
        <TextInput
          label="Columns"
          placeholder="The header row of a file"
          value={columns.text}
          onChange={columns.onChange}
        />
      )}
    </div>
  );
}
