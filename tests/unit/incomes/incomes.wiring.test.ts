import { describe, it, expect } from 'vitest';
import { FakeRatesClient, SYNC_NOW } from '../rates/helpers';
import { unwrap } from '../helpers';
import { newIncomeServices, incomeCategoryId } from './helpers';

describe('IncomeService wiring', () => {
  it('incomes join the year list', () => {
    const services = newIncomeServices();
    const category_id = incomeCategoryId(services);
    unwrap(services.incomes.create({ date: '2024-02-10', original_amount: 10, original_currency: 'EUR', category_id }));

    expect(services.years.list().map((y) => y.year)).toEqual([2024]);
  });

  it('incomes join the rate sync', async () => {
    const services = newIncomeServices(
      () => SYNC_NOW,
      new FakeRatesClient((from, to) => (from === 'EUR' && to === 'UAH' ? 45 : 1)),
    );
    const category_id = incomeCategoryId(services);
    const income = unwrap(
      services.incomes.create({ date: '2021-01-05', original_amount: 10, original_currency: 'EUR', category_id }),
    );

    await services.rates.syncAll();

    expect(services.incomes.list({ currency: 'UAH' }).items.find((i) => i.id === income.id)).toMatchObject({
      amount: 450,
      rate_match: 'exact',
    });
  });
});
