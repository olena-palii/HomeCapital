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

export function newIncomeServices(
  now: () => Date = () => NOW,
  client: FakeRatesClient = new FakeRatesClient(() => undefined),
): IncomeServices {
  return { ...createServices(memoryDb(), client, now), client };
}

export function incomeCategoryId(services: IncomeServices, name = 'Salary'): number {
  return unwrap(services.incomeCategories.create({ name })).id;
}
