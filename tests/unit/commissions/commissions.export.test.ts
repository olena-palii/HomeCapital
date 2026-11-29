import { describe, it, expect } from 'vitest';
import type { CommissionField } from '@services';
import { unwrap } from '../helpers';
import { newCommissionServices, addCommission } from './helpers';

const COLUMNS = [
  'date',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'type',
  'description',
] as CommissionField[];

describe('CommissionService.export', () => {
  it('exports commissions newest first with their type and description', () => {
    const services = newCommissionServices();
    addCommission(services, { type: 'atm', description: 'Cash' });
    addCommission(services, { date: '2026-03-11', original_amount: 5.5 });
    expect(unwrap(services.commissions.export({ currency: 'EUR' }, COLUMNS))).toEqual([
      COLUMNS,
      ['2026-03-11', '5.5', 'EUR', '5.5', 'EUR', 'unknown', ''],
      ['2026-03-10', '10', 'EUR', '10', 'EUR', 'atm', 'Cash'],
    ]);
  });

  it('a file, an import, and a bulk update neither have nor change the record of a commission', () => {
    const services = newCommissionServices();
    const category = unwrap(services.incomeCategories.create({ name: 'Salary' }));
    const income = unwrap(
      services.incomes.create({
        date: '2026-03-10',
        original_amount: 500,
        original_currency: 'EUR',
        category_id: category.id,
      }),
    );
    const linked = addCommission(services, { income_id: income.id });
    const described = services.commissions.describe();
    const named = [...described.exportColumns, ...described.importFields.optional, ...described.batchFields];
    expect(named.filter((name) => /income|transfer_id|dividend|investment_id/.test(name))).toEqual([]);
    expect(services.commissions.export({}, ['date', 'income_id'] as never)).toEqual({
      ok: false,
      issues: [{ message: 'Unknown export column: income_id' }],
    });
    // A column of a file named as the link is not read.
    const imported = services.commissions.import([
      ['date', 'original_amount', 'original_currency', 'income_id'],
      ['2026-03-11', '4', 'EUR', String(income.id)],
    ]);
    expect([imported.imported, imported.failed]).toEqual([1, 0]);
    expect(services.commissions.list({ linked: true }).items.map((row) => row.id)).toEqual([linked.id]);
    expect(services.commissions.batchUpdate([linked.id], { income_id: null })).toMatchObject({ ok: false });
    unwrap(services.commissions.batchUpdate([linked.id], { description: 'Fee' }));
    expect(services.commissions.get(linked.id)).toMatchObject({ income_id: income.id, description: 'Fee' });
  });

  it('an import asked for row ids answers the id each data row was stored as, and none for a failed or a duplicate row', () => {
    const services = newCommissionServices();
    const stored = addCommission(services, { original_amount: 7 });
    const result = services.commissions.import(
      [
        ['date', 'original_amount', 'original_currency'],
        ['2026-03-11', '4', 'EUR'],
        ['2026-03-11', 'much', 'EUR'],
        ['2026-03-10', '7', 'EUR'],
        ['2026-03-12', '5', 'EUR'],
      ],
      { rowIds: true },
    );
    const byAmount = new Map(services.commissions.list().items.map((row) => [row.original_amount, row.id]));
    expect(result.ids).toEqual([byAmount.get(4), null, null, byAmount.get(5)]);
    expect(byAmount.get(7)).toBe(stored.id);
    expect(
      services.commissions.import([['date', 'original_amount', 'original_currency']], { rowIds: true }).ids,
    ).toEqual([]);
    expect(
      services.commissions.import([
        ['date', 'original_amount', 'original_currency'],
        ['2026-03-13', '6', 'EUR'],
      ]),
    ).not.toHaveProperty('ids');
  });

  it('writes the account next to the institution, and the file is imported back as is', () => {
    const services = newCommissionServices();
    const mono = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
    const black = unwrap(
      services.accounts.create({ institution_id: mono.id, name: 'Black', type: 'card', last_four: '1234' }),
    );
    addCommission(services, { type: 'banking', account_id: black.id });
    addCommission(services, { type: 'banking', institution_id: mono.id, original_amount: 3 });
    const columns = [
      'date',
      'original_amount',
      'original_currency',
      'type',
      'institution',
      'account_type',
      'account',
      'last_four',
    ];
    const file = unwrap(services.commissions.export({ sortBy: 'id', sortOrder: 'asc' }, columns as CommissionField[]));
    expect(file).toEqual([
      columns,
      ['2026-03-10', '10', 'EUR', 'banking', 'Monobank', 'Card', 'Black', '1234'],
      ['2026-03-10', '3', 'EUR', 'banking', 'Monobank', '', '', ''],
    ]);
    unwrap(services.commissions.batchDelete({}));
    expect(services.commissions.import(file)).toMatchObject({ imported: 2, failed: 0 });
    expect(
      services.commissions
        .list({ sortBy: 'id', sortOrder: 'asc' })
        .items.map((row) => [row.account_id, row.institution_id]),
    ).toEqual([
      [black.id, mono.id],
      [null, mono.id],
    ]);
  });

  it('an export writes External, and the file is imported back as is', () => {
    const services = newCommissionServices();
    addCommission(services, { external: true, original_amount: 7 });
    addCommission(services, { original_amount: 9 });
    const columns = ['date', 'original_amount', 'original_currency', 'account', 'external'];
    const file = unwrap(services.commissions.export({ sortBy: 'id', sortOrder: 'asc' }, columns as never[]));
    expect(file).toEqual([columns, ['2026-03-10', '7', 'EUR', '', 'Yes'], ['2026-03-10', '9', 'EUR', '', 'No']]);
    unwrap(services.commissions.batchDelete({}));
    expect(services.commissions.import(file)).toMatchObject({ imported: 2, failed: 0 });
    const listed = services.commissions.list({ sortBy: 'original_amount', sortOrder: 'asc' }).items;
    expect(listed.map((row) => row.external)).toEqual([true, false]);
  });
});
