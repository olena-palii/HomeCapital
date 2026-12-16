import { describe, it, expect } from 'vitest';
import { debtReportSetup, unwrap, YEAR } from './helpers';

const NONE = { count: 0, amount: 0, to_repay: 0, difference: 0, percent: null };

describe('DebtReportService.summary spotlight', () => {
  it('gives the debts closed in the period by direction with Difference and its percent, and the open ones whose To repay differs from Amount, the largest percent first', () => {
    const { reports, borrow, lend, repaid } = debtReportSetup();
    const car = borrow('2025-02-01', 10000, { name: 'Car', to_repay: 10500 });
    repaid(car, '2025-10-01', 10500);
    const early = borrow('2024-02-01', 300, { name: 'Early', to_repay: 330 });
    repaid(early, '2024-10-01', 330);
    const phone = borrow('2025-03-01', 1000, { name: 'Phone', to_repay: 1100 });
    const home = borrow('2024-05-01', 20000, { name: 'Home', to_repay: 26000 });
    borrow('2025-04-01', 500, { name: 'Even' });
    borrow('2026-01-05', 700, { name: 'Next', to_repay: 800 });
    const anna = lend('2025-01-10', 1000, { name: 'Anna', to_repay: 1100 });
    repaid(anna, '2025-08-01', 1100);

    const { spotlight } = unwrap(reports.summary(YEAR));
    expect(spotlight.closed).toEqual({
      borrowed: { count: 1, amount: 10000, to_repay: 10500, difference: 500, percent: 5 },
      lent: { count: 1, amount: 1000, to_repay: 1100, difference: 100, percent: 10 },
    });
    expect(spotlight.open.borrowed).toEqual({
      count: 2,
      amount: 21000,
      to_repay: 27100,
      difference: 6100,
      percent: (6100 / 21000) * 100,
      debts: [
        { id: home.id, name: 'Home', amount: 20000, to_repay: 26000, difference: 6000, percent: 30 },
        { id: phone.id, name: 'Phone', amount: 1000, to_repay: 1100, difference: 100, percent: 10 },
      ],
    });
    expect(spotlight.open.lent).toEqual({ ...NONE, debts: [] });
  });

  it('a debt closed by hand counts with its fixed To repay, below zero for Borrowed and Lent', () => {
    const { services, reports, borrow, lend, repaid } = debtReportSetup(() => new Date('2025-11-15T12:00:00'));
    const loan = borrow('2025-02-01', 1000, { name: 'Loan' });
    repaid(loan, '2025-05-01', 600);
    const ivan = lend('2025-03-01', 500, { name: 'Ivan' });
    repaid(ivan, '2025-06-01', 200);
    unwrap(services.debts.close(loan.id));
    unwrap(services.debts.close(ivan.id));

    const { spotlight, you_owe, owed_to_you } = unwrap(reports.summary(YEAR));
    expect(spotlight.closed).toEqual({
      borrowed: { count: 1, amount: 1000, to_repay: 600, difference: -400, percent: -40 },
      lent: { count: 1, amount: 500, to_repay: 200, difference: -300, percent: -60 },
    });
    expect([you_owe, owed_to_you]).toEqual([0, 0]);
  });
});
