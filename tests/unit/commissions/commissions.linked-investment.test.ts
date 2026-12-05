import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { feesSetup } from '../fees/helpers';

describe('CommissionService investment of a commission linked to a dividend or an investment', () => {
  it('a commission created with a dividend or an investment is an investment, whatever was sent', () => {
    const { services, dividend, investment, commission } = feesSetup();
    const paid = dividend();
    const bought = investment();
    const onDividend = commission({ type: 'banking', investment: false, dividend_id: paid.id });
    const onInvestment = commission({ investment: false, investment_id: bought.id });
    expect([onDividend.investment, onInvestment.investment]).toEqual([true, true]);
    expect(services.commissions.get(onDividend.id)?.investment).toBe(true);
    expect(services.commissions.get(onInvestment.id)?.investment).toBe(true);
  });

  it('an update that links a commission, or switches the flag off on a linked one, leaves it an investment', () => {
    const { services, dividend, investment, commission } = feesSetup();
    const paid = dividend();
    const bought = investment();
    const one = commission({ type: 'banking' });
    const two = commission();
    expect(unwrap(services.commissions.update(one.id, { dividend_id: paid.id })).investment).toBe(true);
    expect(
      unwrap(services.commissions.update(two.id, { investment: false, investment_id: bought.id })).investment,
    ).toBe(true);
    expect(unwrap(services.commissions.update(one.id, { investment: false })).investment).toBe(true);
    expect(services.commissions.get(one.id)?.investment).toBe(true);
    expect(services.commissions.get(two.id)?.investment).toBe(true);
  });

  it('an update that sends a link as undefined leaves a linked commission an investment, and answers it so', () => {
    const { services, dividend, investment, commission } = feesSetup();
    const one = commission({ dividend_id: dividend().id });
    const two = commission({ investment_id: investment().id });
    const answer = unwrap(services.commissions.update(one.id, { dividend_id: undefined, investment: false }));
    expect(answer).toMatchObject({ dividend_id: one.dividend_id, investment: true });
    expect(services.commissions.get(one.id)?.investment).toBe(true);
    expect(
      unwrap(services.commissions.update(two.id, { investment_id: undefined, investment: false })).investment,
    ).toBe(true);
  });

  it('a batch update does not switch the flag off on a linked commission', () => {
    const { services, dividend, investment, commission } = feesSetup();
    const onDividend = commission({ type: 'banking', dividend_id: dividend().id });
    const onInvestment = commission({ investment_id: investment().id });
    const plain = commission({ investment: true });
    const ids = [onDividend.id, onInvestment.id, plain.id];
    expect(unwrap(services.commissions.batchUpdate(ids, { investment: false }))).toEqual({ updated: 3 });
    expect(ids.map((id) => services.commissions.get(id)?.investment)).toEqual([true, true, false]);
  });

  it('a commission added to the fees of a dividend or of an investment becomes an investment, with its refund', () => {
    const { services, dividend, investment, income, commission } = feesSetup();
    const [one, two, other] = [commission({ type: 'banking' }), commission(), commission()];
    const refund = commission({ original_amount: -1 });
    unwrap(services.refunds.link('commissions', refund.id, one.id));
    unwrap(services.fees.link('commissions', [one.id], 'dividends', dividend().id));
    unwrap(services.fees.link('commissions', [two.id], 'investments', investment().id));
    unwrap(services.fees.link('commissions', [other.id], 'incomes', income().id));
    const flags = [one, refund, two, other].map((row) => services.commissions.get(row.id)?.investment);
    expect(flags).toEqual([true, true, true, false]);
  });

  it('unlinking leaves the flag as it is, and an unlinked commission then takes the flag it is given', () => {
    const { services, dividend, investment, commission } = feesSetup();
    const one = commission({ dividend_id: dividend().id });
    const two = commission({ investment_id: investment().id });
    unwrap(services.fees.unlink('commissions', [one.id]));
    expect(services.commissions.get(one.id)).toMatchObject({ dividend_id: null, investment: true });
    expect(unwrap(services.commissions.update(one.id, { investment: false })).investment).toBe(false);
    // A patch that stops it being withheld unlinks it, and the flag it sends is kept.
    expect(unwrap(services.commissions.update(two.id, { withheld: false, investment: false }))).toMatchObject({
      investment_id: null,
      investment: false,
    });
    expect([commission({ investment: true }).investment, commission({ investment: false }).investment]).toEqual([
      true,
      false,
    ]);
  });

  it('a batch update that stops a linked commission being withheld unlinks it and keeps the flag it sends', () => {
    const { services, dividend, commission } = feesSetup();
    const one = commission({ dividend_id: dividend().id });
    unwrap(services.commissions.batchUpdate([one.id], { withheld: false, investment: false }));
    expect(services.commissions.get(one.id)).toMatchObject({ dividend_id: null, investment: false });
  });

  it('a broker commission is still always an investment', () => {
    const { services, commission } = feesSetup();
    const broker = commission({ type: 'broker', investment: false });
    expect(broker.investment).toBe(true);
    expect(unwrap(services.commissions.update(broker.id, { investment: false })).investment).toBe(true);
    unwrap(services.commissions.batchUpdate([broker.id], { investment: false }));
    expect(services.commissions.get(broker.id)?.investment).toBe(true);
  });

  it('a commission linked to a crypto investment keeps the investment value it was sent with', () => {
    const { services, cryptoInvestment, commission } = feesSetup();
    const bought = cryptoInvestment();
    const plain = commission({ crypto_investment_id: bought.id });
    const marked = commission({ investment: true, crypto_investment_id: bought.id });
    expect([plain.investment, marked.investment]).toEqual([false, true]);
    const linked = commission();
    unwrap(services.fees.link('commissions', [linked.id], 'crypto_investments', bought.id));
    expect(services.commissions.get(linked.id)?.investment).toBe(false);
  });
});
