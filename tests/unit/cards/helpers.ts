import { unwrap } from '../helpers';
import { addAccount, addBank, newBalanceServices } from '../balances/helpers';
import type { BalanceServices } from '../balances/helpers';

export { addAccount, addBank, newBalanceServices as newServices };
export type Services = BalanceServices;

export function addCard(services: Services, input: Record<string, unknown>) {
  return unwrap(services.cards.create({ name: 'Black', last_four: '0727', ...input }));
}

export function setup() {
  const services = newBalanceServices();
  const mono = addBank(services, 'Monobank');
  const uah = addAccount(services, {
    institution_id: mono.id,
    name: 'UAH',
    currency: 'UAH',
    iban: 'UA44 1234 5600 0000 0012 3456 0005',
  });
  const main = addAccount(services, { institution_id: mono.id, name: 'Main', account_number: '4711223344/2010' });
  return { services, mono, uah, main };
}
