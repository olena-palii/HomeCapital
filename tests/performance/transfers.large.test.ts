import { describe, it, expect } from 'vitest';
import { days } from '../unit/rates/helpers';
import { addAccount, addTransfer, sent, setup } from '../unit/transfers/helpers';
import type { Services } from '../unit/transfers/helpers';

const HEADER = [
  ...['from_institution', 'from_account', 'sent_date', 'sent_amount', 'sent_currency'],
  ...['to_institution', 'to_account', 'received_date', 'received_amount', 'received_currency'],
];
const CURRENCIES = ['EUR', 'USD', 'UAH', 'CZK'];
/** The days the transfers are spread over: a year before the test clock's today. */
const DATES = days('2025-03-01', '2026-02-28');

/** `count` transfers with both sides, each side to be converted into every other default currency. */
function transferRows(count: number): string[][] {
  return Array.from({ length: count }, (_, n) => {
    const date = DATES[n % DATES.length];
    const amount = String(100 + n / 100);
    const currency = CURRENCIES[n % 4];
    return ['Monobank', 'Black', date, amount, currency, 'Monobank', 'White', date, amount, currency];
  });
}

/** EUR rates against the other default currencies for every day the transfers cover. */
function loadRates(services: Services): void {
  const rates = DATES.flatMap((date) => [
    [date, 'EUR', 'USD', '1.1'],
    [date, 'EUR', 'UAH', '45'],
    [date, 'EUR', 'CZK', '25'],
  ]);
  services.rates.import([['date', 'from_currency', 'to_currency', 'rate'], ...rates]);
}

const COUNT = 10_000;

/** One 10,000-transfer dataset shared in order: the import test fills it, the list test reads it. */
describe('TransferService on 10,000 transfers', () => {
  const { services, mono, black } = setup();

  it('import of 10,000 transfers with both sides converts all 20,000 sides quickly', { timeout: 60_000 }, () => {
    loadRates(services);
    const start = performance.now();
    const result = services.transfers.import([HEADER, ...transferRows(COUNT)]);
    const elapsed = performance.now() - start;
    expect(result).toMatchObject({ imported: COUNT, failed: 0 });
    expect(elapsed).toBeLessThan(15_000);
  });

  it('list of 10,000 transfers of a year with every side filter returns a page of 50 with its totals quickly', () => {
    const start = performance.now();
    const page = services.transfers.list({
      currency: 'UAH',
      date_from: '2025-01-01',
      date_to: '2026-12-31',
      institution_id: [1],
      currencies: ['EUR', 'USD', 'UAH', 'CZK'],
      sides: 'both',
      has: 'outgoing',
      page: 3,
      size: 50,
    });
    const elapsed = performance.now() - start;
    expect(page.total).toBe(COUNT);
    expect(page.items).toHaveLength(50);
    expect(page.summary?.sent).toMatchObject({ count: COUNT, unconverted: 0 });
    expect(page.summary?.received).toMatchObject({ count: COUNT, unconverted: 0 });
    expect(elapsed).toBeLessThan(500);
  });

  it(
    'candidates of a one-sided transfer among 10,000 one-sided transfers of a year return quickly',
    { timeout: 60_000 },
    () => {
      const rows = Array.from({ length: COUNT }, (_, n) => ['Monobank', 'White', DATES[n % DATES.length], '99', 'EUR']);
      const header = ['to_institution', 'to_account', 'received_date', 'received_amount', 'received_currency'];
      expect(services.transfers.import([header, ...rows])).toMatchObject({ imported: COUNT, failed: 0 });
      const out = addTransfer(services, sent(black.id, { sent_date: '2025-06-01' }));
      const start = performance.now();
      const result = services.transfers.candidates(out.id);
      const elapsed = performance.now() - start;
      // The transfers received in the eleven days from the date of the transfer.
      expect(result).toMatchObject({ ok: true });
      expect(result.ok && result.data.length).toBeGreaterThan(250);
      expect(result.ok && result.data.length).toBeLessThan(350);
      expect(elapsed).toBeLessThan(100);
    },
  );

  it('bulk update of the from account of 10,000 transfers updates all of them quickly', { timeout: 60_000 }, () => {
    const red = addAccount(services, { institution_id: mono.id, name: 'Red' });
    const start = performance.now();
    const result = services.transfers.batchUpdate({ sides: 'both' }, { from_account_id: red.id });
    const elapsed = performance.now() - start;
    expect(result).toMatchObject({ ok: true, data: { updated: COUNT, rejected: 0 } });
    expect(elapsed).toBeLessThan(6_000);
  });
});
