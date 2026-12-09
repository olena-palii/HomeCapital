import type { BalanceCheckRow } from '@services';
import type { Column } from '../../components/data';
import { KindIcon } from '../accounts/KindIcon';
import { CoverageBadge, DifferenceValue, RowAccount } from './check';

/** A row of the table: the row of the backend with the number the table knows it by. */
export type CheckRow = BalanceCheckRow & { id: number };

/** The columns of the table. */
export const checkColumns: Column<CheckRow>[] = [
  {
    id: 'institution',
    header: 'Institution',
    kind: 'text',
    sortable: true,
    sortBy: 'institution_name',
    value: (row) => row.institution_name,
    render: (row) => (
      <span className="inline-flex items-center gap-2">
        <KindIcon kind={row.institution_kind} />
        <span>{row.institution_name}</span>
      </span>
    ),
  },
  {
    id: 'account',
    header: 'Account',
    kind: 'text',
    sortable: true,
    sortBy: 'account_name',
    value: (row) => row.account_name,
    // Everything that names the account, so an exported file tells the accounts apart.
    exportColumns: [
      { id: 'account', header: 'Account Name' },
      { id: 'account_number', header: 'Account Number' },
    ],
    render: (row) => <RowAccount row={row} show="account" />,
  },
  { id: 'currency', header: 'Currency', shortHeader: 'Ccy', kind: 'text', sortable: true },
  { id: 'balance', header: 'Balance', kind: 'amount', sortable: true },
  { id: 'last_transaction', header: 'Last transaction', kind: 'date', sortable: true, hidden: true },
  { id: 'written', header: 'Written', kind: 'amount', sortable: true },
  { id: 'written_on', header: 'Written on', kind: 'date', sortable: true, hidden: true },
  { id: 'on_that_day', header: 'On that day', kind: 'amount', sortable: true },
  {
    id: 'difference',
    header: 'Difference',
    kind: 'amount',
    sortable: true,
    render: (row) => (row.difference === null ? null : <DifferenceValue difference={row.difference} />),
  },
  {
    id: 'coverage',
    header: 'Coverage',
    kind: 'status',
    sortable: true,
    render: (row) => <CoverageBadge coverage={row.coverage} />,
  },
];
