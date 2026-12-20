import { describe, it, expect } from 'vitest';
import { refundsSetup, unwrap } from './helpers';

describe('RefundService.link and the accounts of both records', () => {
  it('the record without an account takes the account of the other, from either end; two without one and two with different ones are linked and unchanged', () => {
    const { services, expense, black, white } = refundsSetup();
    const account = (id: number) => services.expenses.get(id)?.account_id;
    const pair = (refund: Record<string, unknown>, original: Record<string, unknown>) => {
      const [back, bought] = [expense({ original_amount: -50, ...refund }), expense(original)];
      unwrap(services.refunds.link('expenses', back.id, bought.id));
      expect(services.expenses.get(back.id)?.refund_of_id).toBe(bought.id);
      return [account(back.id), account(bought.id)];
    };
    expect(pair({}, { account_id: black.id })).toEqual([black.id, black.id]);
    expect(pair({ account_id: white.id }, {})).toEqual([white.id, white.id]);
    expect(pair({}, {})).toEqual([null, null]);
    expect(pair({ account_id: white.id }, { account_id: black.id })).toEqual([white.id, black.id]);
  });

  it('a record that cannot take the account, for its currency, is linked and stays without one', () => {
    const { services, expense, mono } = refundsSetup();
    const hryvnia = unwrap(services.accounts.create({ institution_id: mono.id, name: 'Hryvnia', currency: 'UAH' }));
    const bought = expense({ account_id: hryvnia.id, original_currency: 'UAH' });
    const back = expense({ original_amount: -50, original_currency: 'EUR' });
    unwrap(services.refunds.link('expenses', back.id, bought.id));
    expect(services.expenses.get(back.id)).toMatchObject({ refund_of_id: bought.id, account_id: null });
  });

  it('after linking, either record takes another account and the link stays; the refund does not follow the account of its original', () => {
    const { services, expense, black, white, wallet } = refundsSetup();
    const bought = expense({ account_id: black.id });
    const back = expense({ original_amount: -50 });
    unwrap(services.refunds.link('expenses', back.id, bought.id));
    unwrap(services.expenses.update(bought.id, { account_id: white.id }));
    expect(services.expenses.get(back.id)).toMatchObject({ refund_of_id: bought.id, account_id: black.id });
    unwrap(services.expenses.update(back.id, { account_id: wallet.id }));
    expect(services.expenses.get(back.id)).toMatchObject({ refund_of_id: bought.id, account_id: wallet.id });
    unwrap(services.expenses.batchUpdate([bought.id, back.id], { account_id: null }));
    expect(services.expenses.get(back.id)).toMatchObject({ refund_of_id: bought.id, account_id: null });
  });

  it('a refund of a commission or a reversal of a dividend with an account keeps the institution of its account', () => {
    const { services, add, mono, broker, black } = refundsSetup();
    const xtb = unwrap(services.institutions.create({ name: 'XTB', code: 'XTB', kind: 'broker' }));
    const main = unwrap(services.accounts.create({ institution_id: broker.id, name: 'Main' }));
    const trade = unwrap(services.accounts.create({ institution_id: xtb.id, name: 'Trade' }));
    const chargedOnBankCard = add.commissions({ type: 'banking', account_id: black.id });
    const givenBackToBrokerAccount = add.commissions({ original_amount: -5, account_id: main.id });
    unwrap(services.refunds.link('commissions', givenBackToBrokerAccount.id, chargedOnBankCard.id));
    expect(services.commissions.get(givenBackToBrokerAccount.id)).toMatchObject({
      refund_of_id: chargedOnBankCard.id,
      type: 'banking',
      account_id: main.id,
      institution_id: broker.id,
    });
    expect(services.commissions.get(chargedOnBankCard.id)).toMatchObject({
      account_id: black.id,
      institution_id: mono.id,
    });
    const paid = add.dividends({ account_id: main.id });
    const reversalWithOwnAccount = add.dividends({ original_amount: -5, broker_id: xtb.id, account_id: trade.id });
    unwrap(services.refunds.link('dividends', reversalWithOwnAccount.id, paid.id));
    expect(services.dividends.get(reversalWithOwnAccount.id)).toMatchObject({
      broker_id: xtb.id,
      account_id: trade.id,
    });
    const reversalWithoutAccount = add.dividends({ original_amount: -5, broker_id: xtb.id });
    unwrap(services.refunds.link('dividends', reversalWithoutAccount.id, paid.id));
    expect(services.dividends.get(reversalWithoutAccount.id)).toMatchObject({
      broker_id: broker.id,
      account_id: main.id,
    });
  });

  it('a bulk update of the account of a linked refund gives it the institution of the account, and checks the account', () => {
    const { services, add, mono, broker, black } = refundsSetup();
    const main = unwrap(services.accounts.create({ institution_id: broker.id, name: 'Main' }));
    const charged = add.commissions({ type: 'banking', account_id: black.id });
    const refunded = add.commissions({ original_amount: -5 });
    unwrap(services.refunds.link('commissions', refunded.id, charged.id));
    expect(services.commissions.get(refunded.id)).toMatchObject({ account_id: black.id, institution_id: mono.id });
    expect(unwrap(services.commissions.batchUpdate([charged.id, refunded.id], { account_id: main.id }))).toEqual({
      updated: 2,
    });
    expect(services.commissions.get(refunded.id)).toMatchObject({
      refund_of_id: charged.id,
      account_id: main.id,
      institution_id: broker.id,
    });
    const ofBroker = add.commissions({ type: 'broker', account_id: main.id });
    const refundOfBrokerCommission = add.commissions({ original_amount: -5 });
    unwrap(services.refunds.link('commissions', refundOfBrokerCommission.id, ofBroker.id));
    expect(services.commissions.batchUpdate([refundOfBrokerCommission.id], { account_id: black.id })).toMatchObject({
      ok: false,
      issues: [{ message: 'Institution must be a broker' }],
    });
    expect(services.commissions.get(refundOfBrokerCommission.id)).toMatchObject({
      account_id: main.id,
      institution_id: broker.id,
    });
    const xtb = unwrap(services.institutions.create({ name: 'XTB', code: 'XTB', kind: 'broker' }));
    const trade = unwrap(services.accounts.create({ institution_id: xtb.id, name: 'Trade' }));
    const paid = add.dividends({ account_id: main.id });
    const reversalMovedWithItsAccountInBulk = add.dividends({ original_amount: -5 });
    unwrap(services.refunds.link('dividends', reversalMovedWithItsAccountInBulk.id, paid.id));
    unwrap(
      services.dividends.batchUpdate([reversalMovedWithItsAccountInBulk.id], {
        broker_id: xtb.id,
        account_id: trade.id,
      }),
    );
    expect(services.dividends.get(reversalMovedWithItsAccountInBulk.id)).toMatchObject({
      broker_id: xtb.id,
      account_id: trade.id,
    });
    expect(services.dividends.get(paid.id)).toMatchObject({ broker_id: broker.id, account_id: main.id });
  });

  it('a linked refund that loses its account has the institution or the broker of its original again', () => {
    const { services, add, mono, broker, black } = refundsSetup();
    const xtb = unwrap(services.institutions.create({ name: 'XTB', code: 'XTB', kind: 'broker' }));
    const main = unwrap(services.accounts.create({ institution_id: broker.id, name: 'Main' }));
    const trade = unwrap(services.accounts.create({ institution_id: xtb.id, name: 'Trade' }));
    const charged = add.commissions({ type: 'banking', account_id: black.id });
    const refund = () => {
      const refunded = add.commissions({ original_amount: -5, account_id: main.id });
      unwrap(services.refunds.link('commissions', refunded.id, charged.id));
      return refunded.id;
    };
    const one = refund();
    expect(unwrap(services.commissions.update(one, { account_id: null }))).toMatchObject({
      refund_of_id: charged.id,
      account_id: null,
      institution_id: mono.id,
    });
    const many = refund();
    unwrap(services.commissions.batchUpdate([many], { account_id: null }));
    expect(services.commissions.get(many)).toMatchObject({ account_id: null, institution_id: mono.id });
    const paid = add.dividends({ account_id: main.id });
    const reversal = () => {
      const reversed = add.dividends({ original_amount: -5, broker_id: xtb.id, account_id: trade.id });
      unwrap(services.refunds.link('dividends', reversed.id, paid.id));
      return reversed.id;
    };
    expect(unwrap(services.dividends.update(reversal(), { account_id: null }))).toMatchObject({
      account_id: null,
      broker_id: broker.id,
    });
    const reversed = reversal();
    unwrap(services.dividends.batchUpdate([reversed], { account_id: null }));
    expect(services.dividends.get(reversed)).toMatchObject({ account_id: null, broker_id: broker.id });
  });

  it('a commission does not become Broker while a refund of it is on an account of no broker, unless the same update moves the refund to an account of a broker', () => {
    const { services, add, broker, black } = refundsSetup();
    const main = unwrap(services.accounts.create({ institution_id: broker.id, name: 'Main' }));
    const charged = add.commissions({ type: 'unknown' });
    const refunded = add.commissions({ original_amount: -5, account_id: black.id });
    unwrap(services.refunds.link('commissions', refunded.id, charged.id));
    unwrap(services.commissions.update(charged.id, { account_id: null }));
    const rejected = {
      ok: false,
      issues: [{ field: 'type', message: 'A refund of the commission is on an account that is not of a broker' }],
    };
    expect(services.commissions.update(charged.id, { type: 'broker' })).toEqual(rejected);
    expect(services.commissions.batchUpdate([charged.id], { type: 'broker' })).toEqual(rejected);
    expect(services.commissions.batchUpdate([charged.id, refunded.id], { type: 'broker' })).toEqual(rejected);
    expect(services.commissions.get(charged.id)?.type).toBe('unknown');
    expect(services.commissions.get(refunded.id)).toMatchObject({ type: 'unknown', account_id: black.id });
    expect(
      unwrap(services.commissions.batchUpdate([charged.id, refunded.id], { type: 'broker', account_id: main.id })),
    ).toMatchObject({ updated: 2 });
    expect(services.commissions.get(refunded.id)).toMatchObject({ type: 'broker', account_id: main.id });
    const originalOfRefundWithoutAccount = add.commissions({ type: 'unknown' });
    const refundWithoutAccountFollowsFreely = add.commissions({ original_amount: -5 });
    unwrap(
      services.refunds.link('commissions', refundWithoutAccountFollowsFreely.id, originalOfRefundWithoutAccount.id),
    );
    expect(unwrap(services.commissions.update(originalOfRefundWithoutAccount.id, { type: 'broker' }))).toMatchObject({
      type: 'broker',
    });
    expect(services.commissions.get(refundWithoutAccountFollowsFreely.id)?.type).toBe('broker');
  });

  it('a bulk update to Broker is rejected when the refund keeps its account for its currency: an account in USD skips the refund in EUR', () => {
    const { services, add, broker, black } = refundsSetup();
    const dollars = unwrap(services.accounts.create({ institution_id: broker.id, name: 'Dollars', currency: 'USD' }));
    const charged = add.commissions({ type: 'unknown', original_currency: 'USD' });
    const refunded = add.commissions({ original_amount: -5, original_currency: 'EUR', account_id: black.id });
    unwrap(services.refunds.link('commissions', refunded.id, charged.id));
    unwrap(services.commissions.update(charged.id, { account_id: null }));
    expect(
      services.commissions.batchUpdate([charged.id, refunded.id], { type: 'broker', account_id: dollars.id }),
    ).toEqual({
      ok: false,
      issues: [{ field: 'type', message: 'A refund of the commission is on an account that is not of a broker' }],
    });
    expect(services.commissions.get(charged.id)).toMatchObject({ type: 'unknown', account_id: null });
    expect(services.commissions.get(refunded.id)).toMatchObject({ type: 'unknown', account_id: black.id });
  });

  it('an External original takes no account from its refund, and a refund of Unknown linked to it stays Unknown', () => {
    const { services, add, black } = refundsSetup();
    for (const table of ['taxes', 'commissions'] as const) {
      const external = add[table]({ external: true });
      const onBlack = add[table]({ original_amount: -50, account_id: black.id });
      const unknown = add[table]({ original_amount: -20 });
      unwrap(services.refunds.link(table, onBlack.id, external.id));
      unwrap(services.refunds.link(table, unknown.id, external.id));
      expect(services[table].get(external.id), table).toMatchObject({ external: true, account_id: null });
      expect(services[table].get(onBlack.id), table).toMatchObject({ refund_of_id: external.id, account_id: black.id });
      expect(services[table].get(unknown.id), table).toMatchObject({
        refund_of_id: external.id,
        account_id: null,
        external: false,
      });
    }
  });
});
