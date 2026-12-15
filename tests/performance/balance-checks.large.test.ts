import { describe, it, expect, beforeAll } from 'vitest';
import { unwrap } from '../unit/helpers';
import { days } from '../unit/rates/helpers';
import { newBalanceServices } from '../unit/balances/helpers';
import { importOperations, setStartBalance } from '../unit/account-balances/statements';
import { fastest } from './timing';

const LIMIT_MS = 200;
/** Every day of the data: about 10 years before the test clock's today, 2026-03-15. */
const DATES = days('2016-03-15', '2026-03-14');
/** The last day of every month of the data. */
const MONTH_ENDS = DATES.filter((date, index) => DATES[index + 1]?.slice(0, 7) !== date.slice(0, 7));
const ACCOUNTS = 30;
const TRANSACTIONS_PER_ACCOUNT = 2_000;
const YEAR_2025 = { from: '2025-01-01', to: '2025-12-31' };

/** Runs a read and fails when the fastest of three runs takes `LIMIT_MS` or longer. */
function timed<T>(run: () => T): T {
  const { answer, elapsed } = fastest(run);
  expect(elapsed).toBeLessThan(LIMIT_MS);
  return answer;
}

/**
 * 30 accounts with a start balance, 60,000 transactions in 10 years in statements of a year each, and a written
 * balance of every account at the end of every month.
 */
describe('Balance Check on 10 years of data', () => {
  const services = newBalanceServices();
  const checks = services.balanceChecks;
  let first = 0;

  beforeAll(() => {
    const bank = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
    const ids = Array.from(
      { length: ACCOUNTS },
      (_, a) => unwrap(services.accounts.create({ institution_id: bank.id, name: `Account ${a + 1}` })).id,
    );
    first = ids[0];
    for (const id of ids) {
      setStartBalance(services, id, { date: DATES[0], amount: 1000, currency: 'EUR' });
      for (let year = 0; year < 10; year++) {
        const rows = Array.from({ length: TRANSACTIONS_PER_ACCOUNT / 10 }, (_, n) => ({
          date: DATES[year * 365 + Math.floor((n * 365 * 10) / TRANSACTIONS_PER_ACCOUNT)],
          amount: (n % 7) - 3.1,
        }));
        importOperations(services, id, rows);
      }
    }
    expect(
      services.balances.import([
        ['date', 'institution', 'account', 'original_amount', 'original_currency'],
        ...MONTH_ENDS.flatMap((date) =>
          ids.map((_, a) => [date, 'Monobank', `Account ${a + 1}`, String(1000 + a), 'EUR']),
        ),
      ]),
    ).toMatchObject({ failed: 0 });
  }, 300_000);

  it('list of a year answers quickly', () => {
    const { total } = timed(() => checks.list({ period: YEAR_2025 }));
    expect(total).toBe(ACCOUNTS);
  });

  it('gaps of a year and of all years answer quickly', () => {
    timed(() => checks.gaps(YEAR_2025));
    // The period of each statement ends on its last operation, some days before the next statement starts.
    expect(timed(() => checks.gaps())).toHaveLength(ACCOUNTS);
  });

  it('details of a row answers quickly', () => {
    const details = unwrap(timed(() => checks.details(first, 'EUR', YEAR_2025)));
    expect(details.written.length).toBeGreaterThan(100);
    expect(details.stretches.length).toBeGreaterThan(0);
  });
});
