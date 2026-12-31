import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import {
  IBAN,
  addAccount,
  addBank,
  bankAccount,
  connect,
  connectionOf,
  draftOf,
  idle,
  mapping,
  setup,
} from './helpers';

describe('BankConnectionService connect', () => {
  it('check then connect stores a connection whose state names its institution, client, and accounts, with its secret', async () => {
    const { services, bank, secrets } = setup();
    bank.accounts = [bankAccount(), bankAccount({ id: 'jar', kind: 'jar', label: 'Car', iban: null })];

    await connect(services, [mapping()]);

    expect(connectionOf(services)).toMatchObject({
      provider: 'monobank',
      institution_name: 'Monobank',
      client_name: 'Olena P.',
      accounts_synced: 1,
      accounts_total: 2,
      problem: null,
    });
    expect([...secrets.entries.values()]).toEqual(['token-1']);
  });

  it('check suggests the account of the institution with the same IBAN', async () => {
    const { services } = setup();
    const mono = addBank(services);
    addAccount(services, { institution_id: mono.id, name: 'Other' });
    const same = addAccount(services, { institution_id: mono.id, iban: IBAN });

    const { accounts } = await draftOf(services);

    expect(accounts[0]).toMatchObject({ suggested_account_id: same.id, last_fours: ['1234'] });
  });

  it('check suggests Import from as the day after the last transaction of the suggested account, and 31 days ago without one', async () => {
    const { services, bank } = setup();
    const mono = addBank(services);
    const black = addAccount(services, { institution_id: mono.id, account_number: '26001234' });
    unwrap(
      services.transactions.importStatement(
        [
          {
            name: 'file',
            rows: [
              ['date', 'original_amount', 'original_currency', 'bank_description'],
              ['2026-12-05', '-1', 'UAH', 'Coffee'],
            ],
            columns: {
              date: 'date',
              original_amount: 'original_amount',
              original_currency: 'original_currency',
              bank_description: 'bank_description',
            },
          },
        ],
        { institution_id: mono.id, account_id: black.id, file_name: 'statement.csv' },
      ),
    );
    bank.accounts = [bankAccount({ iban: null }), bankAccount({ id: 'other', iban: null, masked_pans: [] })];

    const { accounts } = await draftOf(services);

    expect(accounts.map((account) => [account.suggested_account_id, account.suggested_from])).toEqual([
      [black.id, '2026-12-06'],
      [null, '2026-11-20'],
    ]);
  });

  it('Import from is the day after the last day a statement of the account covers, when that is later than its last transaction', async () => {
    const { services, bank } = setup();
    const mono = addBank(services);
    const black = addAccount(services, { institution_id: mono.id, account_number: '26001234' });
    unwrap(
      services.transactions.importStatement(
        [
          {
            name: 'file',
            rows: [
              ['date', 'original_amount', 'original_currency', 'bank_description'],
              ['2025-12-05', '-1', 'UAH', 'Coffee'],
            ],
            columns: {
              date: 'date',
              original_amount: 'original_amount',
              original_currency: 'original_currency',
              bank_description: 'bank_description',
            },
          },
        ],
        {
          institution_id: mono.id,
          account_id: black.id,
          file_name: 'statement.csv',
          period: { from: '2025-12-01', to: '2026-11-30' },
        },
      ),
    );
    bank.accounts = [bankAccount({ iban: null })];

    const { accounts } = await draftOf(services);

    expect(accounts[0]).toMatchObject({ suggested_account_id: black.id, suggested_from: '2026-12-01' });
    expect(services.bankConnections.importFrom('monobank', black.id)).toBe('2026-12-01');
    expect(services.bankConnections.importFrom('monobank', null)).toBe('2026-11-20');
  });

  it('Import from is the day after a statement without transactions, or one the account was added to', () => {
    const { services } = setup();
    const mono = addBank(services);
    const black = addAccount(services, { institution_id: mono.id });
    const white = addAccount(services, { institution_id: mono.id, name: 'White' });
    const { statement_import_id: importId } = unwrap(
      services.transactions.importStatement([], {
        institution_id: mono.id,
        account_id: black.id,
        file_name: 'november.csv',
        period: { from: '2026-11-01', to: '2026-11-30' },
      }),
    );
    const period = { period_from: '2026-11-01', period_to: '2026-11-30' };
    unwrap(
      services.statementImports.updateCoverage(importId!, [
        { account_id: black.id, ...period },
        { account_id: white.id, ...period },
      ]),
    );

    expect(services.bankConnections.importFrom('monobank', black.id)).toBe('2026-12-01');
    expect(services.bankConnections.importFrom('monobank', white.id)).toBe('2026-12-01');
  });

  it('Import from of an account without transactions and statements is 31 days ago', () => {
    const { services } = setup();
    const black = addAccount(services, { institution_id: addBank(services).id });

    expect(services.bankConnections.importFrom('monobank', black.id)).toBe('2026-11-20');
  });

  it('Import from is the day after the last transaction of the account when it is later than its statements', () => {
    const { services } = setup();
    const mono = addBank(services);
    const black = addAccount(services, { institution_id: mono.id });
    const columns = {
      date: 'date',
      original_amount: 'original_amount',
      original_currency: 'original_currency',
      bank_description: 'bank_description',
    };
    const rows = [Object.keys(columns), ['2026-11-05', '-1', 'UAH', 'Coffee']];
    unwrap(
      services.transactions.importStatement([{ name: 'file', rows, columns }], {
        institution_id: mono.id,
        account_id: black.id,
        file_name: 'statement.csv',
      }),
    );
    unwrap(
      services.transactions.create({
        account_id: black.id,
        date: '2026-12-10',
        original_amount: -2,
        original_currency: 'UAH',
        bank_description: 'Tea',
      }),
    );

    expect(services.bankConnections.importFrom('monobank', black.id)).toBe('2026-12-11');
  });

  it('connect without an institution creates Monobank, and takes the stored one of that name', async () => {
    const created = setup();
    await connect(created.services);
    expect(created.services.institutions.choices(['bank']).map((i) => i.name)).toEqual(['Monobank']);

    const stored = setup();
    const mono = addBank(stored.services);
    await connect(stored.services);
    expect(connectionOf(stored.services).institution_id).toBe(mono.id);
    expect(stored.services.institutions.choices(['bank'])).toHaveLength(1);
  });

  it('connect with New account creates an account of the institution with the label, the currency, and the IBAN', async () => {
    const { services } = setup();

    await connect(services);

    expect(services.accounts.choices().find((account) => account.name === 'black UAH •• 1234')).toMatchObject({
      institution_id: connectionOf(services).institution_id,
      currency: 'UAH',
      iban: IBAN,
    });
  });

  it('connect writes the IBAN of the bank to a chosen account that has none', async () => {
    const { services } = setup();
    const mono = addBank(services);
    const black = addAccount(services, { institution_id: mono.id, name: 'Black' });

    await connect(services, [mapping({ account_id: black.id })]);

    expect(services.accounts.get(black.id)).toMatchObject({ iban: IBAN });
  });

  it('connect keeps the IBAN of a chosen account that differs from the one of the bank', async () => {
    const { services } = setup();
    const mono = addBank(services);
    const other = 'UA903052992990004149123456789';
    const black = addAccount(services, { institution_id: mono.id, name: 'Black', iban: other });

    await connect(services, [mapping({ account_id: black.id })]);

    expect(services.accounts.get(black.id)).toMatchObject({ iban: other });
    expect(connectionOf(services).accounts_synced).toBe(1);
  });

  it('connect asks the bank for nothing', async () => {
    const { services, bank } = setup();
    const { draft } = await draftOf(services);
    const asked = bank.clientCalls.length;

    unwrap(services.bankConnections.connect(draft, { institution_id: null, accounts: [mapping()] }));

    expect(bank.clientCalls).toHaveLength(asked);
    expect(bank.reads).toHaveLength(0);
    await idle(services);
  });

  it('a new account of a multi bank account is created without a currency, named after the label', async () => {
    const { services } = setup();

    await connect(services, [mapping({ provider_account_id: '1001', account_id: 'new' })], 'wise');

    expect(services.accounts.choices().find((account) => account.name === 'Personal')).toMatchObject({
      institution_id: connectionOf(services).institution_id,
      currency: null,
    });
    expect(connectionOf(services)).toMatchObject({ provider: 'wise', institution_name: 'Wise', accounts_synced: 1 });
  });

  it('the suggested account of a multi bank account is the only account without a currency of the institution named Wise, and none when there are several', async () => {
    const { services } = setup();
    const wiseBank = addBank(services, 'Wise');
    const mono = addBank(services, 'Monobank');
    addAccount(services, { institution_id: wiseBank.id, name: 'Euro', currency: 'EUR' });
    addAccount(services, { institution_id: mono.id, name: 'Elsewhere', currency: null });
    const personal = addAccount(services, { institution_id: wiseBank.id, name: 'Personal', currency: null });

    const one = await draftOf(services, 'token-1', 'wise');
    expect(one.accounts[0].suggested_account_id).toBe(personal.id);

    addAccount(services, { institution_id: wiseBank.id, name: 'Second', currency: null });
    const several = await draftOf(services, 'token-1', 'wise');
    expect(several.accounts[0].suggested_account_id).toBeNull();
  });
});
