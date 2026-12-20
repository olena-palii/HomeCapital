import { describe, it, expect } from 'vitest';
import { TABLES } from '../refunds/helpers';
import { accountsSetup, unwrap } from './helpers';

describe('the account of a record', () => {
  it('an expense is added with an account and lists its columns; one added without an account lists none', () => {
    const { services, expense, account, bank } = accountsSetup();
    const black = account({ name: 'Black', account_number: '26201234' });
    const without = expense();
    const withAccount = expense({ account_id: black.id });
    const byId = new Map(services.expenses.list().items.map((row) => [row.id, row]));
    expect(byId.get(withAccount.id)).toMatchObject({
      account_id: black.id,
      account: 'Oschadbank - Black 26••••1234',
      institution_id: bank.id,
      institution_name: 'Oschadbank',
      institution_kind: 'bank',
      account_name: 'Black',
      account_number: '26201234',
      iban: null,
      account_currency: null,
      account_status: 'active',
    });
    const plain = byId.get(without.id);
    expect(plain?.account_id).toBeNull();
    expect(plain?.account_name).toBeUndefined();
    expect(plain?.institution_name).toBeUndefined();
  });

  it('update sets another account and an empty value clears it; an id of no account is rejected', () => {
    const { services, expense, account } = accountsSetup();
    const [first, second] = [account(), account()];
    const stored = expense({ account_id: first.id });
    expect(unwrap(services.expenses.update(stored.id, { account_id: second.id }))).toMatchObject({
      account_id: second.id,
    });
    expect(unwrap(services.expenses.update(stored.id, { account_id: null }))).toMatchObject({ account_id: null });
    expect(services.expenses.update(stored.id, { account_id: 999 })).toMatchObject({
      ok: false,
      issues: [{ field: 'account_id' }],
    });
  });

  it('a closed account is taken', () => {
    const { expense, account } = accountsSetup();
    const closed = account({ status: 'closed' });
    expect(expense({ account_id: closed.id }).account_id).toBe(closed.id);
  });

  it('a record on an account with a currency is in that currency; a multi-currency account takes any', () => {
    const { services, expense, account } = accountsSetup();
    const uah = account({ currency: 'UAH' });
    const multi = account();
    const wrong = { field: 'original_currency', message: 'UAH Account is selected' };
    const set = { field: 'account_id', message: 'UAH Original Currency must be set' };
    const inEur = expense({ account_id: multi.id });
    expect(expense({ account_id: multi.id, original_currency: 'USD' }).original_currency).toBe('USD');
    expect(
      services.expenses.create({
        date: '2026-03-10',
        original_amount: 1,
        original_currency: 'EUR',
        category_id: inEur.category_id,
        account_id: uah.id,
      }),
    ).toEqual({ ok: false, issues: [wrong] });
    const inUah = expense({ account_id: uah.id, original_currency: 'UAH' });
    expect(services.expenses.update(inUah.id, { original_currency: 'EUR' })).toEqual({
      ok: false,
      issues: [set, wrong],
    });
    expect(services.expenses.update(inEur.id, { account_id: uah.id })).toEqual({ ok: false, issues: [set, wrong] });
    expect(unwrap(services.expenses.update(inEur.id, { account_id: uah.id, original_currency: 'UAH' }))).toMatchObject({
      account_id: uah.id,
      original_currency: 'UAH',
    });
  });

  it('each of the five tables takes an account and lists its columns', () => {
    const { services, add, account } = accountsSetup();
    for (const table of TABLES) {
      const record = add[table]() as { id: number; broker_id?: number };
      const ofItsBrokerForADividend = record.broker_id ? { institution_id: record.broker_id } : {};
      const main = account(ofItsBrokerForADividend);
      const service = services[table] as unknown as {
        update(id: number, patch: object): { ok: boolean };
        list(): { items: { id: number; account_id: number | null; account_name?: string }[] };
      };
      expect(service.update(record.id, { account_id: main.id }).ok, table).toBe(true);
      expect(service.list().items.find((row) => row.id === record.id)).toMatchObject({
        account_id: main.id,
        account_name: main.name,
      });
    }
  });
});
