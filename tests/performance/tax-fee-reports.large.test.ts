import { describe, it, expect, beforeAll } from 'vitest';
import { unwrap } from '../unit/helpers';
import { days } from '../unit/rates/helpers';
import { setup } from '../unit/transfers/helpers';

const LIMIT_MS = 200;
const CURRENCIES = ['EUR', 'USD', 'UAH', 'CZK'];
/** Every day of the data: about 10 years before the test clock's today, 2026-03-15. */
const DATES = days('2016-03-15', '2026-03-14');
const TAX_TYPES = ['tax', 'social', 'medical', 'military', 'unknown'];
const COUNTRIES = ['UA', 'US', 'PL', 'DE', ''];
const TAXES = 10_000;
const COMMISSIONS = 10_000;
const TRANSFERS = 5_000;
const YEAR = { currency: 'EUR', from: '2025-01-01', to: '2025-12-31' };
const ALL_YEARS = { currency: 'EUR', from: 2016, to: 2026, current_period: { from: '2026-01-01', to: '2026-03-14' } };

/** The day of the `n`-th of `count` records spread evenly over the data. */
const dayOf = (n: number, count: number) => DATES[Math.floor((n * DATES.length) / count)];

/** Runs a report and fails when it takes `LIMIT_MS` or longer. */
function timed<T>(run: () => T): T {
  const start = performance.now();
  const result = run();
  expect(performance.now() - start).toBeLessThan(LIMIT_MS);
  return result;
}

/** One dataset of about 10 years shared by the tests, one report per test so each reports its own duration. */
describe('Taxes and fees reports on 10 years of data', () => {
  const { services } = setup();
  const reports = services.taxFeeReports;

  beforeAll(() => {
    const { rates, taxes, commissions, transfers, fees } = services;
    rates.import([
      ['date', 'from_currency', 'to_currency', 'rate'],
      ...DATES.flatMap((date) => [
        [date, 'EUR', 'USD', '1.1'],
        [date, 'EUR', 'UAH', '45'],
        [date, 'EUR', 'CZK', '25'],
      ]),
    ]);
    unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
    // Every type and country, one in three withheld and one in seven External.
    taxes.import([
      ['date', 'original_amount', 'original_currency', 'type', 'country', 'withheld', 'external'],
      ...Array.from({ length: TAXES }, (_, n) => [
        dayOf(n, TAXES),
        String(n % 50 === 0 ? -20 : 50 + (n % 300)),
        n % 7 === 0 ? 'EUR' : CURRENCIES[n % 4],
        TAX_TYPES[n % 5],
        COUNTRIES[n % 5],
        n % 3 === 0 ? 'true' : 'false',
        n % 7 === 0 ? 'true' : 'false',
      ]),
    ]);
    // Bank commissions on Black of Monobank, broker commissions at IBKR, External and unknown ones.
    commissions.import([
      ['date', 'original_amount', 'original_currency', 'type', 'institution', 'account', 'external', 'investment'],
      ...Array.from({ length: COMMISSIONS }, (_, n) => {
        const kind = n % 5;
        const row = [dayOf(n, COMMISSIONS), String(n % 40 === 0 ? -1 : 1 + (n % 20)), 'EUR'];
        if (kind === 0) return [...row, 'banking', 'Monobank', 'Black', 'false', 'false'];
        if (kind === 1) return [...row, 'atm', 'Monobank', 'Black', 'false', 'false'];
        if (kind === 2) return [...row, 'broker', 'IBKR', '', 'false', 'true'];
        if (kind === 3) return [...row, 'banking', '', '', 'true', 'false'];
        return [...row, 'unknown', '', '', 'false', 'false'];
      }),
    ]);
    // Transfers from EUR to USD that lose a little, every second one with an External fee.
    const transferIds = transfers.import(
      [
        [
          ...['from_institution', 'from_account', 'sent_date', 'sent_amount', 'sent_currency'],
          ...['to_institution', 'to_account', 'received_date', 'received_amount', 'received_currency'],
        ],
        ...Array.from({ length: TRANSFERS }, (_, n) => {
          const date = dayOf(n, TRANSFERS);
          return ['Monobank', 'Black', date, '100', 'EUR', 'Monobank', 'White', date, String(105 - (n % 3)), 'USD'];
        }),
      ],
      { rowIds: true },
    ).ids;
    const transferFeeIds = commissions.import(
      [
        ['date', 'original_amount', 'original_currency', 'type', 'external'],
        ...Array.from({ length: TRANSFERS / 2 }, (_, n) => [dayOf(n * 2, TRANSFERS), '1', 'EUR', 'banking', 'true']),
      ],
      { rowIds: true },
    ).ids;
    expect(
      fees.importLinks(
        'commissions',
        [
          ['commission_row', 'record', 'record_row'],
          ...Array.from({ length: TRANSFERS / 2 }, (_, n) => [String(n + 1), 'transfers', String(n * 2 + 1)]),
        ],
        { commissions: transferFeeIds, transfers: transferIds },
      ),
    ).toMatchObject({ failed: 0 });
  }, 600_000);

  it('summary of a year answers quickly', () => {
    const summary = unwrap(timed(() => reports.summary(YEAR)));
    expect(summary.taxes_by_type).toHaveLength(5);
    expect(summary.fees_by_type).toHaveLength(5);
    expect(summary.unconverted.count).toBe(0);
  });

  it('monthlyTimeline of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.monthlyTimeline(YEAR))).points).toHaveLength(12);
  });

  it('taxesByCountry of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.taxesByCountry(YEAR)))).toHaveLength(5);
  });

  it('bankCommissions of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.bankCommissions(YEAR))).hidden_fee_transfers).toBeGreaterThan(300);
  });

  it('topTaxes of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.topTaxes({ ...YEAR, limit: 50 })))).toHaveLength(50);
  });

  it('topCommissions of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.topCommissions({ ...YEAR, limit: 50 })))).toHaveLength(50);
  });

  it('topHiddenFees of a year answers quickly', () => {
    expect(unwrap(timed(() => reports.topHiddenFees({ ...YEAR, limit: 50 })))).toHaveLength(50);
  });

  it('totals of a year answers quickly', () => {
    expect(timed(() => reports.totals(YEAR, 'EUR')).fees).toBeGreaterThan(0);
  });

  it('history of all the years answers quickly', () => {
    expect(unwrap(timed(() => reports.history(ALL_YEARS)))).toHaveLength(11);
  });

  it('trends of all the years answers quickly', () => {
    expect(unwrap(timed(() => reports.trends(ALL_YEARS))).rows.length).toBeGreaterThan(3);
  });
});
