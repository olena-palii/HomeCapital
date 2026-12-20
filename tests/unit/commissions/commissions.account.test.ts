import { describe, it, expect } from 'vitest';
import { CASH_INSTITUTION_ID } from '@services';
import { unwrap } from '../helpers';
import { newCommissionServices, addCommission } from './helpers';

function setup() {
  const services = newCommissionServices();
  const mono = unwrap(services.institutions.create({ name: 'Monobank', kind: 'bank' }));
  const ibkr = unwrap(services.institutions.create({ name: 'Interactive Brokers', code: 'IBKR', kind: 'broker' }));
  const account = (institution_id: number, name: string, input: Record<string, unknown> = {}) =>
    unwrap(services.accounts.create({ institution_id, name, ...input }));
  const black = account(mono.id, 'Black', { account_number: '26201234' });
  const main = account(ibkr.id, 'Main');
  const wallet = account(CASH_INSTITUTION_ID, 'Wallet');
  return { services, mono, ibkr, black, main, wallet };
}

const base = { date: '2026-03-10', original_amount: 10, original_currency: 'EUR' };

describe('CommissionService account', () => {
  it('a commission with an account has the institution of the account; another institution is rejected', () => {
    const { services, mono, ibkr, black } = setup();
    const stored = addCommission(services, { type: 'banking', account_id: black.id });
    expect(stored).toMatchObject({ account_id: black.id, institution_id: mono.id });
    const mismatch = {
      ok: false,
      issues: [{ field: 'institution_id', message: 'Institution must be the institution of the account' }],
    };
    expect(services.commissions.create({ ...base, account_id: black.id, institution_id: ibkr.id })).toEqual(mismatch);
    expect(services.commissions.update(stored.id, { institution_id: ibkr.id })).toEqual(mismatch);
    expect(services.commissions.batchUpdate([stored.id], { institution_id: ibkr.id })).toEqual(mismatch);
    const free = addCommission(services, { type: 'banking' });
    expect(unwrap(services.commissions.update(free.id, { account_id: black.id }))).toMatchObject({
      institution_id: mono.id,
    });
  });

  it('ATM, Banking, and Unknown commissions take an account of a bank, of a broker, and of Cash', () => {
    const { services, mono, ibkr, black, main, wallet } = setup();
    for (const type of ['atm', 'banking', 'unknown'])
      for (const [account, institutionId] of [
        [black, mono.id],
        [main, ibkr.id],
        [wallet, CASH_INSTITUTION_ID],
      ] as const)
        expect(addCommission(services, { type, account_id: account.id }), `${type} ${account.name}`).toMatchObject({
          type,
          institution_id: institutionId,
        });
  });

  it('a Broker commission takes an account of a broker only, also when changed to Broker or set in bulk', () => {
    const { services, ibkr, black, main } = setup();
    const notABrokerUnderTheAccountTheFormHas = {
      ok: false,
      issues: [{ field: 'account_id', message: 'Institution must be a broker' }],
    };
    expect(addCommission(services, { type: 'broker', account_id: main.id })).toMatchObject({
      institution_id: ibkr.id,
      investment: true,
    });
    expect(services.commissions.create({ ...base, type: 'broker', account_id: black.id })).toEqual(
      notABrokerUnderTheAccountTheFormHas,
    );
    const banking = addCommission(services, { type: 'banking', account_id: black.id });
    expect(services.commissions.update(banking.id, { type: 'broker' })).toEqual(notABrokerUnderTheAccountTheFormHas);
    expect(services.commissions.batchUpdate([banking.id], { type: 'broker' })).toEqual(
      notABrokerUnderTheAccountTheFormHas,
    );
    const ofBroker = addCommission(services, { type: 'broker' });
    expect(services.commissions.batchUpdate([ofBroker.id, banking.id], { account_id: black.id })).toEqual(
      notABrokerUnderTheAccountTheFormHas,
    );
    expect(services.commissions.get(ofBroker.id)?.account_id).toBeNull();
    expect(unwrap(services.commissions.batchUpdate([ofBroker.id, banking.id], { account_id: main.id }))).toEqual({
      updated: 2,
    });
    expect(services.commissions.get(banking.id)).toMatchObject({ account_id: main.id, institution_id: ibkr.id });
  });

  it('a commission that loses its account keeps the institution its type takes and loses any other', () => {
    const { services, mono, black, wallet } = setup();
    const banking = addCommission(services, { type: 'banking', account_id: black.id });
    const unknown = addCommission(services, { type: 'unknown', account_id: black.id });
    const atmCash = addCommission(services, { type: 'atm', account_id: wallet.id });
    expect(unwrap(services.commissions.update(banking.id, { account_id: null }))).toMatchObject({
      account_id: null,
      institution_id: mono.id,
    });
    expect(unwrap(services.commissions.update(unknown.id, { account_id: null }))).toMatchObject({
      account_id: null,
      institution_id: null,
    });
    unwrap(services.commissions.batchUpdate([atmCash.id], { account_id: null }));
    expect(services.commissions.get(atmCash.id)).toMatchObject({ account_id: null, institution_id: null });
    const withoutAnAccountTheRulesOfTheInstitutionByTypeStay = services.commissions.update(unknown.id, {
      institution_id: mono.id,
    });
    expect(withoutAnAccountTheRulesOfTheInstitutionByTypeStay).toMatchObject({
      ok: false,
      issues: [{ message: 'Institution is not allowed for an unknown type' }],
    });
  });

  it('an import row with account or account_number gets that account; a row with the institution alone has none', () => {
    const { services, mono, black } = setup();
    const header = ['date', 'original_amount', 'original_currency', 'type', 'institution', 'account', 'account_number'];
    const result = services.commissions.import([
      header,
      ['2026-03-10', '1', 'EUR', 'banking', 'Monobank', 'Black', ''],
      ['2026-03-10', '2', 'EUR', '', '', '', '1234'],
      ['2026-03-10', '3', 'EUR', 'banking', 'Monobank', '', ''],
      ['2026-03-10', '4', 'EUR', 'banking', 'Monobank', 'White', ''],
    ]);
    expect(result).toMatchObject({ imported: 3, failed: 1 });
    expect(result.failedRows[1].slice(-1)[0]).toBe("Couldn't find the account by institution=Monobank, name=White");
    expect(
      services.commissions
        .list({ sortBy: 'original_amount', sortOrder: 'asc' })
        .items.map((row) => [row.original_amount, row.account_id, row.institution_id, row.type]),
    ).toEqual([
      [1, black.id, mono.id, 'banking'],
      [2, black.id, mono.id, 'unknown'],
      [3, null, mono.id, 'banking'],
    ]);
  });

  it('an External commission takes the institution its type takes, and needs none', () => {
    const { services, mono, ibkr } = setup();
    const external = (input: Record<string, unknown>) => addCommission(services, { external: true, ...input });
    expect(external({ type: 'banking' }).institution_id).toBeNull();
    expect(external({ type: 'banking', institution_id: mono.id }).institution_id).toBe(mono.id);
    expect(external({ type: 'broker', institution_id: ibkr.id })).toMatchObject({
      institution_id: ibkr.id,
      investment: true,
    });
    expect(services.commissions.create({ ...base, external: true, type: 'banking', institution_id: ibkr.id })).toEqual({
      ok: false,
      issues: [{ field: 'institution_id', message: 'Institution must be a bank' }],
    });
  });
});
