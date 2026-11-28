import { unwrap } from '../helpers';
import { refundsSetup } from '../refunds/helpers';

export { unwrap };

/**
 * The services of the refund tests with what adds a record of each of the five tables, the bank Oschadbank, and what adds
 * an account: by default a multi-currency account of that bank.
 */
export function accountsSetup() {
  const base = refundsSetup();
  const { services } = base;
  const bank = unwrap(services.institutions.create({ name: 'Oschadbank', kind: 'bank' }));
  let count = 0;
  const account = (input: Record<string, unknown> = {}) =>
    unwrap(services.accounts.create({ institution_id: bank.id, name: `Account ${++count}`, ...input }));
  return { ...base, bank, account };
}
