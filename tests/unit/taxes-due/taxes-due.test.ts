import { describe, it, expect } from 'vitest';
import { newTaxesDueServices, unwrap } from './helpers';

describe('TaxesDueService.forTaxYear', () => {
  it('the taxes due of a year are the expected taxes of its incomes: the gross of a category, with the External charges linked to its incomes, times its rate', () => {
    const { services, category, income, tax } = newTaxesDueServices();
    const salary = category('Salary', { 2025: 25 });
    const rent = category('Rent', { 2025: 10 });
    const paid = income(salary.id, 800);
    tax(200, { external: true, withheld: true, income_id: paid.id });
    const let_ = income(rent.id, 500, { date: '2025-01-01' });
    unwrap(
      services.commissions.create({
        date: '2025-01-01',
        original_amount: 100,
        original_currency: 'EUR',
        external: true,
        income_id: let_.id,
      }),
    );
    const summary = services.taxesDue.forTaxYear(2025, 'EUR');
    expect(summary).toMatchObject({
      tax_year: 2025,
      settled: false,
      gross: 1600,
      expected_rate: (310 / 1600) * 100,
      expected: 310,
      paid: 200,
      due: 110,
    });
    expect(summary.by_category).toEqual([
      {
        category_id: salary.id,
        category: 'Salary',
        color: salary.color,
        gross: 1000,
        tax_rate: 25,
        expected: 250,
        paid: 200,
        due: 50,
        due_percent: (50 / 110) * 100,
      },
      {
        category_id: rent.id,
        category: 'Rent',
        color: rent.color,
        gross: 600,
        tax_rate: 10,
        expected: 60,
        paid: 0,
        due: 60,
        due_percent: (60 / 110) * 100,
      },
    ]);
  });

  it('a category without a rate, or with a rate of 0, is left out; a rate of an earlier year holds for the year asked', () => {
    const { services, category, income } = newTaxesDueServices();
    const salary = category('Salary', { 2023: 5 });
    const gifts = category('Gifts');
    const prizes = category('Prizes', { 2025: 0 });
    income(salary.id, 1000);
    income(gifts.id, 1000);
    income(prizes.id, 1000);
    const summary = services.taxesDue.forTaxYear(2025, 'EUR');
    expect(summary.by_category.map((row) => [row.category, row.tax_rate, row.gross])).toEqual([['Salary', 5, 1000]]);
    expect(summary).toMatchObject({ gross: 1000, expected: 50 });
  });

  it('the gross of a category is of the calendar year only and lowered by its refunds', () => {
    const { services, category, income } = newTaxesDueServices();
    const salary = category('Salary', { 2024: 10 });
    const paid = income(salary.id, 1000);
    income(salary.id, -200, { date: '2025-07-01', refund_of_id: paid.id });
    income(salary.id, 5000, { date: '2024-12-31' });
    income(salary.id, 5000, { date: '2026-01-01' });
    expect(services.taxesDue.forTaxYear(2025, 'EUR').by_category[0]).toMatchObject({ gross: 800, expected: 80 });
  });

  it('the taxes linked to an income count up to its expected taxes, the rest is lost, and nothing counts against a refund', () => {
    const { services, category, income, linkedTax } = newTaxesDueServices();
    const salary = category('Salary', { 2025: 25 });
    const first = income(salary.id, 1000);
    const second = income(salary.id, 1000);
    const back = income(salary.id, -400, { refund_of_id: second.id });
    linkedTax(first.id, 300);
    linkedTax(back.id, 50);
    expect(services.taxesDue.forTaxYear(2025, 'EUR').by_category[0]).toMatchObject({
      gross: 1600,
      expected: 400,
      paid: 250,
      due: 150,
    });
  });

  it('direct taxes of the tax year are shared by what is left of each category, no more than what is left, and the rows add up to the totals', () => {
    const { services, category, income, tax, linkedTax } = newTaxesDueServices();
    const a = category('A', { 2025: 25 });
    const b = category('B', { 2025: 30 });
    linkedTax(income(a.id, 1000).id, 300);
    income(a.id, 1000);
    income(b.id, 3000);
    tax(200, { date: '2026-02-10', year: 2025 });
    tax(50, { type: 'social' });
    tax(-20, { type: 'military' });
    tax(70, { date: '2025-03-01', year: 2024 });
    const summary = services.taxesDue.forTaxYear(2025, 'EUR');
    expect(summary.by_category.map((row) => [row.category, row.expected, row.paid, row.due])).toEqual([
      ['B', 900, 180, 720],
      ['A', 500, 300, 200],
    ]);
    expect(summary).toMatchObject({ expected: 1400, paid: 480, due: 920 });

    tax(2000);
    const covered = services.taxesDue.forTaxYear(2025, 'EUR');
    expect(covered.by_category.map((row) => [row.category, row.paid, row.due])).toEqual([
      ['B', 900, 0],
      ['A', 500, 0],
    ]);
    expect(covered).toMatchObject({ expected: 1400, paid: 1400, due: 0 });
  });

  it('what is paid for a category is never above its expected taxes, also when a refund lowers them', () => {
    const { services, category, income, linkedTax } = newTaxesDueServices();
    const salary = category('Salary', { 2025: 25 });
    const gifts = category('Gifts', { 2025: 25 });
    const paid = income(salary.id, 1000);
    linkedTax(paid.id, 250);
    income(salary.id, -100, { refund_of_id: paid.id });
    const given = income(gifts.id, 400, { date: '2024-06-10' });
    income(gifts.id, -100, { refund_of_id: given.id });
    const summary = services.taxesDue.forTaxYear(2025, 'EUR');
    expect(summary.by_category.map((row) => [row.category, row.expected, row.paid, row.due])).toEqual([
      ['Salary', 225, 225, 0],
      ['Gifts', -25, 0, 0],
    ]);
  });

  it('a tax return linked to a refund income lowers what was paid', () => {
    const { services, category, income, linkedTax } = newTaxesDueServices();
    const salary = category('Salary', { 2025: 25 });
    const paid = income(salary.id, 1000);
    linkedTax(paid.id, 100);
    linkedTax(income(salary.id, -100, { refund_of_id: paid.id }).id, -10);
    expect(services.taxesDue.forTaxYear(2025, 'EUR').by_category[0]).toMatchObject({
      expected: 225,
      paid: 90,
      due: 135,
    });
  });

  it('what is paid for a category is never below 0, when its tax returns are larger than its taxes', () => {
    const { services, category, income, linkedTax } = newTaxesDueServices();
    const salary = category('Salary', { 2025: 25 });
    const paid = income(salary.id, 1000);
    linkedTax(paid.id, 100);
    linkedTax(paid.id, -150);
    expect(services.taxesDue.forTaxYear(2025, 'EUR')).toMatchObject({ expected: 250, paid: 0, due: 250 });
  });

  it('a tax linked to a dividend, an investment, or a transfer, a withholding tax linked to nothing, and a commission are not paid taxes', () => {
    const { services, category, income, tax } = newTaxesDueServices();
    const salary = category('Salary', { 2025: 10 });
    const paid = income(salary.id, 1000);
    const broker = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
    const bank = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
    const black = unwrap(services.accounts.create({ institution_id: bank.id, name: 'Black' }));
    const white = unwrap(services.accounts.create({ institution_id: bank.id, name: 'White' }));
    const values = { date: '2025-06-10', original_currency: 'EUR' };
    const dividend = unwrap(
      services.dividends.create({ ...values, original_amount: 100, broker_id: broker.id, stock: 'AAPL' }),
    );
    const investment = unwrap(
      services.investments.create({
        ...values,
        broker_id: broker.id,
        stock: 'VT',
        operation: 'buy',
        quantity: 1,
        original_amount: 100,
      }),
    );
    const transfer = unwrap(
      services.transfers.create({
        from_account_id: black.id,
        sent_date: '2025-06-10',
        sent_amount: 100,
        sent_currency: 'EUR',
        to_account_id: white.id,
        received_date: '2025-06-10',
        received_amount: 100,
        received_currency: 'EUR',
      }),
    );
    tax(10, { withheld: true, dividend_id: dividend.id });
    tax(10, { withheld: true, investment_id: investment.id });
    tax(10, { withheld: true, transfer_id: transfer.id });
    tax(10, { withheld: true });
    unwrap(services.commissions.create({ ...values, original_amount: 10, account_id: black.id, income_id: paid.id }));
    expect(services.taxesDue.forTaxYear(2025, 'EUR')).toMatchObject({ gross: 1000, expected: 100, paid: 0, due: 100 });
  });

  it('categories come by expected taxes, largest first, then by name', () => {
    const { services, category, income } = newTaxesDueServices();
    const rent = category('Rent', { 2025: 10 });
    const bonus = category('Bonus', { 2025: 5 });
    const salary = category('Salary', { 2025: 20 });
    const awards = category('Awards', { 2025: 10 });
    income(rent.id, 1000);
    income(bonus.id, 2000);
    income(salary.id, 1000);
    income(awards.id, 500);
    expect(services.taxesDue.forTaxYear(2025, 'EUR').by_category.map((row) => row.category)).toEqual([
      'Salary',
      'Bonus',
      'Rent',
      'Awards',
    ]);
  });

  it('from May 1 of the year after the tax year the year is settled and nothing is due', () => {
    const setup = (now: Date) => {
      const { services, category, income, linkedTax } = newTaxesDueServices(() => now);
      const salary = category('Salary', { 2025: 26 });
      linkedTax(income(salary.id, 1000).id, 250);
      return services.taxesDue.forTaxYear(2025, 'EUR');
    };
    expect(setup(new Date(2026, 3, 30, 12))).toMatchObject({ settled: false, expected: 260, paid: 250, due: 10 });
    const settled = setup(new Date(2026, 4, 1, 12));
    expect(settled).toMatchObject({ settled: true, expected: 260, paid: 250, due: 0 });
    expect(settled.by_category[0]).toMatchObject({ paid: 250, due: 0 });
  });

  it('an income, an External charge, a linked tax, or a direct tax without a rate counts as 0 and is named in unconverted', () => {
    const { services, category, income, tax, linkedTax } = newTaxesDueServices();
    const salary = category('Salary', { 2025: 10 });
    const paid = income(salary.id, 1000);
    income(salary.id, 1000, { original_currency: 'PLN' });
    unwrap(
      services.commissions.create({
        date: '2025-06-10',
        original_amount: 30,
        original_currency: 'GBP',
        external: true,
        income_id: paid.id,
      }),
    );
    linkedTax(paid.id, 20, { original_currency: 'CHF' });
    tax(30);
    tax(30, { original_currency: 'JPY' });
    expect(services.taxesDue.forTaxYear(2025, 'EUR')).toMatchObject({
      gross: 1000,
      expected: 100,
      paid: 30,
      due: 70,
      unconverted: { count: 4, currencies: ['CHF', 'GBP', 'JPY', 'PLN'] },
    });
  });

  it('an External tax without a rate linked to a taxed income is named once', () => {
    const { services, category, income, tax } = newTaxesDueServices();
    const salary = category('Salary', { 2025: 10 });
    const paid = income(salary.id, 1000);
    tax(30, { original_currency: 'GBP', external: true, withheld: true, income_id: paid.id });
    expect(services.taxesDue.forTaxYear(2025, 'EUR').unconverted).toEqual({ count: 1, currencies: ['GBP'] });
  });
});

describe('TaxesDueService.due', () => {
  it('is the due of forTaxYear, and 0 for a settled year', () => {
    const setup = (now: Date) => {
      const { services, category, income, linkedTax } = newTaxesDueServices(() => now);
      const salary = category('Salary', { 2024: 10, 2025: 26 });
      linkedTax(income(salary.id, 1000).id, 250);
      income(salary.id, 500, { date: '2024-06-10' });
      return services.taxesDue;
    };
    const open = setup(new Date(2026, 3, 30, 12));
    expect(open.due(2025, 'EUR')).toBe(10);
    expect(open.due(2025, 'EUR')).toBe(open.forTaxYear(2025, 'EUR').due);
    expect(open.due(2024, 'EUR')).toBe(0);
    expect(setup(new Date(2026, 4, 1, 12)).due(2025, 'EUR')).toBe(0);
  });
});
