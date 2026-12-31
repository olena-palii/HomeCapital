import { describe, it, expect } from 'vitest';
import { checkSetup, statement, unwrap, YEAR_2025 } from './helpers';
import { updatePeriod } from '../statement-imports/helpers';

const HEADER = ['date', 'original_amount', 'original_currency'];

function emptySetup() {
  const setup = checkSetup();
  const { services, black } = setup;
  const importRows = (rows: string[][], options: { account_id?: number; period?: { from?: string; to?: string } }) =>
    services.transactions.importStatement(
      [{ name: 'Transactions', rows: [HEADER, ...rows], columns: Object.fromEntries(HEADER.map((key) => [key, key])) }],
      { institution_id: setup.bank.id, file_name: 'second-half.csv', ...options },
    );
  const details = () => unwrap(setup.checks.details(black.id, 'EUR', YEAR_2025));
  statement(services, black.id, '2025-01-01', '2025-06-30');
  return { ...setup, importRows, details };
}

const SECOND_HALF = { from: '2025-07-01', to: '2025-12-31' };

describe('BalanceCheckService: an imported statement without transactions', () => {
  it('covers its period: the account goes from Partly to Covered with no gap, and no transaction is added', () => {
    const { services, checks, black, importRows, details } = emptySetup();
    expect(details().coverage).toBe('partly');
    const transactionsBefore = services.transactions.list().total;

    const result = unwrap(importRows([], { account_id: black.id, period: SECOND_HALF }));

    expect([result.imported, result.failed, services.transactions.list().total]).toEqual([0, 0, transactionsBefore]);
    expect(details().coverage).toBe('covered');
    expect(details().stretches.map(({ from, to, covered }) => [from, to, covered])).toEqual([
      ['2025-01-01', '2025-12-31', true],
    ]);
    expect(checks.gaps(YEAR_2025).filter((each) => each.account_id === black.id)).toEqual([]);
  });

  it('a file whose rows all failed covers nothing', () => {
    const { black, importRows, details } = emptySetup();
    const result = unwrap(importRows([['nonsense', 'x', 'EUR']], { account_id: black.id, period: SECOND_HALF }));
    expect([result.failed, result.statement_import_id]).toEqual([1, null]);
    expect(details().coverage).toBe('partly');
  });

  it('a file whose rows were all duplicates covers its period', () => {
    const { black, importRows, details } = emptySetup();
    const rows = [['2025-07-01', '5', 'EUR']];
    unwrap(importRows(rows, { account_id: black.id }));
    const again = unwrap(importRows(rows, { account_id: black.id, period: SECOND_HALF }));
    expect([again.imported, again.duplicates]).toEqual([0, 1]);
    expect(details().coverage).toBe('covered');
  });

  it('without a whole period or an account the import is refused and nothing is stored', () => {
    const { services, black, importRows } = emptySetup();
    const stored = services.statementImports.list().total;
    const issuesOf = (options: Parameters<typeof importRows>[1]) => {
      const result = importRows([], options);
      return result.ok ? 'ok' : result.issues;
    };
    const periodRequired = [
      { field: 'period', message: 'Statement From and Statement To are required for a statement without transactions' },
    ];
    expect(issuesOf({ account_id: black.id })).toEqual(periodRequired);
    expect(issuesOf({ account_id: black.id, period: { from: '2025-07-01' } })).toEqual(periodRequired);
    expect(issuesOf({ period: SECOND_HALF })).toEqual([{ field: 'account_id', message: 'Account is required' }]);
    expect(services.statementImports.list().total).toBe(stored);
  });

  it('is left out of the list of statements unless empty ones are asked for, its period can be changed, and deleting it brings the gap back', () => {
    const { services, black, importRows, details } = emptySetup();
    const { statement_import_id: id } = unwrap(importRows([], { account_id: black.id, period: SECOND_HALF }));
    const listed = (options: object) => services.statementImports.list(options).items.map((item) => item.id);
    expect(id).not.toBeNull();
    expect(listed({ empty: false })).not.toContain(id);
    expect(listed({})).toContain(id);
    const [stored] = services.statements.statementsOf(id!);
    unwrap(updatePeriod(services, stored.id, { from: '2025-08-01', to: '2025-12-31' }));
    expect(details().coverage).toBe('partly');
    unwrap(updatePeriod(services, stored.id, SECOND_HALF));
    expect(details().coverage).toBe('covered');
    unwrap(services.statementImports.batchDelete([id!]));
    expect(details().coverage).toBe('partly');
  });
});
