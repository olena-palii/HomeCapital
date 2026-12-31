import { useMemo, useState } from 'react';
import { CalendarRange } from 'lucide-react';
import type {
  AccountChoice,
  BatchDeleteResult,
  InstitutionDto,
  Result,
  StatementImportDetails,
  UndoCounts,
} from '@services';
import {
  Button,
  Checkbox,
  DateField,
  Dialog,
  DialogBody,
  DialogFooter,
  FormStack,
  MessageBox,
  SearchMultiSelect,
  ToggleGroup,
} from '../components/base';
import { FilterGroup, usePanelLoad, useSave } from '../components/data';
import type { Column } from '../components/data';
import { countOf, formatDate, formatDateTime } from '../format/formatters';
import { DataPage } from './data/DataPage';
import { alsoDeletes } from './transactions/links';
import type { DataPageConfig, DataScope, ListPage } from './data/useDataPage';
import { accountOption } from './accounts/accountOption';
import { institutionOption, institutionsByName } from './accounts/institutions';

type StatementRow = Awaited<ReturnType<typeof window.api.statementImports.list>>['items'][number];

type StatementFilter = {
  institution_id: string[];
  account_id: string[];
  transaction_id: string[];
  import_id: string[];
  empty: 'no' | 'yes';
  synced: 'no' | 'yes';
};

const noYesOptions = [
  { value: 'no', label: 'No' },
  { value: 'yes', label: 'Yes' },
];

type StatementChoices = { institutions: InstitutionDto[] };

const countColumn = (id: 'created' | 'updated' | 'changed', header: string): Column<StatementRow> => ({
  id,
  header,
  kind: 'text',
  sortable: true,
  render: (row) => <span className="font-numeric">{row[id]}</span>,
  detail: (row) => <span className="font-numeric">{row[id]}</span>,
});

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

function undoNote({ created, undone, kept, records }: UndoCounts): string {
  const parts = [
    `${countOf(created, 'transaction')} they created will be deleted`,
    ...(undone > 0 ? [`${countOf(undone, 'value')} they wrote will go back to what it was before`] : []),
    ...(kept > 0 ? [`${countOf(kept, 'value')} written again later will stay`] : []),
  ];
  const note =
    parts.length === 1 ? `${parts[0]}.` : `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}.`;
  const also = alsoDeletes(records);
  return also ? `${note} ${also}` : note;
}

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
  query: ({ institution_id, account_id, transaction_id, import_id, empty, synced }, scope) => ({
    ...(scope && scope.year !== 'all' ? { period: { from: `${scope.year}-01-01`, to: `${scope.year}-12-31` } } : {}),
    institution_id: institution_id.map(Number),
    ...(account_id.length > 0 ? { account_id: account_id.map(Number) } : {}),
    ...(transaction_id.length > 0 ? { transaction_id: transaction_id.map(Number) } : {}),
    ...(import_id.length > 0 ? { import_id: import_id.map(Number) } : {}),
    ...(empty === 'no' && import_id.length === 0 && transaction_id.length === 0 ? { empty: false } : {}),
    ...(synced === 'no' && import_id.length === 0 && transaction_id.length === 0 ? { synced: false } : {}),
  }),
  defaultSort: { column: 'imported_at', order: 'desc' },
  columns,
  choices: { institutions: () => window.api.institutions.choices() },
  filters: {
    defaults: { institution_id: [], account_id: [], transaction_id: [], import_id: [], empty: 'no', synced: 'no' },
    render: (value, onChange, { choices }) => (
      <>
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
        <FilterGroup title="Show Empty Statements" changed={value.empty === 'yes'}>
          <ToggleGroup
            type="single"
            value={value.empty}
            onChange={(empty) => onChange({ ...value, empty: empty as StatementFilter['empty'] })}
            options={noYesOptions}
          />
        </FilterGroup>
        <FilterGroup title="Show Bank Syncs" changed={value.synced === 'yes'}>
          <ToggleGroup
            type="single"
            value={value.synced}
            onChange={(synced) => onChange({ ...value, synced: synced as StatementFilter['synced'] })}
            options={noYesOptions}
          />
        </FilterGroup>
      </>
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
  fields: [],
  batchDelete: (selection) =>
    window.api.statementImports.batchDelete(selection as never) as Promise<Result<BatchDeleteResult<StatementRow>>>,
  export: (selection, exported) => window.api.statementImports.export(selection as never, exported as never),
});

export type StatementsPageProps = {
  scope: DataScope;
  onWrite: () => void;
};

export function StatementsPage({ scope, onWrite }: StatementsPageProps) {
  const config = useMemo(() => statementsConfig(), []);
  return <DataPage config={config} scope={scope} onWrite={onWrite} />;
}

function StatementAccounts({ row, answer, onSaved }: { row: StatementRow; answer: unknown; onSaved: () => void }) {
  const { data, loaded } = usePanelLoad(
    row.id,
    async () => {
      const [details, accounts] = await Promise.all([
        window.api.statementImports.get(row.id),
        window.api.accounts.choices(),
      ]);
      return { details, accounts };
    },
    [answer],
  );
  const [editing, setEditing] = useState(false);
  const details = data?.details;
  return (
    <section aria-label="Accounts" className="flex flex-col gap-2 border-t border-border p-5">
      <h3 className="font-overline text-text-muted uppercase">Accounts</h3>
      <ul className="flex flex-col gap-3">
        {details?.statements.map((statement) => (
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
          </li>
        ))}
      </ul>
      {details && row.origin !== 'fetched' && (
        <span>
          <Button variant="secondary" icon={CalendarRange} onClick={() => loaded && setEditing(true)}>
            Edit period and accounts
          </Button>
        </span>
      )}
      {editing && details && (
        <CoverageDialog
          details={details}
          accounts={data.accounts}
          onClose={(saved) => {
            setEditing(false);
            if (saved) onSaved();
          }}
        />
      )}
    </section>
  );
}

type CoverageLine = {
  account_id: number;
  label: string;
  closed: boolean;
  locked: boolean;
  covered: boolean;
  from: string;
  to: string;
};

function coverageLines(details: StatementImportDetails, accounts: AccountChoice[]): CoverageLine[] {
  const ofInstitution = accounts.filter((account) => account.institution_id === details.institution_id);
  const choices = new Map(ofInstitution.map((account) => [account.id, account]));
  const withoutInstitution = (account: AccountChoice) => accountOption(account, 'account').label;
  const stored = details.statements.map((statement) => {
    const account = choices.get(statement.account_id);
    return {
      account_id: statement.account_id,
      label: account ? withoutInstitution(account) : statement.account,
      closed: account?.status === 'closed',
      locked: statement.locked,
      covered: true,
      from: statement.period_from,
      to: statement.period_to,
    };
  });
  const storedIds = new Set(stored.map((line) => line.account_id));
  const others = ofInstitution
    .filter((account) => !storedIds.has(account.id))
    .map((account) => ({
      account_id: account.id,
      label: withoutInstitution(account),
      closed: account.status === 'closed',
      locked: false,
      covered: false,
      from: details.period_from,
      to: details.period_to,
    }));
  return [...stored, ...others];
}

const issueField = (accountId: number) => `accounts.${accountId}`;

function CoverageDialog({
  details,
  accounts,
  onClose,
}: {
  details: StatementImportDetails;
  accounts: AccountChoice[];
  onClose: (saved: boolean) => void;
}) {
  const [lines, setLines] = useState(() => coverageLines(details, accounts));
  const { saving, fieldErrors, message, save, clearError } = useSave(async () => {
    const covered = lines
      .filter((line) => line.covered)
      .map(({ account_id, from, to }) => ({ account_id, period_from: from, period_to: to }));
    const result = await window.api.statementImports.updateCoverage(details.id, covered);
    if (result.ok) {
      onClose(true);
      return null;
    }
    const shown = new Set(covered.map((account) => issueField(account.account_id)));
    const ofLines = result.issues.flatMap(({ field, message }) =>
      field !== undefined && shown.has(field) ? [[field, message] as const] : [],
    );
    const others = result.issues.filter(({ field }) => field === undefined || !shown.has(field));
    return {
      fields: Object.fromEntries(ofLines),
      message: others.length > 0 ? others.map((issue) => issue.message).join('\n') : null,
    };
  });
  const change = (accountId: number, changed: Partial<CoverageLine>) => {
    clearError(issueField(accountId));
    setLines(lines.map((line) => (line.account_id === accountId ? { ...line, ...changed } : line)));
  };
  return (
    <Dialog title="Edit Period and Accounts" size="wide" onClose={() => onClose(false)} busy={saving}>
      <DialogBody>
        <FormStack>
          {message && <MessageBox kind="error">{message}</MessageBox>}
          <p className="font-body text-text-muted">
            The accounts <strong className="text-text">{details.file_name}</strong> covers. Tick an account of the bank
            that had no transactions in the period. Accounts the file has rows of cannot be removed.
          </p>
          <div className="flex flex-col divide-y divide-border rounded-md border border-border">
            {lines.map((line) => {
              const error = fieldErrors[issueField(line.account_id)];
              return (
                <div
                  key={line.account_id}
                  role="group"
                  aria-label={line.label}
                  className="flex flex-col gap-1 px-3 py-2"
                >
                  <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
                    <Checkbox
                      label={line.closed ? `${line.label} (Closed)` : line.label}
                      checked={line.covered}
                      disabled={line.locked || saving}
                      onChange={(covered) => change(line.account_id, { covered })}
                    />
                    {line.covered && (
                      <div className="flex items-center gap-2">
                        <DateField
                          aria-label={`Statement From of ${line.label}`}
                          value={line.from}
                          onChange={(from) => change(line.account_id, { from })}
                          disabled={saving}
                        />
                        <span className="text-text-muted">-</span>
                        <DateField
                          aria-label={`Statement To of ${line.label}`}
                          value={line.to}
                          onChange={(to) => change(line.account_id, { to })}
                          disabled={saving}
                        />
                      </div>
                    )}
                  </div>
                  {error && <p className="font-caption text-danger-light">{error}</p>}
                </div>
              );
            })}
          </div>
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
