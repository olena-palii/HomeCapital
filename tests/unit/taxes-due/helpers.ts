import { createServices } from '@services';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';

export { unwrap };

export function newTaxesDueServices(now: () => Date = () => NOW) {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), now);
  const category = (name: string, taxRateByYear: Record<number, number> = {}) => {
    const created = unwrap(services.incomeCategories.create({ name }));
    const taxes = Object.entries(taxRateByYear).map(([year, tax_rate]) => ({ year: Number(year), tax_rate }));
    if (taxes.length > 0) unwrap(services.incomeCategories.setTaxes(created.id, taxes));
    return created;
  };
  const income = (category_id: number, original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(
      services.incomes.create({
        date: '2025-06-10',
        original_amount,
        original_currency: 'EUR',
        category_id,
        ...input,
      }),
    );
  const tax = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(services.taxes.create({ date: '2025-06-10', original_amount, original_currency: 'EUR', ...input }));
  const linkedTax = (income_id: number, original_amount: number, input: Record<string, unknown> = {}) =>
    tax(original_amount, { withheld: true, income_id, ...input });
  return { services, category, income, tax, linkedTax };
}
