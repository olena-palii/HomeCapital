import { describe, it, expect } from 'vitest';
import { addExchangeAccount, bothSides, checkSetup, statement, unwrap, YEAR_2025 } from './helpers';

/** The setup with the details of a row, in 2025 and EUR. */
function detailsSetup() {
  const setup = checkSetup();
  const details = (accountId: number, currency = 'EUR') => unwrap(setup.checks.details(accountId, currency, YEAR_2025));
  const cover = (accountId: number, from: string, to: string, fileName?: string) =>
    statement(setup.services, accountId, from, to, fileName);
  return { ...setup, details, cover };
}

describe('BalanceCheckService.details', () => {
  it('the stretches are the days checked, oldest first, covered and gaps in turn', () => {
    const { black, start, details, cover } = detailsSetup();
    start(black.id, '2025-01-01', 0);
    cover(black.id, '2025-04-15', '2025-09-30');
    cover(black.id, '2025-01-01', '2025-03-31');
    const { coverage, stretches } = details(black.id);
    expect(coverage).toBe('partly');
    expect(stretches.map(({ from, to, covered }) => [from, to, covered])).toEqual([
      ['2025-01-01', '2025-03-31', true],
      ['2025-04-01', '2025-04-14', false],
      ['2025-04-15', '2025-09-30', true],
      ['2025-10-01', '2025-12-31', false],
    ]);
  });

  it('a covered stretch names the imports of its statements, each once', () => {
    const { black, details, cover } = detailsSetup();
    const first = cover(black.id, '2025-01-01', '2025-06-30', 'first.csv');
    const inside = cover(black.id, '2025-02-01', '2025-02-28', 'inside.csv');
    const second = cover(black.id, '2025-07-01', '2025-12-31', 'second.csv');
    expect(details(black.id).stretches).toEqual([
      {
        from: '2025-01-01',
        to: '2025-12-31',
        covered: true,
        imports: [
          { id: first, file_name: 'first.csv' },
          { id: inside, file_name: 'inside.csv' },
          { id: second, file_name: 'second.csv' },
        ],
      },
    ]);
  });

  it('the stretches of an account do not name the bank statements that only wrote other sides on it', () => {
    const { services, black, details, cover } = detailsSetup();
    const spot = addExchangeAccount(services);
    bothSides(services, black.id, spot.id, '2025-01-01', '2025-12-31');
    const own = cover(spot.id, '2025-04-01', '2025-06-30', 'exchange.csv');
    expect(details(spot.id)).toMatchObject({
      coverage: 'partly',
      stretches: [
        { from: '2025-04-01', to: '2025-06-30', covered: true, imports: [{ id: own, file_name: 'exchange.csv' }] },
        { from: '2025-07-01', to: '2025-12-31', covered: false, imports: [] },
      ],
    });
  });

  it('an account that is Covered has one covered stretch, and one that is None has one gap', () => {
    const { black, wallet, start, details, cover } = detailsSetup();
    cover(black.id, '2025-01-01', '2025-12-31');
    start(wallet.id, '2025-01-01', 0);
    expect(details(black.id)).toMatchObject({ coverage: 'covered', stretches: [{ covered: true }] });
    expect(details(black.id).stretches).toHaveLength(1);
    expect(details(wallet.id)).toMatchObject({
      coverage: 'none',
      stretches: [{ from: '2025-01-01', to: '2025-12-31', covered: false, imports: [] }],
    });
  });

  it('an account without coverage has no stretches', () => {
    const { black, start, details } = detailsSetup();
    start(black.id, '2026-01-01', 0);
    expect(details(black.id)).toMatchObject({ coverage: null, stretches: [] });
  });

  it('the written balances of the account and the currency are listed newest first, each with the balance on its date and the difference', () => {
    const { services, black, start, transaction, details } = detailsSetup();
    start(black.id, '2025-01-01', 10000);
    transaction(black.id, '2025-03-15', -2350);
    const written = (date: string, original_amount: number, description: string | null) =>
      unwrap(
        services.balances.create({
          date,
          original_amount,
          original_currency: 'EUR',
          account_id: black.id,
          description,
        }),
      ).id;
    const opening = written('2025-01-01', 10000, 'Opening check');
    const quarter = written('2025-03-31', 7600, null);
    expect(details(black.id).written).toEqual([
      { id: quarter, date: '2025-03-31', amount: 7600, description: null, on_that_day: 7650, difference: 50 },
      {
        id: opening,
        date: '2025-01-01',
        amount: 10000,
        description: 'Opening check',
        on_that_day: 10000,
        difference: 0,
      },
    ]);
  });

  it('written balances of one date are separate lines with the same On that day; the difference stands on the first and compares their sum', () => {
    const { black, transaction, written, details } = detailsSetup();
    transaction(black.id, '2025-03-01', 3420.5);
    written(black.id, '2025-11-30', 2000);
    written(black.id, '2025-11-30', 1400);
    expect(details(black.id).written).toMatchObject([
      { amount: 1400, on_that_day: 3420.5, difference: 20.5 },
      { amount: 2000, on_that_day: 3420.5, difference: null },
    ]);
  });

  it('a written balance of another currency of the account and one after the last day are not listed', () => {
    const { black, written, details } = detailsSetup();
    written(black.id, '2025-05-01', 1);
    written(black.id, '2025-05-01', 2, 'USD');
    written(black.id, '2026-01-01', 3);
    expect(details(black.id).written.map((line) => line.amount)).toEqual([1]);
  });

  it('an unknown account fails with Account not found', () => {
    const { checks } = detailsSetup();
    expect(checks.details(999, 'EUR', YEAR_2025)).toEqual({ ok: false, issues: [{ message: 'Account not found' }] });
  });
});
