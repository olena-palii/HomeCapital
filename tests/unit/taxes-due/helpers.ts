import { createServices } from '@services';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { FakeRatesClient, NOW } from '../rates/helpers';

export { unwrap };

/** Every service on one in-memory DB without online rates; today is 2026-03-15 unless told otherwise. */
export function newTaxesDueServices(now: () => Date = () => NOW) {
  const services = createServices(memoryDb(), new FakeRatesClient(() => undefined), now);
  /** An income category with the tax rate of each given year. */
  const category = (name: string, rates: Record<number, number> = {}) => {
    const created = unwrap(services.incomeCategories.create({ name }));
    const taxes = Object.entries(rates).map(([year, tax_rate]) => ({ year: Number(year), tax_rate }));
    if (taxes.length > 0) unwrap(services.incomeCategories.setTaxes(created.id, taxes));
    return created;
  };
  /** An income of the category in EUR, on 2025-06-10 unless told otherwise. */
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
  /** A tax paid in EUR on 2025-06-10, not withheld, unless told otherwise. */
  const tax = (original_amount: number, input: Record<string, unknown> = {}) =>
    unwrap(services.taxes.create({ date: '2025-06-10', original_amount, original_currency: 'EUR', ...input }));
  /** A withholding tax in EUR on 2025-06-10 linked to an income. */
  const linkedTax = (income_id: number, original_amount: number, input: Record<string, unknown> = {}) =>
    tax(original_amount, { withheld: true, income_id, ...input });
  return { services, category, income, tax, linkedTax };
}
