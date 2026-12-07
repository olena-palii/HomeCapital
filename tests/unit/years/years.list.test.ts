import { describe, it, expect } from 'vitest';
import type { Services } from '@services';
import { unwrap } from '../helpers';
import { oneStep } from '../transactions/helpers';
import { newIpc, newServices } from '../ipc/helpers';
import { stored } from '../expenses/helpers';

/** Services with one category, and a way to add an expense of 10 in it. */
function withExpenses(services: Services = newServices()) {
  const category_id = unwrap(services.categories.create({ name: 'Food' })).id;
  const spend = (date: string, original_currency = 'UAH') =>
    stored(services.expenses.create({ date, original_amount: 10, original_currency, category_id }));
  return { services, spend };
}

/** Years of the list. */
function years(services: Services): number[] {
  return services.years.list().map((p) => p.year);
}

describe('YearService.list', () => {
  it('years:list returns the year of a stored expense', async () => {
    const ipc = newIpc();
    withExpenses(ipc.services).spend('2024-05-10');
    expect(await ipc.call('years:list')).toEqual([{ year: 2024, from: '2024-05-01', to: '2024-12-31' }]);
  });

  it('returns the current year from January 1 to today when there are no records', () => {
    expect(newServices().years.list()).toEqual([{ year: 2026, from: '2026-01-01', to: '2026-03-15' }]);
  });

  it('lists every year from the earliest to the latest record, including years without records, oldest first', () => {
    const { services, spend } = withExpenses();
    spend('2024-03-01');
    spend('2021-11-20');
    expect(years(services)).toEqual([2021, 2022, 2023, 2024]);
  });

  it('lists the year a tax was paid for when it is earlier than every record date, with its whole calendar year', () => {
    const { services, spend } = withExpenses();
    spend('2024-03-01');
    unwrap(services.taxes.create({ date: '2025-02-10', original_amount: 10, original_currency: 'UAH', year: 2022 }));
    expect(services.years.list()).toEqual([
      { year: 2022, from: '2022-01-01', to: '2022-12-31' },
      { year: 2023, from: '2023-01-01', to: '2023-12-31' },
      { year: 2024, from: '2024-03-01', to: '2024-12-31' },
      { year: 2025, from: '2025-01-01', to: '2025-12-31' },
    ]);
  });

  it('lists the years of investments', () => {
    const { services, spend } = withExpenses();
    spend('2024-03-01');
    const broker = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
    unwrap(
      services.investments.create({
        date: '2022-06-15',
        broker_id: broker.id,
        stock: 'VT',
        operation: 'buy',
        quantity: 1,
        original_amount: 100,
        original_currency: 'USD',
      }),
    );
    expect(years(services)).toEqual([2022, 2023, 2024]);
  });

  it('lists the years of transfers', () => {
    const { services, spend } = withExpenses();
    spend('2025-05-10');
    const account = unwrap(services.accounts.create({ institution_id: 0, name: 'Wallet' }));
    unwrap(
      services.transfers.create({
        from_account_id: account.id,
        sent_date: '2023-02-01',
        sent_amount: 10,
        sent_currency: 'EUR',
      }),
    );
    expect(years(services)).toEqual([2023, 2024, 2025]);
    // A transfer received in another year than it was sent is in both years.
    unwrap(
      services.transfers.create({
        ...{ from_account_id: account.id, sent_date: '2021-12-31', sent_amount: 10, sent_currency: 'EUR' },
        ...{ to_account_id: account.id, received_date: '2022-01-02', received_amount: 11, received_currency: 'USD' },
      }),
    );
    expect(years(services)).toEqual([2021, 2022, 2023, 2024, 2025]);
  });

  it('lists a year that only transactions have', () => {
    const { services, spend } = withExpenses();
    spend('2025-05-10');
    const account = unwrap(services.accounts.create({ institution_id: 0, name: 'Wallet' }));
    unwrap(
      services.transactions.importStatement(
        oneStep([
          ['date', 'original_amount', 'original_currency'],
          ['2022-07-01', '-5', 'EUR'],
        ]),
        { institution_id: 0, account_id: account.id, file_name: 'wallet.csv' },
      ),
    );
    expect(years(services)).toEqual([2022, 2023, 2024, 2025]);
  });

  it('does not extend the list to the current year', () => {
    const { services, spend } = withExpenses();
    spend('2024-03-01');
    expect(years(services)).toEqual([2024]);
  });

  it('counts records in any currency, converted or not', () => {
    const { services, spend } = withExpenses();
    spend('2022-03-01', 'CZK');
    spend('2023-03-01', 'EUR');
    expect(years(services)).toEqual([2022, 2023]);
  });

  it('drops a year at the edge after its last record is deleted', () => {
    const { services, spend } = withExpenses();
    const first = spend('2021-03-01');
    spend('2023-03-01');
    unwrap(services.expenses.batchDelete([first.id]));
    expect(years(services)).toEqual([2023]);
  });

  it("period of the first year starts on the 1st of the earliest record's month", () => {
    const { services, spend } = withExpenses();
    spend('2023-03-10');
    spend('2021-06-02');
    expect(services.years.list()[0]).toEqual({ year: 2021, from: '2021-06-01', to: '2021-12-31' });
  });

  it('period of a past year ends on December 31 when its last record is earlier in that year', () => {
    const { services, spend } = withExpenses();
    spend('2024-01-05');
    spend('2024-08-15');
    expect(services.years.list()).toEqual([{ year: 2024, from: '2024-01-01', to: '2024-12-31' }]);
  });

  it('period of a year without records is its calendar year', () => {
    const { services, spend } = withExpenses();
    spend('2021-06-02');
    spend('2023-03-10');
    expect(services.years.list()[1]).toEqual({ year: 2022, from: '2022-01-01', to: '2022-12-31' });
  });

  it('period of the current year ends today', () => {
    const { services, spend } = withExpenses();
    spend('2025-06-02');
    spend('2026-02-10');
    expect(services.years.list()[1]).toEqual({ year: 2026, from: '2026-01-01', to: '2026-03-15' });
  });
});
