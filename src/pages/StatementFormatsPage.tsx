import { useEffect, useRef, useState } from 'react';
import { CircleAlert, Download, PencilLine, Upload } from 'lucide-react';
import type { InstitutionDto, Result } from '@services';
import type { AccountChoice, CardChoice, TimeZoneChoice } from '@services';
import {
  AlertDialog,
  Button,
  Dialog,
  DialogBody,
  DialogFooter,
  SearchMultiSelect,
  TextInput,
} from '../components/base';
import { FilterGroup } from '../components/data';
import type { Column, PageContext, SaveErrors } from '../components/data';
import type { StatementFormat, StoredFormat } from '../csv';
import { formatDateTime } from '../format/formatters';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, ListPage } from './data/useDataPage';
import { institutionOption, institutionsByName } from './accounts/institutions';
import { StatementFormatEditor } from './TransactionsPage';

/** A row of the table, as `statementFormats.list` answers it. */
type FormatRow = Awaited<ReturnType<typeof window.api.statementFormats.list>>['items'][number];

/** The filters of the page: the institutions. */
type FormatFilter = { institution_id: string[] };

/** The lists of the page: the institutions and the accounts the format editor offers. */
type FormatChoices = { institutions: InstitutionDto[]; accounts: AccountChoice[]; cards: CardChoice[] };

/** What Add and Edit hold: the format to edit, by its id, and the format as saved. */
type FormatValues = { id?: number; format?: StatementFormat };

const columns: Column<FormatRow>[] = [
  { id: 'name', header: 'Name', kind: 'longText', sortable: true },
  { id: 'institution', header: 'Institution', kind: 'text' },
  { id: 'account', header: 'Account', kind: 'text' },
  {
    id: 'steps',
    header: 'Steps',
    kind: 'text',
    render: (row) => <span className="font-numeric">{row.steps}</span>,
    detail: (row) => <span className="font-numeric">{row.steps}</span>,
  },
  { id: 'time_zone', header: 'Time Zone', kind: 'text' },
  {
    id: 'last_used_at',
    header: 'Last Used',
    kind: 'text',
    sortable: true,
    value: (row) => (row.last_used_at === null ? null : formatDateTime(row.last_used_at)),
  },
];

/** Today as a file name gives it: `2026-12-07`. */
function today(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The messages of a failed save, one text for the editor. */
const messageOf = (errors: SaveErrors) => [errors.message, ...Object.values(errors.fields)].filter(Boolean).join('\n');

/**
 * A saved format as a row of the table, for the data page, which reads only whether the save worked.
 * @param result - the save; none when the dialog gave no format.
 */
function rowOf(result: Result<StoredFormat> | undefined): Result<FormatRow> {
  if (!result) return { ok: false, issues: [{ message: 'No format to save' }] };
  if (!result.ok) return result;
  const {
    id,
    name,
    institution_id: institutionId,
    account,
    steps,
    time_zone: timeZone,
    last_used_at: lastUsed,
  } = result.data;
  return {
    ok: true,
    data: {
      id,
      name,
      institution_id: institutionId,
      institution: '',
      account_id: account === undefined ? null : Number(account),
      account: null,
      steps: steps.length,
      time_zone: timeZone ?? 'UTC',
      last_used_at: lastUsed,
    },
  };
}

/** The issues of a failed call as one text. */
const issuesOf = (result: Extract<Result<unknown>, { ok: false }>) =>
  result.issues.map((issue) => issue.message).join('\n');

/** The format editor of Add and Edit; Edit loads the format whole first. */
function FormatDialog({
  initial,
  page,
  onSave,
  onClose,
}: {
  initial: FormatValues;
  page: PageContext<FormatChoices>;
  onSave: (values: FormatValues) => Promise<SaveErrors | null>;
  onClose: () => void;
}) {
  const [format, setFormat] = useState<StatementFormat | null | undefined>(initial.id === undefined ? null : undefined);
  const [zones, setZones] = useState<{ choices: TimeZoneChoice[]; local: string } | null>(null);
  useEffect(() => {
    void Promise.all([window.api.timeZones.choices(), window.api.timeZones.local()]).then(([choices, local]) =>
      setZones({ choices, local }),
    );
  }, []);
  useEffect(() => {
    if (initial.id !== undefined)
      void window.api.statementFormats.get(initial.id).then((stored) => {
        if (!stored) return setFormat(null);
        const { id, last_used_at: lastUsed, ...rest } = stored;
        void id;
        void lastUsed;
        setFormat(rest);
      });
  }, [initial.id]);
  if (format === undefined || !zones) return null;
  return (
    <StatementFormatEditor
      choices={page.choices}
      timeZones={zones.choices}
      localTimeZone={zones.local}
      {...(format ? { format } : {})}
      onSave={async (edited) => {
        const errors = await onSave({ ...initial, format: edited });
        return errors ? { ok: false, message: messageOf(errors) } : { ok: true };
      }}
      onCancel={onClose}
      onDownload={(kind, rows) => window.api.files.saveCsv(`statement-formats-${kind}-${today()}.csv`, rows)}
    />
  );
}

/** Rename of a format: its name only; a taken name shows its issue under the field. */
function RenameDialog({ row, onClose }: { row: FormatRow; onClose: (saved: boolean) => void }) {
  const [name, setName] = useState(row.name);
  const [error, setError] = useState<string | undefined>();
  const save = async () => {
    const stored = await window.api.statementFormats.get(row.id);
    if (!stored) return setError(`Format "${row.name}" is not found`);
    const { id, last_used_at: lastUsed, ...format } = stored;
    void lastUsed;
    const result = await window.api.statementFormats.update(id, { ...format, name });
    if (result.ok) return onClose(true);
    setError(issuesOf(result));
  };
  return (
    <Dialog title="Rename Statement Format" onClose={() => onClose(false)}>
      <DialogBody>
        <TextInput label="Name" required value={name} error={error} onChange={setName} />
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={() => onClose(false)}>
          Cancel
        </Button>
        <Button variant="primary" onClick={() => void save()}>
          Save
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

/** The description of the page (user-interface.md 5.21). */
const formatsConfig = (
  reloadOn: (reload: () => void) => () => void,
): DataPageConfig<FormatRow, FormatFilter, FormatValues, ListPage<FormatRow>, object, FormatChoices> => ({
  title: 'Statement Formats',
  recordName: 'statement format',
  fileName: 'statement-formats',
  list: (request) => window.api.statementFormats.list(request as never),
  query: ({ institution_id }) => ({ institution_id: institution_id.map(Number) }),
  defaultSort: { column: 'name', order: 'asc' },
  columns,
  reloadOn,
  // An import of formats loads the list again also while the details of a format are open.
  reloadUnderDetails: true,
  choices: {
    institutions: () => window.api.institutions.choices(),
    accounts: () => window.api.accounts.choices(),
    cards: () => window.api.cards.choices(),
  },
  filters: {
    defaults: { institution_id: [] },
    render: (value, onChange, { choices }) => (
      <FilterGroup title="Institutions" changed={value.institution_id.length > 0}>
        <SearchMultiSelect
          aria-label="Institutions"
          value={value.institution_id}
          onChange={(institution_id) => onChange({ ...value, institution_id })}
          options={institutionsByName(
            (choices.institutions ?? []).map((institution) => institutionOption(institution)),
          )}
          placeholder="All institutions"
          allLabel="All institutions"
          searchPlaceholder="Search institution..."
        />
      </FilterGroup>
    ),
  },
  details: {
    action: {
      label: () => 'Rename',
      icon: () => PencilLine,
      dialog: (row, onClose) => <RenameDialog row={row} onClose={onClose} />,
    },
  },
  rowName: (row) => row.name,
  fields: [],
  valuesOf: (row) => ({ id: row.id }),
  dialog: ({ initial, page, onSave, onClose }) => (
    <FormatDialog initial={initial} page={page} onSave={onSave} onClose={onClose} />
  ),
  create: async ({ format }) => rowOf(format && (await window.api.statementFormats.create(format))),
  update: async (id, { format }) => rowOf(format && (await window.api.statementFormats.update(id, format))),
  batchDelete: (selection) => window.api.statementFormats.batchDelete(selection as never),
});

/** What the page asks or tells after Import or Export. */
type Notice = { kind: 'replace'; text: string; names: string[] } | { kind: 'failed'; title: string; message: string };

/** Statements → Statement Formats (user-interface.md 5.21). */
export function StatementFormatsPage() {
  // What loads the rows of the page again, registered by the data page; an import calls it.
  const [reloads] = useState(() => new Set<() => void>());
  const [config] = useState(() =>
    formatsConfig((reload) => {
      reloads.add(reload);
      return () => reloads.delete(reload);
    }),
  );
  const file = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const reload = () => reloads.forEach((each) => each());

  /** Stores the formats of a file; stored names ask first, and are replaced only on yes. */
  const importText = async (text: string, replace = false) => {
    const result = await (replace
      ? window.api.statementFormats.importFile(text, { replace })
      : window.api.statementFormats.importFile(text));
    if (!result.ok) return setNotice({ kind: 'failed', title: 'Import failed', message: issuesOf(result) });
    if (result.data.existing.length > 0) return setNotice({ kind: 'replace', text, names: result.data.existing });
    setNotice(null);
    reload();
  };

  const exportAll = async () => {
    const result = await window.api.statementFormats.exportFile({});
    if (!result.ok) setNotice({ kind: 'failed', title: 'Export failed', message: issuesOf(result) });
  };

  const actions = (
    <>
      <input
        ref={file}
        type="file"
        accept=".json,application/json"
        aria-label="Formats file"
        className="hidden"
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          event.target.value = '';
          if (chosen) void chosen.text().then((text) => importText(text));
        }}
      />
      <Button variant="secondary" icon={Upload} size="wide" onClick={() => file.current?.click()}>
        Import JSON
      </Button>
      <Button variant="secondary" icon={Download} size="wide" onClick={() => void exportAll()}>
        Export JSON
      </Button>
    </>
  );

  return (
    <>
      <DataPage config={config} fileActions={actions} />
      {notice?.kind === 'replace' && (
        <AlertDialog
          tone="warning"
          icon={CircleAlert}
          title={`Replace ${notice.names.length} formats?`}
          onClose={() => setNotice(null)}
          actions={
            <>
              <Button variant="secondary" onClick={() => setNotice(null)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={() => void importText(notice.text, true)}>
                Replace
              </Button>
            </>
          }
        >
          <p>The file has formats of these names, which are stored:</p>
          <p>{notice.names.join(', ')}</p>
        </AlertDialog>
      )}
      {notice?.kind === 'failed' && (
        <AlertDialog
          tone="danger"
          icon={CircleAlert}
          title={notice.title}
          onClose={() => setNotice(null)}
          actions={
            <Button variant="primary" onClick={() => setNotice(null)}>
              OK
            </Button>
          }
        >
          <p className="whitespace-pre-line">{notice.message}</p>
        </AlertDialog>
      )}
    </>
  );
}
