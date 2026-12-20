import { addDebt, addRate, debtsSetup, unwrap } from '../debts/helpers';

export { addDebt, addRate, unwrap };

export const YEAR = { currency: 'EUR', from: '2025-01-01', to: '2025-12-31' };

export function debtReportSetup(now?: () => Date) {
  const setup = debtsSetup(undefined, now);
  const { tx, open, repay } = setup;
  const borrow = (date: string, amount: number, values: Record<string, unknown> = {}) =>
    open(tx({ date, amount, description: typeof values.name === 'string' ? values.name : 'Bank' }), {
      direction: 'borrowed',
      ...values,
    });
  const lend = (date: string, amount: number, values: Record<string, unknown> = {}) =>
    open(tx({ date, amount: -amount, description: typeof values.name === 'string' ? values.name : 'Anna' }), {
      direction: 'lent',
      ...values,
    });
  const repaid = (debt: { id: number; direction: string }, date: string, amount: number, currency?: string) =>
    unwrap(repay(tx({ date, amount: debt.direction === 'borrowed' ? -amount : amount, currency }), debt.id));
  return { ...setup, reports: setup.services.debtReports, borrow, lend, repaid };
}
