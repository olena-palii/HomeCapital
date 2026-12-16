import { describe, it, expect } from 'vitest';
import { addDebt, debtReportSetup, unwrap, YEAR } from './helpers';

describe('DebtReportService lists', () => {
  it('Open Debts lists the debts open at the end of the period with what was repaid by then, Overdue by a Deadline before that end, nearest Deadline first and none last', () => {
    const { services, reports, borrow, repaid } = debtReportSetup();
    const car = borrow('2025-01-05', 1000, { name: 'Car', deadline: '2025-06-30' });
    repaid(car, '2025-03-01', 300);
    repaid(car, '2026-01-10', 200);
    const anna = addDebt(services, { name: 'Anna', amount: 500, start: '2025-04-01', deadline: '2026-02-01' });
    const ivan = addDebt(services, { name: 'Ivan', direction: 'borrowed', amount: 200, start: '2025-05-01' });
    const done = borrow('2025-02-01', 100, { name: 'Done' });
    repaid(done, '2025-03-01', 100);
    addDebt(services, { name: 'Later', amount: 50, start: '2026-01-01' });

    const { rows } = unwrap(reports.openDebts(YEAR));
    expect(rows).toEqual([
      {
        id: car.id,
        name: 'Car',
        direction: 'borrowed',
        currency: 'EUR',
        amount: 1000,
        to_repay: 1000,
        repaid: 300,
        rest: 700,
        progress: 30,
        deadline: '2025-06-30',
        status: 'overdue',
        closed_on: null,
        difference: null,
      },
      expect.objectContaining({ id: anna.id, repaid: 0, rest: 500, progress: 0, status: 'open' }),
      expect.objectContaining({ id: ivan.id, deadline: null, status: 'open' }),
    ]);
  });

  it('Closed Debts lists the debts closed in the period, by hand or by repayments, newest first', () => {
    const { services, reports, borrow, lend, repaid } = debtReportSetup(() => new Date('2025-11-15T12:00:00'));
    const loan = borrow('2025-02-01', 1000, { name: 'Loan', to_repay: 1100 });
    repaid(loan, '2025-05-01', 1100);
    const ivan = lend('2025-03-01', 500, { name: 'Ivan' });
    repaid(ivan, '2025-06-01', 200);
    unwrap(services.debts.close(ivan.id));
    const old = borrow('2024-02-01', 100, { name: 'Old' });
    repaid(old, '2024-03-01', 100);
    borrow('2025-04-01', 300, { name: 'Open' });

    const { rows } = unwrap(reports.closedDebts(YEAR));
    expect(
      rows.map(({ name, repaid: back, rest, status, closed_on, difference }) => ({
        name,
        repaid: back,
        rest,
        status,
        closed_on,
        difference,
      })),
    ).toEqual([
      { name: 'Ivan', repaid: 200, rest: 0, status: 'closed', closed_on: '2025-11-15', difference: -300 },
      { name: 'Loan', repaid: 1100, rest: 0, status: 'closed', closed_on: '2025-05-01', difference: 100 },
    ]);
  });
});
