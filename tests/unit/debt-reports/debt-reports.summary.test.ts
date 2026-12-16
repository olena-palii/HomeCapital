import { describe, it, expect } from 'vitest';
import { addDebt, debtReportSetup, unwrap, YEAR } from './helpers';

describe('DebtReportService.summary', () => {
  it('gives You Owe and Owed to You at the end of the period, You Owe equal to the debts of the capital of that day', () => {
    const { services, reports, borrow, lend, repaid } = debtReportSetup();
    const bank = borrow('2025-03-01', 1000);
    repaid(bank, '2025-06-01', 300);
    repaid(bank, '2026-01-10', 100);
    addDebt(services, { name: 'Ivan', direction: 'borrowed', amount: 500, start: '2025-02-01' });
    addDebt(services, { name: 'Later', direction: 'borrowed', amount: 900, start: '2026-01-01' });
    const anna = lend('2025-04-01', 200);
    repaid(anna, '2025-12-01', 50);

    const summary = unwrap(reports.summary(YEAR));
    expect(summary).toMatchObject({ period: { from: YEAR.from, to: YEAR.to }, you_owe: 1200, owed_to_you: 150 });
    expect(summary.you_owe).toBe(services.capitalReports.on(YEAR.to, 'EUR').totals.debts);
  });

  it('Debt Progress of a direction gives Repaid of the period and Left at its end, Owed being their sum, with a debt from the year before and one opened in it', () => {
    const { reports, borrow, repaid } = debtReportSetup();
    const old = borrow('2024-09-01', 8000, { name: 'Old' });
    repaid(old, '2024-12-01', 3000);
    repaid(old, '2025-02-01', 5000);
    const car = borrow('2025-04-01', 12000, { name: 'Car' });
    repaid(car, '2025-07-01', 6000);
    repaid(car, '2026-01-10', 1000);

    const { progress } = unwrap(reports.summary(YEAR));
    expect(progress.borrowed).toEqual({
      owed: 17000,
      repaid: 11000,
      left: 6000,
      from_before: 5000,
      new: 12000,
      repaid_percent: (11000 / 17000) * 100,
    });
    expect(progress.lent).toEqual({ owed: 0, repaid: 0, left: 0, from_before: 0, new: 0, repaid_percent: null });
  });

  it('a repayment above the rest counts in Repaid whole, Left stays 0, and the percent goes above 100', () => {
    const { reports, borrow, repaid } = debtReportSetup();
    const bank = borrow('2024-09-01', 1000);
    repaid(bank, '2025-03-01', 1200);

    const summary = unwrap(reports.summary(YEAR));
    expect(summary.progress.borrowed).toEqual({
      owed: 1200,
      repaid: 1200,
      left: 0,
      from_before: 1000,
      new: 0,
      repaid_percent: 120,
    });
    expect(summary.you_owe).toBe(0);
  });

  it('has Lent only when a Lent debt is open some day of the period', () => {
    const { reports, borrow, lend, repaid } = debtReportSetup();
    borrow('2025-02-01', 100);
    const anna = lend('2024-02-01', 50);
    expect(unwrap(reports.summary(YEAR)).has_lent).toBe(true);
    repaid(anna, '2024-12-01', 50);
    expect(unwrap(reports.summary(YEAR)).has_lent).toBe(false);
    lend('2025-12-31', 20, { name: 'Ivan' });
    expect(unwrap(reports.summary(YEAR)).has_lent).toBe(true);
  });
});
