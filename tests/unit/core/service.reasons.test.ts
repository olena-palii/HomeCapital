import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { newExpenseServices, categoryId } from '../expenses/helpers';

describe('ImportService and CrudService: reasons', () => {
  it('an empty update is a no-op: it does not mark an imported record as a manual edit', () => {
    const services = newExpenseServices();
    categoryId(services, 'Food');
    services.expenses.import([
      ['date', 'original_amount', 'original_currency', 'category'],
      ['2026-03-10', '5', 'EUR', 'Food'],
    ]);
    const [imported] = services.expenses.list({}).items;
    unwrap(services.expenses.update(imported.id, {}));
    expect(services.expenses.get(imported.id)?.origin).toBe('imported');
  });

  it('without a mapping, a header is read in any case and with spaces for underscores: Original Amount', () => {
    const services = newExpenseServices();
    categoryId(services, 'Food');
    const result = services.expenses.import([
      ['Date', 'Original Amount', ' original currency ', 'CATEGORY'],
      ['2026-03-10', '5', 'EUR', 'Food'],
    ]);
    expect(result).toMatchObject({ imported: 1, failed: 0 });
    expect(services.expenses.list({}).items[0]).toMatchObject({ original_amount: 5, original_currency: 'EUR' });
  });

  it('a unique field is not a batch field: one value on many rows would repeat it', () => {
    const services = newExpenseServices();
    expect(services.categories.describe().batchFields).not.toContain('name');
  });
});
