import { useRef } from 'react';
import type { ReactNode } from 'react';
import { FileText, Trash2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { CsvSettings, RowOrder } from '../../../csv';
import { Button, IconButton, SearchSelect, Select, TextInput } from '../../base';
import type { SearchOption, SelectOption } from '../../base';
import { FileSettings } from './FileSettings';
import { PreviewTable } from './PreviewTable';

/** The choices of the order of the rows of a file. */
const ROW_ORDERS: SelectOption<string>[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'oldest-first', label: 'Oldest first' },
  { value: 'newest-first', label: 'Newest first' },
];

export type FormatSetupStepProps = {
  /** The format: a dropdown of the formats that fit the file in the wizard, or the name of the format in the editor. */
  format:
    | {
        kind: 'choose';
        options: SelectOption<string>[];
        value: string;
        /** A stored format fits the file and is applied: the green badge `found` follows the label. */
        found: boolean;
        onChange: (value: string) => void;
      }
    | { kind: 'name'; value: string; onChange: (value: string) => void; error?: string };
  /** The institution: its name as text, the one of the format applied, or a dropdown of every institution. */
  institution:
    | { kind: 'text'; name: string; /** The icon of its kind, before the name. */ icon?: LucideIcon }
    | {
        kind: 'choose';
        options: SelectOption<string>[];
        /** Empty while none is chosen. */
        value: string;
        onChange: (value: string) => void;
        error?: string;
      };
  /** The chooser of the account of the file, under them. */
  account?: ReactNode;
  /** The zone the files of the format write their dates and times in, under the account. */
  timeZone?: { options: SearchOption[]; value: string; onChange: (value: string) => void };
  /** Which end of the files holds their oldest row, next to the time zone. */
  rowOrder?: { value: RowOrder; onChange: (value: RowOrder) => void };
  /** The file read, with its settings and its rows; none in the editor without a sample file. */
  file?: {
    name: string;
    /** The rows read, header first. */
    rows: string[][];
    /** The top rows of the file as they are: the rows that can head its table. */
    lead: string[][];
    settings: CsvSettings;
    onSettingsChange: (settings: CsvSettings) => void;
  };
  /** Takes the file picked with the file button. */
  onFile: (file: File) => void;
  /** Why the file picked last could not be read, under the file button; the file read before stays. */
  fileError?: string | null;
  /** Removes the file: the cross after the file button; without it there is no cross. */
  onRemoveFile?: () => void;
  /** The columns typed as the header row of a file, while there is no file: Map offers them. */
  columns?: { text: string; onChange: (text: string) => void };
};

/**
 * The Format step of the statement wizard and of the format editor: the format, its institution, the account of
 * the file, and the time zone of its dates in a framed block; the file with how it is read and a preview of its table; or, without a file, its
 * columns typed.
 */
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
        {/* Half and half, so a long name of a format and of an institution both fit. */}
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
            // As far down as the field beside it, so the name lines up with it.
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
            // The same file picked again is a change too.
            event.target.value = '';
          }}
        />
      </div>
      {fileError && <p className="font-body text-danger-light">{fileError}</p>}
      {file && (
        <>
          <FileSettings rows={file.rows} lead={file.lead} settings={file.settings} onChange={file.onSettingsChange} />
          <section aria-label="Preview (first 5 rows)" className="flex flex-col gap-2">
            <h3 className="font-subheading text-heading">Preview (first 5 rows)</h3>
            <PreviewTable columns={header} rows={data.slice(0, 5)} />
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
