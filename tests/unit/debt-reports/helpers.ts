import { addDebt, addRate, debtsSetup, unwrap } from '../debts/helpers';

export { addDebt, addRate, unwrap };

/** The whole calendar year 2025 in EUR: the period most debt report tests ask for. */
export const YEAR = { currency: 'EUR', from: '2025-01-01', to: '2025-12-31' };

/**
 * The services of `debtsSetup` with the debt report, and shortcuts that open a debt of a transaction of Main and
 * repay it; today is 2026-03-15 unless told otherwise.
 * @param now - the clock: the day a Close by hand closes on.
 */
export function debtReportSetup(now?: () => Date) {
  const setup = debtsSetup(undefined, now);
  const { tx, open, repay } = setup;
  /** Opens a Borrowed debt of money in on a date; returns the debt. */
  const borrow = (date: string, amount: number, values: Record<string, unknown> = {}) =>
    open(tx({ date, amount, description: typeof values.name === 'string' ? values.name : 'Bank' }), {
      direction: 'borrowed',
      ...values,
    });
  /** Opens a Lent debt of money out on a date; returns the debt. */
  const lend = (date: string, amount: number, values: Record<string, unknown> = {}) =>
    open(tx({ date, amount: -amount, description: typeof values.name === 'string' ? values.name : 'Anna' }), {
      direction: 'lent',
      ...values,
    });
  /** Repays a debt by a transaction of its direction on a date: money out for Borrowed, money in for Lent. */
  const repaid = (debt: { id: number; direction: string }, date: string, amount: number, currency?: string) =>
    unwrap(repay(tx({ date, amount: debt.direction === 'borrowed' ? -amount : amount, currency }), debt.id));
  return { ...setup, reports: setup.services.debtReports, borrow, lend, repaid };
}
