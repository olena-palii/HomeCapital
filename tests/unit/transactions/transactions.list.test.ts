import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { addAccount, addRate, HEADER, importInto, row, setup } from './helpers';
import type { Services } from './helpers';
import { linksSetup } from '../transaction-links/helpers';

/** The descriptions of the listed transactions in their order. */
const listed = (services: Services, options: Parameters<Services['transactions']['list']>[0] = {}) =>
  services.transactions.list({ size: 100, ...options }).items.map((item) => item.bank_description);

/** Services with transactions on the card Black (EUR) of Monobank and the account Gold (USD) of the broker IBKR. */
function withTransactions() {
  const { services, mono, black } = setup();
  const ibkr = unwrap(services.institutions.create({ name: 'IBKR', kind: 'broker', code: 'IBKR' }));
  const gold = addAccount(services, { institution_id: ibkr.id, name: 'Gold', currency: 'USD' });
  const header = [...HEADER, 'bank_status', 'bank_counterparty_account', 'time'];
  importInto(services, mono.id, black.id, [
    header,
    [
      ...row({ bank_description: 'Coffee', original_amount: '-4', bank_transaction_id: 'TX-1' }),
      'Done',
      'UA99',
      '09:00',
    ],
    [...row({ bank_description: 'Salary', original_amount: '100' }), 'Pending', '', '12:00'],
    [...row({ bank_description: 'Rent', original_amount: '-50', date: '2026-03-11' }), 'Done', '', ''],
    [...row({ bank_description: 'Night', original_amount: '-1', date: '2026-03-11' }), 'Done', '', '23:00'],
  ]);
  importInto(services, ibkr.id, gold.id, [
    header,
    [...row({ bank_description: 'Dividend', original_amount: '20', original_currency: 'USD' }), 'Done', '', '08:00'],
  ]);
  return { services, mono, black, ibkr, gold };
}

describe('TransactionService.list', () => {
  it('filters by flow, status, account, institution, account type, and original currency', () => {
    const { services, mono, black, ibkr, gold } = withTransactions();
    expect(listed(services, { flow: ['in'] })).toEqual(['Salary', 'Dividend']);
    expect(listed(services, { flow: ['out'] })).toEqual(['Night', 'Rent', 'Coffee']);
    expect(listed(services, { flow: ['in', 'out'] })).toHaveLength(5);
    expect(listed(services, { bank_status: ['Pending'] })).toEqual(['Salary']);
    expect(listed(services, { account_id: [gold.id] })).toEqual(['Dividend']);
    expect(listed(services, { institution_id: [mono.id] })).toHaveLength(4);
    expect(listed(services, { institution_id: [ibkr.id] })).toEqual(['Dividend']);
    expect(listed(services, { account_type: ['card'] })).toHaveLength(4);
    expect(listed(services, { original_currency: ['USD'] })).toEqual(['Dividend']);
    expect(black.id).not.toBe(gold.id);
  });

  it('filters by the original amount without its sign, between the bounds given', () => {
    const { services } = withTransactions();
    expect(listed(services, { amount_range: { from: 4, to: 50 } })).toEqual(['Rent', 'Coffee', 'Dividend']);
    expect(listed(services, { amount_range: { from: 21 } })).toEqual(['Rent', 'Salary']);
  });

  it('lists the newest first by date and time, one without a time after those of its day with one', () => {
    const { services } = withTransactions();
    expect(listed(services)).toEqual(['Night', 'Rent', 'Salary', 'Coffee', 'Dividend']);
  });

  it('finds a transaction by its id, the account of its counterparty, and the name of its account', () => {
    const { services } = withTransactions();
    expect(listed(services, { search: 'TX-1' })).toEqual(['Coffee']);
    expect(listed(services, { search: 'UA99' })).toEqual(['Coffee']);
    expect(listed(services, { search: 'Gold' })).toEqual(['Dividend']);
  });

  it('the summary of the list has money in and money out and no net', () => {
    const { services, mono, black } = withTransactions();
    addRate(services, '2026-03-10', 'USD', 'EUR', 0.5);
    importInto(services, mono.id, black.id, [HEADER, row({ bank_description: 'Zero', original_amount: '0' })]);
    const result = services.transactions.list({ currency: 'EUR', size: 100 });
    const part = (totalAmount: number, count: number) => ({ totalAmount, currency: 'EUR', unconverted: 0, count });
    expect(result.summary).toEqual({ in: part(110, 3), out: part(55, 3) });
    expect(result.total).toBe(6);
  });

  it('a list asked without its summary has the rows and their count, and no summary', () => {
    const { services } = withTransactions();
    const full = services.transactions.list({ currency: 'EUR', size: 100 });

    const result = services.transactions.list({ currency: 'EUR', size: 100, summary: false });

    expect(result.summary).toBeUndefined();
    expect(result.items).toEqual(full.items);
    expect(result.total).toBe(full.total);
    expect(services.transactions.list({ currency: 'CZK', summary: false }).summary).toBeUndefined();
  });

  it('gives money out as 0, not -0, when no transaction is money out', () => {
    const { services } = withTransactions();
    const result = services.transactions.list({ currency: 'EUR', size: 100, flow: ['in'], original_currency: ['EUR'] });
    expect(result.summary?.out).toEqual({ totalAmount: 0, currency: 'EUR', unconverted: 0, count: 0 });
    expect(Object.is(result.summary?.out.totalAmount, 0)).toBe(true);
  });

  it('finds a transaction by a part of its external commission', () => {
    const { services, mono, black } = withTransactions();
    const header = [...HEADER, 'bank_external_commission'];
    importInto(services, mono.id, black.id, [header, [...row({ bank_description: 'Wire' }), '17,67 USD, 4,06 USD']]);
    expect(listed(services, { search: '4,06 usd' })).toEqual(['Wire']);
  });

  it('gives the columns with a value in at least one transaction that the filters and the search match', () => {
    const { services, ibkr } = withTransactions();
    const bank = (columns: string[]) => columns.filter((column) => column.startsWith('bank_') || column === 'time');
    expect(bank(services.transactions.filledColumns({}))).toEqual([
      'time',
      'bank_date',
      'bank_time',
      'bank_description',
      'bank_transaction_id',
      'bank_status',
      'bank_counterparty_account',
    ]);
    expect(bank(services.transactions.filledColumns({ institution_id: [ibkr.id] }))).toEqual([
      'time',
      'bank_date',
      'bank_time',
      'bank_description',
      'bank_status',
    ]);
    expect(bank(services.transactions.filledColumns({ search: 'Rent' }))).toEqual([
      'bank_date',
      'bank_description',
      'bank_status',
    ]);
    expect(bank(services.transactions.filledColumns({ search: 'nothing matches' }))).toEqual([]);
  });

  it('list filters and sorts by bank_date and bank_time, and search finds a transaction by its bank_date', () => {
    const { services, mono, black } = setup();
    const header = [...HEADER, 'time'];
    importInto(
      services,
      mono.id,
      black.id,
      [
        header,
        [...row({ bank_description: 'Night', date: '2026-03-11' }), '00:30'],
        [...row({ bank_description: 'Morning', date: '2026-03-10' }), '09:00'],
        [...row({ bank_description: 'Evening', date: '2026-03-10' }), '20:00'],
      ],
      { time_zone: 'Europe/Prague' },
    );
    expect(listed(services, { bank_date_from: '2026-03-11', bank_date_to: '2026-03-11' })).toEqual(['Night']);
    expect(listed(services, { date_from: '2026-03-11', date_to: '2026-03-11' })).toEqual([]);
    expect(listed(services, { sortBy: 'bank_time', sortOrder: 'asc' })).toEqual(['Night', 'Morning', 'Evening']);
    expect(listed(services, { sortBy: 'bank_date', sortOrder: 'desc' })[0]).toBe('Night');
    expect(listed(services, { search: '2026-03-11' })).toEqual(['Night']);
  });

  it('gives the statuses of the stored transactions, each once', () => {
    const { services } = withTransactions();
    expect(services.transactions.options('bank_status')).toEqual(['Done', 'Pending']);
  });
});

describe('TransactionService.relations of a selection', () => {
  it('relations count the records of the selected transactions per table', () => {
    const { services, food, main, tx, link } = linksSetup();
    link('Groceries', 'expenses', { original_amount: 45, category_id: food.id });
    link('Purchase', 'expenses', { original_amount: 100, category_id: food.id });
    link('Purchase', 'commissions', { original_amount: 5 });
    link('To savings', 'transfers', {
      sent_amount: 300,
      to_account_id: main.id,
      received_date: '2026-03-10',
      received_amount: 300,
      received_currency: 'EUR',
    });

    expect(services.transactions.relations([tx('Groceries'), tx('Purchase'), tx('To savings')])).toEqual([
      { table: 'commissions', count: 1, currencies: [] },
      { table: 'expenses', count: 2, currencies: [] },
      { table: 'transfer_sides', count: 1, currencies: [] },
      { table: 'statement_imports', count: 1, currencies: [] },
    ]);
    expect(services.transactions.relations({ search: 'Card check' })).toEqual([
      { table: 'statement_imports', count: 1, currencies: [] },
    ]);
  });
});
