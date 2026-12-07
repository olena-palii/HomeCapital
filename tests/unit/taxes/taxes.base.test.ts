import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { feesSetup } from '../fees/helpers';
import { newTaxServices, addTax } from './helpers';

describe('TaxService base', () => {
  it('a tax keeps the base it was created with, and one created without it is unknown', () => {
    const { taxes } = newTaxServices();
    const salary = addTax(taxes, { base: 'incomes' });
    const plain = addTax(taxes);
    expect(taxes.get(salary.id)?.base).toBe('incomes');
    expect(taxes.get(plain.id)?.base).toBe('unknown');
  });

  it('a base that is not one of the four is refused on base', () => {
    const { taxes } = newTaxServices();
    const result = taxes.create({ date: '2026-03-10', original_amount: 10, original_currency: 'EUR', base: 'salary' });
    expect(result).toMatchObject({ ok: false, issues: [{ field: 'base' }] });
  });

  it('an update changes the base of a tax that is linked to no record', () => {
    const { taxes } = newTaxServices();
    const tax = addTax(taxes, { base: 'incomes' });
    expect(unwrap(taxes.update(tax.id, { base: 'investments' })).base).toBe('investments');
    expect(taxes.get(tax.id)?.base).toBe('investments');
  });

  it('list filters by several bases and sorts by base', () => {
    const { taxes } = newTaxServices();
    const salary = addTax(taxes, { base: 'incomes' });
    const etf = addTax(taxes, { base: 'investments' });
    const held = addTax(taxes, { base: 'dividends' });
    addTax(taxes);
    const ids = (options: Parameters<typeof taxes.list>[0]) => taxes.list(options).items.map((tax) => tax.id);
    expect(ids({ base: ['incomes', 'dividends'], sortBy: 'id', sortOrder: 'asc' })).toEqual([salary.id, held.id]);
    expect(ids({ base: ['incomes', 'investments', 'dividends'], sortBy: 'base', sortOrder: 'asc' })).toEqual([
      held.id,
      salary.id,
      etf.id,
    ]);
  });

  it('a batch update sets the base of the selected taxes', () => {
    const { taxes } = newTaxServices();
    const [one, two, other] = [addTax(taxes), addTax(taxes), addTax(taxes)];
    expect(unwrap(taxes.batchUpdate([one.id, two.id], { base: 'investments' }))).toEqual({ updated: 2 });
    expect([one, two, other].map((tax) => taxes.get(tax.id)?.base)).toEqual(['investments', 'investments', 'unknown']);
  });
});

describe('TaxService base of a linked tax', () => {
  it('a tax linked to an income is of incomes, to a dividend of dividends, to an investment and to a crypto investment of investments', () => {
    const { services, income, dividend, investment, cryptoInvestment, tax } = feesSetup();
    const records = [
      ['incomes', income().id],
      ['dividends', dividend().id],
      ['investments', investment().id],
      ['crypto_investments', cryptoInvestment().id],
    ] as const;
    const bases = records.map(([table, id]) => {
      const linked = tax();
      unwrap(services.fees.link('taxes', [linked.id], table, id));
      return services.taxes.get(linked.id)?.base;
    });
    expect(bases).toEqual(['incomes', 'dividends', 'investments', 'investments']);
  });

  it('a tax created with a link and another base fails on base with Follows the linked record', () => {
    const { services, income } = feesSetup();
    const paid = income();
    const values = { date: '2026-03-10', original_amount: 1, original_currency: 'EUR', withheld: true };
    expect(services.taxes.create({ ...values, income_id: paid.id, base: 'dividends' })).toEqual({
      ok: false,
      issues: [{ field: 'base', message: 'Follows the linked record' }],
    });
  });

  it('a tax created with a link and no base takes the base of its record', () => {
    const { dividend, tax } = feesSetup();
    const paid = dividend();
    expect(tax({ dividend_id: paid.id }).base).toBe('dividends');
    expect(tax({ dividend_id: paid.id, base: 'dividends' }).base).toBe('dividends');
  });

  it('an update that links a tax to a record gives it the base of the record', () => {
    const { services, investment, tax } = feesSetup();
    const bought = investment();
    const linked = tax({ base: 'incomes' });
    expect(unwrap(services.taxes.update(linked.id, { investment_id: bought.id })).base).toBe('investments');
  });

  it('an update of the base of a linked tax fails on base, and the same base sent changes nothing', () => {
    const { services, income, tax } = feesSetup();
    const linked = tax({ income_id: income().id });
    expect(services.taxes.update(linked.id, { base: 'investments' })).toEqual({
      ok: false,
      issues: [{ field: 'base', message: 'Follows the linked record' }],
    });
    expect(unwrap(services.taxes.update(linked.id, { base: 'incomes', description: 'Salary' }))).toMatchObject({
      base: 'incomes',
      description: 'Salary',
    });
  });

  it('a tax linked to a transfer keeps the base it is given', () => {
    const { services, transfer, tax } = feesSetup();
    const sent = transfer();
    const linked = tax({ transfer_id: sent.id, base: 'investments' });
    expect(linked.base).toBe('investments');
    expect(unwrap(services.taxes.update(linked.id, { base: 'incomes' })).base).toBe('incomes');
    const other = tax({ base: 'dividends' });
    unwrap(services.fees.link('taxes', [other.id], 'transfers', sent.id));
    expect(services.taxes.get(other.id)?.base).toBe('dividends');
  });

  it('a tax whose link is removed keeps its base, and it is changed again', () => {
    const { services, dividend, tax } = feesSetup();
    const [one, two] = [tax(), tax()].map((linked) => linked.id);
    const paid = dividend();
    unwrap(services.fees.link('taxes', [one, two], 'dividends', paid.id));
    unwrap(services.fees.unlink('taxes', [one]));
    unwrap(services.taxes.update(two, { withheld: false }));
    expect([one, two].map((id) => services.taxes.get(id)?.base)).toEqual(['dividends', 'dividends']);
    expect(unwrap(services.taxes.update(one, { base: 'incomes' })).base).toBe('incomes');
  });

  it('a tax whose record is deleted keeps its base, and it is changed again', () => {
    const { services, income, tax } = feesSetup();
    const paid = income();
    const linked = tax({ income_id: paid.id });
    unwrap(services.incomes.batchDelete([paid.id]));
    expect(services.taxes.get(linked.id)).toMatchObject({ income_id: null, base: 'incomes' });
    expect(unwrap(services.taxes.update(linked.id, { base: 'investments' })).base).toBe('investments');
  });

  it('a batch update of the base skips linked taxes and tax returns and answers each count', () => {
    const { services, income, transfer, tax } = feesSetup();
    const linked = tax({ income_id: income().id });
    const onTransfer = tax({ transfer_id: transfer().id });
    const free = tax();
    const back = tax({ original_amount: -1, refund_of_id: free.id });
    const ids = [linked.id, onTransfer.id, free.id, back.id];
    expect(unwrap(services.taxes.batchUpdate(ids, { base: 'investments', description: 'Q1' }))).toEqual({
      updated: 4,
      following: 1,
      fromRecord: 1,
    });
    expect(unwrap(services.taxes.batchUpdate([linked.id], { base: 'dividends' }))).toEqual({
      updated: 0,
      fromRecord: 1,
    });
    expect(ids.map((id) => services.taxes.get(id))).toMatchObject([
      { base: 'incomes', description: 'Q1' },
      { base: 'investments', description: 'Q1' },
      { base: 'investments', description: 'Q1' },
      { base: 'investments', description: 'Q1' },
    ]);
  });

  it('a linked return turned into a tax takes the base of its record and refuses another', () => {
    const { services, income, tax } = feesSetup();
    const paid = tax({ original_amount: 10, income_id: income().id });
    const back = tax({ original_amount: -5, refund_of_id: paid.id });
    expect(services.taxes.update(back.id, { original_amount: 20, base: 'investments' })).toEqual({
      ok: false,
      issues: [{ field: 'base', message: 'Follows the linked record' }],
    });
    expect(unwrap(services.taxes.update(back.id, { original_amount: 20 }))).toMatchObject({
      refund_of_id: null,
      income_id: paid.income_id,
      base: 'incomes',
    });
  });

  it('a batch update of an invalid base over only linked taxes fails on base', () => {
    const { services, income, tax } = feesSetup();
    const linked = tax({ income_id: income().id });
    for (const base of ['invalid', ''])
      expect(services.taxes.batchUpdate([linked.id], { base })).toMatchObject({
        ok: false,
        issues: [{ field: 'base' }],
      });
    expect(services.taxes.get(linked.id)?.base).toBe('incomes');
  });

  it('a batch update that unlinks taxes sets their base, and skips the taxes that stay linked', () => {
    const { services, income, tax } = feesSetup();
    const paid = income();
    const held = tax({ income_id: paid.id });
    const external = tax({ income_id: paid.id, external: true });
    const result = unwrap(services.taxes.batchUpdate([held.id, external.id], { withheld: false, base: 'investments' }));
    expect(result).toMatchObject({ fromRecord: 1 });
    expect(services.taxes.get(held.id)).toMatchObject({ withheld: false, income_id: null, base: 'investments' });
    expect(services.taxes.get(external.id)).toMatchObject({ withheld: true, income_id: paid.id, base: 'incomes' });
  });
});
