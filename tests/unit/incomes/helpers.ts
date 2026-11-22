import { createServices } from '@services';
import type { CurrencyService, IncomeCategoryService, IncomeService, RateService, YearService } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { unwrap } from '../helpers';

export { NOW };

export type IncomeServices = {
  incomes: IncomeService;
  incomeCategories: IncomeCategoryService;
  rates: RateService;
  currencies: CurrencyService;
  years: YearService;
  client: FakeRatesClient;
};

/**
 * Income service plus the services it depends on, all on one in-memory DB.
 * Default currencies are the migration defaults; the fake rates client returns no rates unless told otherwise.
 */
export function newIncomeServices(
  now: () => Date = () => NOW,
  client: FakeRatesClient = new FakeRatesClient(() => undefined),
): IncomeServices {
  return { ...createServices(memoryDb(), client, now), client };
}

/** Creates an income category and returns its id. */
export function incomeCategoryId(services: IncomeServices, name = 'Salary'): number {
  return unwrap(services.incomeCategories.create({ name })).id;
}
