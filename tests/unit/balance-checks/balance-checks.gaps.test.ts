import { describe, it, expect } from 'vitest';
import type { DateRange } from '@services/core/periods';
import { addExchangeAccount, bothSides, checkSetup, statement, unwrap, YEAR_2025 } from './helpers';

/** The current year of the header: up to the end of the year, with today inside it. */
const YEAR_2026 = { from: '2026-01-01', to: '2026-12-31' };

/** The setup with the gaps the page Accounts warns about. */
function gapsSetup(now?: Date) {
  const setup = checkSetup(now);
  /** The gaps of an account as `from - to`, in 2025 unless told otherwise; none when it is not in the answer. */
  const gaps = (accountId: number, period: DateRange | 'all' = YEAR_2025) =>
    setup.checks
      .gaps(period === 'all' ? undefined : period)
      .find((item) => item.account_id === accountId)
      ?.gaps.map(({ from, to }) => `${from} - ${to}`);
  const cover = (accountId: number, from: string, to: string) => statement(setup.services, accountId, from, to);
  return { ...setup, gaps, cover };
}

describe('BalanceCheckService gaps', () => {
  it('an account with a month of the year that no statement covers has that month as its gap', () => {
    const { black, gaps, cover } = gapsSetup();
    cover(black.id, '2025-01-01', '2025-03-31');
    cover(black.id, '2025-05-01', '2025-12-31');
    expect(gaps(black.id)).toEqual(['2025-04-01 - 2025-04-30']);
  });

  it('an account whose statements cover the whole year is not in the answer', () => {
    const { black, gaps, cover } = gapsSetup();
    cover(black.id, '2025-01-01', '2025-12-31');
    expect(gaps(black.id)).toBeUndefined();
  });

  it('several gaps of an account come oldest first', () => {
    const { black, gaps, cover } = gapsSetup();
    cover(black.id, '2025-08-01', '2025-10-31');
    cover(black.id, '2025-01-01', '2025-03-31');
    expect(gaps(black.id)).toEqual(['2025-04-01 - 2025-07-31', '2025-11-01 - 2025-12-31']);
  });

  it('the current year is checked up to the end of the previous month', () => {
    const { black, account, gaps, cover } = gapsSetup();
    const behind = account({ name: 'Behind' });
    cover(black.id, '2026-01-01', '2026-02-28');
    cover(behind.id, '2026-01-01', '2026-01-31');
    expect(gaps(black.id, YEAR_2026)).toBeUndefined();
    expect(gaps(behind.id, YEAR_2026)).toEqual(['2026-02-01 - 2026-02-28']);
  });

  it('in January the current year has no day to check, and the year before is checked whole', () => {
    const { black, gaps, cover } = gapsSetup(new Date(2026, 0, 20, 12));
    cover(black.id, '2025-01-01', '2025-11-30');
    expect(gaps(black.id, YEAR_2026)).toBeUndefined();
    expect(gaps(black.id)).toEqual(['2025-12-01 - 2025-12-31']);
  });

  it('a bank account without statements has the whole period as its gap, and so has an account of an exchange that only a bank statement wrote on', () => {
    const { services, black, account, gaps } = gapsSetup();
    const empty = account({ name: 'Empty' });
    const spot = addExchangeAccount(services);
    bothSides(services, black.id, spot.id, '2025-01-01', '2025-03-31');
    expect(gaps(empty.id)).toEqual(['2025-01-01 - 2025-12-31']);
    expect(gaps(spot.id)).toEqual(['2025-01-01 - 2025-12-31']);
  });

  it('an account of Cash without a statement of its own has no gap, and one with a statement has the days after it', () => {
    const { services, black, wallet, start, gaps, cover } = gapsSetup();
    start(wallet.id, '2025-01-01', 0);
    bothSides(services, black.id, wallet.id, '2025-01-01', '2025-03-31');
    expect(gaps(wallet.id)).toBeUndefined();
    cover(wallet.id, '2025-01-01', '2025-03-31');
    expect(gaps(wallet.id)).toEqual(['2025-04-01 - 2025-12-31']);
    // Its statement is of the year before.
    expect(gaps(wallet.id, YEAR_2026)).toEqual(['2026-01-01 - 2026-02-28']);
  });

  it('a closed account has a gap only before the last day of its last statement', () => {
    const { services, black, account, gaps, cover } = gapsSetup();
    const unused = account({ name: 'Unused', status: 'closed' });
    cover(black.id, '2025-01-01', '2025-02-28');
    cover(black.id, '2025-04-01', '2025-06-30');
    unwrap(services.accounts.update(black.id, { status: 'closed' }));
    expect(gaps(black.id)).toEqual(['2025-03-01 - 2025-03-31']);
    expect(gaps(unused.id)).toBeUndefined();
  });

  it('without a period the days run from the start of each account to the end of the previous month', () => {
    const { black, account, gaps, cover } = gapsSetup();
    const empty = account({ name: 'Empty' });
    cover(black.id, '2024-05-01', '2025-12-31');
    expect(gaps(black.id, 'all')).toEqual(['2026-01-01 - 2026-02-28']);
    expect(gaps(empty.id, 'all')).toBeUndefined();
  });

  it('tells whether Balance Check has a row of the account: a start balance, a transaction, or a written balance up to its last day', () => {
    const { checks, rows, account, start, transaction, written } = gapsSetup();
    account({ name: 'Empty' });
    start(account({ name: 'Started' }).id, '2025-01-01', 0);
    // Balance Check counts up to today, so an operation of this month gives the account a row.
    transaction(account({ name: 'New' }).id, '2026-03-10', 5);
    written(account({ name: 'Noted' }).id, '2025-05-01', 1);
    for (const period of [YEAR_2025, YEAR_2026]) {
      const withRow = new Set(rows({ period }).map((row) => row.account_id));
      const told = checks.gaps(period);
      expect(told.length).toBeGreaterThan(1);
      expect(told.map((item) => item.in_balance_check)).toEqual(told.map((item) => withRow.has(item.account_id)));
      expect(told.some((item) => item.in_balance_check)).toBe(true);
      expect(told.some((item) => !item.in_balance_check)).toBe(true);
    }
  });
});
