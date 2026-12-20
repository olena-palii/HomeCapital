import { createServices } from '@services';
import type {
  CategoryService,
  CommissionService,
  CurrencyService,
  ExpenseDto,
  ExpenseReportService,
  ExpenseService,
  RateService,
  TaxService,
  YearService,
} from '@services';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';

export { NOW };

export type ExpenseServices = {
  expenses: ExpenseService;
  reports: ExpenseReportService;
  categories: CategoryService;
  rates: RateService;
  currencies: CurrencyService;
  years: YearService;
  taxes: TaxService;
  commissions: CommissionService;
  client: FakeRatesClient;
};

export function newExpenseServices(
  now: () => Date = () => NOW,
  client: FakeRatesClient = new FakeRatesClient(() => undefined),
): ExpenseServices {
  const { expenseReports, ...services } = createServices(memoryDb(), client, now);
  return { ...services, reports: expenseReports, client };
}

export function categoryId(services: ExpenseServices, name = 'Food'): number {
  const res = services.categories.create({ name });
  if (!res.ok) throw new Error(res.issues.map((i) => i.message).join('; '));
  return res.data.id;
}

export function stored(result: Parameters<typeof unwrap<ExpenseDto>>[0]): ExpenseDto {
  return unwrap(result);
}
