import type { StatementFormat } from '@services';
import { addAccount, addBank, newBalanceServices } from '../balances/helpers';
import type { BalanceServices } from '../balances/helpers';

export { addAccount, addBank, newBalanceServices as newServices };
export type Services = BalanceServices;

/** A step that reads the date and the amount of every row. */
export function step(values: Partial<StatementFormat['steps'][number]> = {}): StatementFormat['steps'][number] {
  return {
    name: 'Transactions',
    filters: [],
    columns: { Date: 'date', Amount: 'original_amount' },
    fixed: {},
    sign: 'as-is',
    ...values,
  };
}

/** A format of an institution: by default `Card` with one step, its account `account` when given. */
export function format(institutionId: number, values: Partial<StatementFormat> = {}): StatementFormat {
  return {
    name: 'Card',
    institution_id: institutionId,
    header: ['Date', 'Amount', 'Card'],
    steps: [step({ columns: { Date: 'date', Amount: 'original_amount', Card: 'account_number' } })],
    ...values,
  };
}

/** Services with the bank Northbank and its account Current. */
export function setup() {
  const services = newBalanceServices();
  const north = addBank(services, 'Northbank');
  const current = addAccount(services, { institution_id: north.id, name: 'Current', account_number: '26201111' });
  return { services, north, current };
}
