import { describe, it, expect } from 'vitest';
import type { DateRange } from '@services/core/periods';
import { addExchangeAccount, bothSides, checkSetup, statement, unwrap, YEAR_2025 } from './helpers';

/** The setup with the coverage of the accounts, as their rows tell it. */
function coverageSetup() {
  const setup = checkSetup();
  /** The coverage of the first row of an account, in 2025 unless told otherwise; all years without a period. */
  const coverage = (accountId: number, period: DateRange | undefined = YEAR_2025) =>
    setup.rows({ period, account_id: [accountId] })[0].coverage;
  const allYears = (accountId: number) => setup.rows({ account_id: [accountId] })[0].coverage;
  const cover = (accountId: number, from: string, to: string) => statement(setup.services, accountId, from, to);
  return { ...setup, coverage, allYears, cover };
}

describe('BalanceCheckService coverage', () => {
  it('an account whose statements cover every day of the year is Covered', () => {
    const { black, coverage, cover } = coverageSetup();
    cover(black.id, '2025-01-01', '2025-12-31');
    expect(coverage(black.id)).toBe('covered');
  });

  it('a month without operations inside the period of a statement is covered', () => {
    const { black, start, coverage, cover } = coverageSetup();
    start(black.id, '2025-01-01', 0);
    // The only operation is on January 1.
    cover(black.id, '2025-01-01', '2025-12-31');
    expect(coverage(black.id)).toBe('covered');
  });

  it('an account with a statement over a part of the year is Partly', () => {
    const { black, start, coverage, cover } = coverageSetup();
    start(black.id, '2025-01-01', 0);
    cover(black.id, '2025-03-01', '2025-12-31');
    expect(coverage(black.id)).toBe('partly');
  });

  it('an account without a statement in the year is None', () => {
    const { black, wallet, start, coverage, cover } = coverageSetup();
    start(black.id, '2025-01-01', 0);
    start(wallet.id, '2024-01-01', 0);
    cover(wallet.id, '2024-01-01', '2024-12-31');
    expect(coverage(black.id)).toBe('none');
    expect(coverage(wallet.id)).toBe('none');
  });

  it('two statements whose periods meet or overlap cover the days of both', () => {
    const { black, wallet, coverage, cover } = coverageSetup();
    cover(black.id, '2025-01-01', '2025-06-30');
    cover(black.id, '2025-07-01', '2025-12-31');
    cover(wallet.id, '2025-01-01', '2025-08-31');
    cover(wallet.id, '2025-06-01', '2025-12-31');
    expect(coverage(black.id)).toBe('covered');
    expect(coverage(wallet.id)).toBe('covered');
  });

  it('the coverage is of the account: every currency row of it has the same', () => {
    const { rows, black, start, cover } = coverageSetup();
    start(black.id, '2025-01-01', 0, 'USD');
    cover(black.id, '2025-01-01', '2025-06-30');
    expect(rows({ period: YEAR_2025 }).map((row) => [row.currency, row.coverage])).toEqual([
      ['EUR', 'partly'],
      ['USD', 'partly'],
    ]);
  });

  it('the days checked end on the last day: a current year is checked up to today', () => {
    const { black, coverage, cover } = coverageSetup();
    cover(black.id, '2026-01-01', '2026-03-15');
    expect(coverage(black.id, { from: '2026-01-01', to: '2026-12-31' })).toBe('covered');
  });

  it('an account that starts in the year is checked from the date of its earliest start balance', () => {
    const { black, wallet, start, coverage, cover } = coverageSetup();
    start(black.id, '2025-04-01', 0);
    start(black.id, '2025-06-01', 0, 'USD');
    cover(black.id, '2025-04-01', '2025-12-31');
    start(wallet.id, '2025-04-01', 0);
    cover(wallet.id, '2025-05-01', '2025-12-31');
    expect(coverage(black.id)).toBe('covered');
    expect(coverage(wallet.id)).toBe('partly');
  });

  it('an account without a start balance that starts in the year is checked from the first day of its first statement', () => {
    const { black, coverage, cover } = coverageSetup();
    cover(black.id, '2025-05-01', '2025-12-31');
    expect(coverage(black.id)).toBe('covered');
  });

  it('without a period the days checked run from the start of the account, and from its first transaction without a start', () => {
    const { services, black, wallet, account, start, written, allYears, cover } = coverageSetup();
    start(black.id, '2024-01-01', 0);
    cover(black.id, '2024-01-01', '2026-03-15');
    expect(allYears(black.id)).toBe('covered');
    cover(wallet.id, '2025-05-01', '2026-03-14');
    expect(allYears(wallet.id)).toBe('partly');
    // A transaction of an own file has no statement.
    const own = account({ name: 'Own' });
    expect(
      services.transactions.import([
        ['date', 'institution', 'account', 'original_amount', 'original_currency'],
        ['2025-05-01', 'Monobank', 'Own', '10', 'EUR'],
      ]),
    ).toMatchObject({ imported: 1 });
    expect(allYears(own.id)).toBe('none');
    const noted = account({ name: 'Noted' });
    written(noted.id, '2025-05-01', 1);
    expect(allYears(noted.id)).toBeNull();
  });

  it('a closed account is checked up to the last day of its last statement', () => {
    const { services, black, coverage, cover } = coverageSetup();
    cover(black.id, '2025-01-01', '2025-03-31');
    cover(black.id, '2025-04-01', '2025-06-30');
    expect(coverage(black.id)).toBe('partly');
    unwrap(services.accounts.update(black.id, { status: 'closed' }));
    expect(coverage(black.id)).toBe('covered');
  });

  it('an account that starts after the last day has no coverage', () => {
    const { black, start, written, coverage } = coverageSetup();
    written(black.id, '2025-05-01', 1);
    start(black.id, '2026-01-01', 0);
    expect(coverage(black.id)).toBeNull();
  });

  it('a closed account without a statement has no coverage', () => {
    const { services, black, start, coverage } = coverageSetup();
    start(black.id, '2025-01-01', 0);
    unwrap(services.accounts.update(black.id, { status: 'closed' }));
    expect(coverage(black.id)).toBeNull();
  });

  it('a statement of another account does not cover', () => {
    const { black, wallet, start, coverage, cover } = coverageSetup();
    start(black.id, '2025-01-01', 0);
    cover(wallet.id, '2025-01-01', '2025-12-31');
    expect(coverage(black.id)).toBe('none');
  });

  it('a bank statement that wrote other sides on an account of an exchange does not cover it: the account is None', () => {
    const { services, black, coverage, allYears } = coverageSetup();
    const spot = addExchangeAccount(services);
    bothSides(services, black.id, spot.id, '2025-01-01', '2025-03-31');
    expect([coverage(spot.id), allYears(spot.id)]).toEqual(['none', 'none']);
    expect(coverage(black.id)).toBe('partly');
  });

  it('own statements of the exchange cover it, whatever bank statements wrote on it', () => {
    const { services, black, coverage, cover } = coverageSetup();
    const spot = addExchangeAccount(services);
    bothSides(services, black.id, spot.id, '2025-01-01', '2025-03-31');
    cover(spot.id, '2025-01-01', '2025-12-31');
    expect(coverage(spot.id)).toBe('covered');
  });

  it('the first day of a bank statement is not the start of the account of the other side, and its last day does not end the check of a closed one', () => {
    const { services, rows, black, coverage, cover } = coverageSetup();
    const spot = addExchangeAccount(services);
    bothSides(services, black.id, spot.id, '2025-02-01', '2025-12-31');
    cover(spot.id, '2025-05-01', '2025-06-30');
    // The account starts with its own statement, on May 1, and its days after June are a gap.
    expect(coverage(spot.id)).toBe('partly');
    unwrap(services.accounts.update(spot.id, { status: 'closed' }));
    expect(coverage(spot.id)).toBe('covered');
    expect(rows({ period: YEAR_2025, coverage: ['covered'] }).map((row) => row.account_id)).toContain(spot.id);
  });

  it('an undone import no longer covers', () => {
    const { services, black, start, coverage, cover } = coverageSetup();
    start(black.id, '2025-01-01', 0);
    const importId = cover(black.id, '2025-01-01', '2025-12-31');
    unwrap(services.statementImports.batchDelete([importId]));
    expect(coverage(black.id)).toBe('none');
  });

  it('a changed period of a statement changes the coverage', () => {
    const { services, black, start, coverage, cover } = coverageSetup();
    start(black.id, '2025-01-01', 0);
    const importId = cover(black.id, '2025-01-01', '2025-12-31');
    const [stored] = services.statementImports.get(importId)!.statements;
    unwrap(services.statementImports.updatePeriod(stored.id, { from: '2025-01-01', to: '2025-06-30' }));
    expect(coverage(black.id)).toBe('partly');
  });

  it('sorts by the degree of coverage: none, partly, then covered', () => {
    const setup = checkSetup();
    const { services, black, wallet, start } = setup;
    const third = setup.account({ name: 'Third', currency: 'EUR' });
    for (const account of [black, wallet, third]) start(account.id, '2025-01-01', 0);
    statement(services, black.id, '2025-01-01', '2025-12-31');
    statement(services, wallet.id, '2025-03-01', '2025-12-31');
    const coverages = (sortOrder: 'asc' | 'desc') =>
      setup
        .rows({ period: YEAR_2025, sortBy: 'coverage', sortOrder })
        .map((row) => row.coverage)
        .filter((value) => value !== null);

    expect(coverages('asc')).toEqual(['none', 'partly', 'covered']);
    expect(coverages('desc')).toEqual(['covered', 'partly', 'none']);
  });
});
