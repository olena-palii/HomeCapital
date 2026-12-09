import { useMemo, useState } from 'react';
import { CalendarRange } from 'lucide-react';
import type { BatchDeleteResult, InstitutionDto, Result, StatementImportDetails, UndoCounts } from '@services';
import {
  Button,
  DateField,
  Dialog,
  DialogBody,
  DialogFooter,
  FormRow,
  FormStack,
  MessageBox,
  SearchMultiSelect,
} from '../components/base';
import { FilterGroup, usePanelLoad, useSave } from '../components/data';
import type { Column } from '../components/data';
import { countOf, formatDate, formatDateTime } from '../format/formatters';
import { DataPage } from './data/DataPage';
import { alsoDeletes } from './transactions/links';
import type { DataPageConfig, DataScope, ListPage } from './data/useDataPage';
import { institutionOption, institutionsByName } from './accounts/institutions';

/** A row of the table, as `statementImports.list` answers it. */
type StatementRow = Awaited<ReturnType<typeof window.api.statementImports.list>>['items'][number];

/**
 * The filters of the page (user-interface.md 5.20): the institutions of the panel, and the account, the transaction, and
 * the imports that only a link sets.
 */
type StatementFilter = {
  institution_id: string[];
  account_id: string[];
  transaction_id: string[];
  import_id: string[];
};

type StatementChoices = { institutions: InstitutionDto[] };

/** A count of the table: a plain number. */
const countColumn = (id: 'created' | 'updated' | 'changed', header: string): Column<StatementRow> => ({
  id,
  header,
  kind: 'text',
  sortable: true,
  render: (row) => <span className="font-numeric">{row[id]}</span>,
  detail: (row) => <span className="font-numeric">{row[id]}</span>,
});

/** The account of an import: the one account of the file, or how many it has. */
const accountsOf = (row: StatementRow) => row.account ?? countOf(row.accounts, 'account');

const columns: Column<StatementRow>[] = [
  {
    id: 'imported_at',
    header: 'Imported',
    kind: 'text',
    sortable: true,
    render: (row) => <span className="font-numeric">{formatDateTime(row.imported_at)}</span>,
    detail: (row) => <span className="font-numeric">{formatDateTime(row.imported_at)}</span>,
  },
  { id: 'file_name', header: 'File Name', kind: 'longText', sortable: true },
  {
    id: 'institution',
    header: 'Institution',
    kind: 'text',
    sortable: true,
    sortBy: 'institution_name',
    value: (row) => row.institution_name,
  },
  { id: 'accounts', header: 'Accounts', kind: 'text', sortable: true, sortBy: 'accounts', value: accountsOf },
  { id: 'period_from', header: 'Period From', kind: 'date', sortable: true },
  { id: 'period_to', header: 'Period To', kind: 'date', sortable: true },
  countColumn('created', 'Created'),
  countColumn('updated', 'Updated'),
  countColumn('changed', 'Changed'),
];

/**
 * What Confirm Deletion says of the undo: the transactions deleted, and the values that go back or stay; a count of
 * values that is 0 is left out.
 */
function undoNote({ created, undone, kept, records }: UndoCounts): string {
  const parts = [
    `${countOf(created, 'transaction')} they created will be deleted`,
    ...(undone > 0 ? [`${countOf(undone, 'value')} they wrote will go back to what it was before`] : []),
    ...(kept > 0 ? [`${countOf(kept, 'value')} written again later will stay`] : []),
  ];
  const note =
    parts.length === 1 ? `${parts[0]}.` : `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}.`;
  // The records made of the transactions it deletes go with them.
  const also = alsoDeletes(records);
  return also ? `${note} ${also}` : note;
}

/** The description of the page (user-interface.md 5.20). */
const statementsConfig = (): DataPageConfig<
  StatementRow,
  StatementFilter,
  object,
  ListPage<StatementRow>,
  object,
  StatementChoices
> => ({
  title: 'Statements',
  recordName: 'statement',
  fileName: 'statements',
  list: (request) => window.api.statementImports.list(request as never),
  query: ({ institution_id, account_id, transaction_id, import_id }, scope) => ({
    ...(scope && scope.year !== 'all' ? { period: { from: `${scope.year}-01-01`, to: `${scope.year}-12-31` } } : {}),
    institution_id: institution_id.map(Number),
    ...(account_id.length > 0 ? { account_id: account_id.map(Number) } : {}),
    ...(transaction_id.length > 0 ? { transaction_id: transaction_id.map(Number) } : {}),
    ...(import_id.length > 0 ? { import_id: import_id.map(Number) } : {}),
  }),
  defaultSort: { column: 'imported_at', order: 'desc' },
  columns,
  choices: { institutions: () => window.api.institutions.choices() },
  filters: {
    defaults: { institution_id: [], account_id: [], transaction_id: [], import_id: [] },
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
    relations: (id) => window.api.statementImports.relations(id),
    relationFilters: {
      transactions: (id, _row, relation) => ({
        statement_import_id: [String(id)],
        operation: [(relation as { operation?: string }).operation],
      }),
    },
    extra: (row, { answer, written }) => <StatementAccounts row={row} answer={answer} onSaved={written} />,
  },
  deleteNote: async (selection) => undoNote(await window.api.statementImports.undoCounts(selection as never)),
  rowName: (row) => row.file_name,
  // A statement comes only from the import of a file on Transactions, and is never edited but for its periods.
  fields: [],
  // Nothing keeps an import: its errors are always empty, and no row of them is named.
  batchDelete: (selection) =>
    window.api.statementImports.batchDelete(selection as never) as Promise<Result<BatchDeleteResult<StatementRow>>>,
  export: (selection, exported) => window.api.statementImports.export(selection as never, exported as never),
});

export type StatementsPageProps = {
  /** The header's year and currency. */
  scope: DataScope;
  /** Called after every write, as the year list may have changed. */
  onWrite: () => void;
};

/** Statements → Statements (user-interface.md 5.20). */
export function StatementsPage({ scope, onWrite }: StatementsPageProps) {
  const config = useMemo(() => statementsConfig(), []);
  return <DataPage config={config} scope={scope} onWrite={onWrite} />;
}

/**
 * The accounts of a statement import in its details panel, each with its period, its counts, and Edit period. They
 * load with the panel and after every answer of the list.
 */
function StatementAccounts({ row, answer, onSaved }: { row: StatementRow; answer: unknown; onSaved: () => void }) {
  // Those of the import before stay while these load; until then Edit period opens nothing.
  const { data: details, loaded } = usePanelLoad(row.id, () => window.api.statementImports.get(row.id), [answer]);
  const [editing, setEditing] = useState<StatementImportDetails['statements'][number]>();
  const statements = details?.statements;
  return (
    <section aria-label="Accounts" className="flex flex-col gap-2 border-t border-border p-5">
      <h3 className="font-overline text-text-muted uppercase">Accounts</h3>
      <ul className="flex flex-col gap-3">
        {statements?.map((statement) => (
          <li key={statement.id} className="flex flex-col gap-1">
            <span data-part className="text-text">
              {statement.account}
            </span>
            <span data-part className="font-numeric font-caption text-text-muted">
              {`${formatDate(statement.period_from)} - ${formatDate(statement.period_to)}`}
            </span>
            <span data-part className="font-caption text-text-muted">
              {`${statement.created} created, ${statement.updated} updated, ${statement.changed} changed`}
            </span>
            <span>
              <Button variant="secondary" icon={CalendarRange} onClick={() => loaded && setEditing(statement)}>
                Edit period
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {editing && (
        <PeriodDialog
          statement={editing}
          onClose={(saved) => {
            setEditing(undefined);
            // The period of the import follows its statements: the rows load again, and the accounts with them.
            if (saved) onSaved();
          }}
        />
      )}
    </section>
  );
}

/** Edit Period: the period of one statement of an import. */
function PeriodDialog({
  statement,
  onClose,
}: {
  statement: StatementImportDetails['statements'][number];
  onClose: (saved: boolean) => void;
}) {
  const [from, setFrom] = useState(statement.period_from);
  const [to, setTo] = useState(statement.period_to);
  const { saving, message, save } = useSave(async () => {
    const result = await window.api.statementImports.updatePeriod(statement.id, { from, to });
    if (result.ok) {
      onClose(true);
      return null;
    }
    return { fields: {}, message: result.issues.map((issue) => issue.message).join('\n') };
  });
  return (
    <Dialog title="Edit Period" onClose={() => onClose(false)} busy={saving}>
      <DialogBody>
        <FormStack>
          {message && <MessageBox kind="error">{message}</MessageBox>}
          <p className="font-body text-text-muted">
            The period of the statement of <strong className="text-text">{statement.account}</strong>.
          </p>
          <FormRow>
            <DateField label="Statement From" required value={from} onChange={setFrom} disabled={saving} />
            <DateField label="Statement To" required value={to} onChange={setTo} disabled={saving} />
          </FormRow>
        </FormStack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={() => onClose(false)} disabled={saving}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" onClick={() => void save()} disabled={saving}>
          {saving ? 'Saving...' : 'Save'}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
