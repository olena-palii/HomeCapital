import { useState } from 'react';
import type { BalanceCheckDetails, BalanceCheckStretch } from '@services';
import { Button } from '../../components/base';
import { DataTable } from '../../components/data';
import { AddWrittenBalanceDialog } from '../../pages/balances/AddWrittenBalanceDialog';
import { BalanceCheckDetailsPanel } from '../../pages/balances/BalanceCheckDetailsPanel';
import { CoverageGapMark } from '../../pages/balances/CoverageGapMark';
import { checkColumns } from '../../pages/balances/columns';
import type { CheckRow } from '../../pages/balances/columns';
import { Example, Section } from '../chrome';

const ignore = () => {};

/** A row of the sample data: an active account of a bank in UAH, with a written balance and a difference. */
const row = (id: number, fields: Partial<CheckRow> = {}): CheckRow => ({
  id,
  account_id: id,
  account_name: 'Black',
  account_number: '4441114400004421',
  iban: null,
  account_currency: 'UAH',
  account_status: 'active',
  institution_id: id,
  institution_name: 'Monobank',
  institution_kind: 'bank',
  currency: 'UAH',
  balance: 47350,
  last_transaction: '2026-12-28',
  written: 47000,
  written_on: '2026-12-20',
  on_that_day: 47150,
  difference: 150,
  coverage: 'covered',
  ...fields,
});

const unwritten = { written: null, written_on: null, on_that_day: null, difference: null };

const sampleRows: CheckRow[] = [
  row(1),
  row(2, {
    institution_name: 'Revolut',
    account_name: 'Main',
    account_number: null,
    iban: 'LT603250012345678901',
    account_currency: null,
    currency: 'EUR',
    balance: 1250,
    last_transaction: '2026-12-30',
    written: 1250,
    written_on: '2026-12-31',
    on_that_day: 1250,
    difference: 0,
    coverage: 'partly',
  }),
  row(3, {
    institution_name: 'Cash',
    institution_kind: 'cash',
    account_name: 'Wallet',
    account_number: null,
    balance: 2100,
    last_transaction: '2026-12-15',
    written: 2150,
    written_on: '2026-12-31',
    on_that_day: 2100,
    difference: -50,
    coverage: 'none',
  }),
  row(4, {
    institution_name: 'PrivatBank',
    account_name: 'Old Card',
    account_status: 'closed',
    balance: 0,
    last_transaction: null,
    coverage: null,
    ...unwritten,
  }),
];

const file = (id: number, file_name: string) => ({ id, file_name });

const stretch = (from: string, to: string, ...imports: BalanceCheckStretch['imports']): BalanceCheckStretch => ({
  from,
  to,
  covered: imports.length > 0,
  imports,
});

const details: Record<'covered' | 'gaps' | 'none' | 'empty', BalanceCheckDetails> = {
  covered: {
    coverage: 'covered',
    stretches: [stretch('2026-01-01', '2026-12-31', file(10, 'mono-h1.csv'), file(18, 'mono-h2.csv'))],
    written: [
      { id: 1, date: '2026-12-20', amount: 47000, description: 'Banking app', on_that_day: 47150, difference: 150 },
      { id: 2, date: '2026-01-01', amount: 10000, description: 'Opening check', on_that_day: 10000, difference: 0 },
    ],
  },
  gaps: {
    coverage: 'partly',
    stretches: [
      stretch('2026-01-01', '2026-03-31', file(21, 'revolut-q1.csv')),
      stretch('2026-04-01', '2026-04-14'),
      stretch('2026-04-15', '2026-09-30', file(24, 'revolut-apr-jun.csv'), file(25, 'revolut-jul-sep.csv')),
      stretch('2026-10-01', '2026-12-31'),
    ],
    written: [
      { id: 3, date: '2026-11-30', amount: 2000, description: 'Main jar', on_that_day: 3420.5, difference: 0 },
      { id: 4, date: '2026-11-30', amount: 1420.5, description: 'Reserve jar', on_that_day: 3420.5, difference: null },
    ],
  },
  none: { coverage: 'none', stretches: [stretch('2026-01-01', '2026-12-31')], written: [] },
  empty: { coverage: null, stretches: [], written: [] },
};

/** Five gaps of an account, for the warning of the page Accounts. */
const sampleGaps = ['02', '04', '06', '08', '10'].map((month) => ({
  from: `2026-${month}-01`,
  to: `2026-${month}-28`,
}));

/** A details panel kept inside its example. */
function Panel({ shown, values, year }: { shown: CheckRow; values: BalanceCheckDetails; year?: number }) {
  return (
    <div className="relative h-140 transform-gpu overflow-hidden rounded-lg border border-border">
      <BalanceCheckDetailsPanel
        row={shown}
        details={values}
        year={year}
        onAddWritten={ignore}
        onDeleteWritten={ignore}
        onOpenImports={ignore}
        onClose={ignore}
      />
    </div>
  );
}

function Table({
  rows,
  ...state
}: {
  rows: CheckRow[];
  loading?: boolean;
  error?: boolean;
  onClearFilters?: () => void;
}) {
  return (
    <DataTable<CheckRow>
      label="Balance Check"
      columns={checkColumns}
      rows={rows}
      total={rows.length}
      onSortChange={ignore}
      onRowClick={ignore}
      {...state}
    />
  );
}

/** Gallery page of Balance Check: the table, the details of a row, and Add Written Balance in their states. */
export function BalanceCheckPage() {
  const [adding, setAdding] = useState(false);
  return (
    <div className="flex w-full flex-col gap-10">
      <Section title="Table" className="flex-col items-stretch gap-6">
        <Example title="Rows">
          <Table rows={sampleRows} />
        </Example>
        <Example title="No rows">
          <Table rows={[]} />
        </Example>
        <Example title="No matching rows">
          <Table rows={[]} onClearFilters={ignore} />
        </Example>
        <Example title="Loading">
          <Table rows={sampleRows.slice(0, 3)} loading />
        </Example>
        <Example title="Load error">
          <Table rows={[]} error />
        </Example>
      </Section>

      <Section title="Details" className="flex-col items-stretch gap-6">
        <Example title="Covered, with written balances">
          <Panel shown={sampleRows[0]} values={details.covered} year={2026} />
        </Example>
        <Example title="Partly covered, with written balances of one date">
          <Panel shown={sampleRows[1]} values={details.gaps} year={2026} />
        </Example>
        <Example title="Not covered, no written balances, all years">
          <Panel shown={sampleRows[2]} values={details.none} />
        </Example>
        <Example title="No days to check">
          <Panel shown={sampleRows[3]} values={details.empty} year={2026} />
        </Example>
      </Section>

      <Section title="Warning on Accounts">
        <Example title="One gap">
          <CoverageGapMark gaps={sampleGaps.slice(0, 1)} withYear={false} onOpen={ignore} />
        </Example>
        <Example title="Five gaps, all years">
          <CoverageGapMark gaps={sampleGaps} withYear onOpen={ignore} />
        </Example>
        <Example title="No row in Balance Check">
          <CoverageGapMark gaps={sampleGaps.slice(0, 1)} withYear={false} />
        </Example>
      </Section>

      <Section title="Add Written Balance">
        <Button variant="secondary" onClick={() => setAdding(true)}>
          Open Add Written Balance
        </Button>
        {adding && (
          <AddWrittenBalanceDialog
            row={sampleRows[0]}
            date="2026-12-31"
            onSave={() =>
              Promise.resolve({ fields: { original_amount: 'Original amount is required' }, message: null })
            }
            onClose={() => setAdding(false)}
          />
        )}
      </Section>
    </div>
  );
}
