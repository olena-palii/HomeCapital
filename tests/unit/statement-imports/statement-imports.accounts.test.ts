import { describe, it, expect } from 'vitest';
import { checkSetup, unwrap, YEAR_2025 } from '../balance-checks/helpers';
import { coveredAccounts } from './helpers';

const HEADER = ['date', 'original_amount', 'original_currency'];
const YEAR = { period_from: '2025-01-01', period_to: '2025-12-31' };

function coverageSetup() {
  const setup = checkSetup();
  const { services, black, start } = setup;
  const second = setup.account({ name: 'Savings', currency: 'EUR' });
  start(second.id, '2025-01-01', 0);
  const importRows = (rows: string[][], options: { fetched?: boolean } = {}) =>
    unwrap(
      services.transactions.importStatement(
        [
          {
            name: 'Transactions',
            rows: [HEADER, ...rows],
            columns: Object.fromEntries(HEADER.map((key) => [key, key])),
          },
        ],
        {
          institution_id: setup.bank.id,
          account_id: black.id,
          file_name: '2025.csv',
          period: { from: '2025-01-01', to: '2025-12-31' },
          ...options,
        },
      ),
    ).statement_import_id!;
  const coverage = (accountId: number) =>
    setup.rows({ period: YEAR_2025, account_id: [accountId] }).map((row) => row.coverage)[0];
  const update = (importId: number, accounts: Parameters<typeof services.statementImports.updateCoverage>[1]) =>
    services.statementImports.updateCoverage(importId, accounts);
  const locks = (importId: number) =>
    services.statementImports.get(importId)!.statements.map(({ account_id, locked }) => [account_id, locked]);
  const issuesOf = (result: ReturnType<typeof update>) => (result.ok ? 'ok' : result.issues);
  return { ...setup, second, importRows, coverage, update, locks, issuesOf };
}

const ONE_ROW = [['2025-03-10', '5', 'EUR']];

describe('StatementImportService.updateCoverage: the accounts of a statement', () => {
  it('an account of the same institution added to a statement is covered, and removed again it is not', () => {
    const { services, black, second, importRows, coverage, update, locks } = coverageSetup();
    const importId = importRows(ONE_ROW);
    expect([coverage(black.id), coverage(second.id)]).toEqual(['covered', 'none']);

    unwrap(update(importId, [...coveredAccounts(services, importId), { account_id: second.id, ...YEAR }]));
    expect([coverage(black.id), coverage(second.id)]).toEqual(['covered', 'covered']);
    expect(locks(importId)).toEqual([
      [black.id, true],
      [second.id, false],
    ]);

    unwrap(update(importId, [{ account_id: black.id, ...YEAR }]));
    expect([coverage(black.id), coverage(second.id)]).toEqual(['covered', 'none']);
  });

  it('an added account keeps a period of its own', () => {
    const { services, second, importRows, coverage, update } = coverageSetup();
    const importId = importRows(ONE_ROW);
    const added = { account_id: second.id, period_from: '2025-01-01', period_to: '2025-06-30' };
    unwrap(update(importId, [...coveredAccounts(services, importId), added]));
    expect(coverage(second.id)).toBe('partly');
    unwrap(update(importId, [coveredAccounts(services, importId)[0], { ...added, ...YEAR }]));
    expect(coverage(second.id)).toBe('covered');
  });

  it('an account the file has rows of cannot be removed, also when they were all duplicates', () => {
    const { services, black, second, importRows, update, locks, issuesOf } = coverageSetup();
    importRows(ONE_ROW);
    const again = importRows(ONE_ROW);
    expect(services.statementImports.get(again)!.created).toBe(0);
    expect(locks(again)).toEqual([[black.id, true]]);
    expect(issuesOf(update(again, [{ account_id: second.id, ...YEAR }]))).toEqual([
      { field: `accounts.${black.id}`, message: 'An account the file has rows of cannot be removed' },
    ]);
    expect(coveredAccounts(services, again)).toEqual([{ account_id: black.id, ...YEAR }]);
  });

  it('the account of a statement without transactions can be replaced, but one account has to stay', () => {
    const { services, black, second, importRows, update, locks, issuesOf } = coverageSetup();
    const importId = importRows([]);
    expect(locks(importId)).toEqual([[black.id, false]]);
    expect(issuesOf(update(importId, []))).toEqual([{ message: 'A statement covers at least one account' }]);
    unwrap(update(importId, [{ account_id: second.id, ...YEAR }]));
    expect(coveredAccounts(services, importId)).toEqual([{ account_id: second.id, ...YEAR }]);
  });

  it('an account of another institution, an unknown one, and one given twice are refused, and nothing changes', () => {
    const { services, wallet, second, importRows, update, issuesOf } = coverageSetup();
    const importId = importRows(ONE_ROW);
    const stored = coveredAccounts(services, importId);
    const other = 'Account must be of the institution of the statement';
    const twice = { account_id: second.id, ...YEAR };
    expect(issuesOf(update(importId, [...stored, { account_id: wallet.id, ...YEAR }]))).toEqual([
      { field: `accounts.${wallet.id}`, message: other },
    ]);
    expect(issuesOf(update(importId, [...stored, { account_id: 9999, ...YEAR }]))).toEqual([
      { field: 'accounts.9999', message: other },
    ]);
    expect(issuesOf(update(importId, [...stored, twice, twice]))).toEqual([
      { field: `accounts.${second.id}`, message: 'An account can be given once' },
    ]);
    expect(coveredAccounts(services, importId)).toEqual(stored);
  });

  it('one wrong period among several changes nothing and names its account', () => {
    const { services, second, importRows, update, issuesOf } = coverageSetup();
    const importId = importRows(ONE_ROW);
    const [stored] = coveredAccounts(services, importId);
    const reversed = { account_id: second.id, period_from: '2025-12-31', period_to: '2025-01-01' };
    expect(issuesOf(update(importId, [{ ...stored, period_to: '2025-11-30' }, reversed]))).toEqual([
      { field: `accounts.${second.id}`, message: 'Statement To must not be before Statement From' },
    ]);
    expect(coveredAccounts(services, importId)).toEqual([stored]);
  });

  it('the accounts of a bank sync cannot be changed', () => {
    const { services, second, importRows, update, issuesOf } = coverageSetup();
    const importId = importRows(ONE_ROW, { fetched: true });
    expect(
      issuesOf(update(importId, [...coveredAccounts(services, importId), { account_id: second.id, ...YEAR }])),
    ).toEqual([{ message: 'The period and accounts of a bank sync cannot be changed' }]);
  });

  it('deleting the statement takes the coverage of its added accounts too', () => {
    const { services, black, second, start, importRows, coverage, update } = coverageSetup();
    start(black.id, '2025-01-01', 0);
    const importId = importRows(ONE_ROW);
    unwrap(update(importId, [...coveredAccounts(services, importId), { account_id: second.id, ...YEAR }]));
    unwrap(services.statementImports.batchDelete([importId]));
    expect([coverage(black.id), coverage(second.id)]).toEqual(['none', 'none']);
  });
});
