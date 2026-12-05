import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { feesSetup } from './helpers';

describe('FeeService: the link of a fee', () => {
  it('a commission linked to a transfer is among the fees of that transfer, and unlinked it is not', () => {
    const { services, transfer, commission, feesOf } = feesSetup();
    const moved = transfer();
    const fee = commission();
    expect(feesOf('transfers', moved.id)).toEqual([]);
    expect(unwrap(services.fees.link('commissions', [fee.id], 'transfers', moved.id))).toBe(1);
    expect(feesOf('transfers', moved.id)).toEqual([['commission', fee.id]]);
    expect(services.commissions.get(fee.id)).toMatchObject({ transfer_id: moved.id });
    expect(unwrap(services.fees.unlink('commissions', [fee.id]))).toBe(1);
    expect(feesOf('transfers', moved.id)).toEqual([]);
    expect(services.commissions.get(fee.id)).toMatchObject({ transfer_id: null });
  });

  it('a commission and a tax go with a record of each of the five tables, and a record has several of both', () => {
    const { services, income, transfer, investment, cryptoInvestment, dividend, commission, tax, feesOf } = feesSetup();
    const records = {
      incomes: income().id,
      transfers: transfer().id,
      investments: investment().id,
      crypto_investments: cryptoInvestment().id,
      dividends: dividend().id,
    };
    for (const [table, id] of Object.entries(records) as [keyof typeof records, number][]) {
      const fees = [commission().id, commission().id];
      const taxes = [tax().id, tax().id];
      expect(unwrap(services.fees.link('commissions', fees, table, id))).toBe(2);
      expect(unwrap(services.fees.link('taxes', taxes, table, id))).toBe(2);
      expect(feesOf(table, id)).toEqual([
        ['commission', fees[0]],
        ['commission', fees[1]],
        ['tax', taxes[0]],
        ['tax', taxes[1]],
      ]);
    }
  });

  it('link replaces the record a fee had, and a record or a fee that does not exist is not found', () => {
    const { services, income, transfer, commission, feesOf } = feesSetup();
    const [paid, moved, fee] = [income(), transfer(), commission()];
    unwrap(services.fees.link('commissions', [fee.id], 'incomes', paid.id));
    unwrap(services.fees.link('commissions', [fee.id], 'transfers', moved.id));
    expect(feesOf('incomes', paid.id)).toEqual([]);
    expect(feesOf('transfers', moved.id)).toEqual([['commission', fee.id]]);
    expect(services.commissions.get(fee.id)).toMatchObject({ income_id: null, transfer_id: moved.id });
    expect(services.fees.link('commissions', [fee.id], 'transfers', 999)).toEqual({
      ok: false,
      issues: [{ message: 'Not found id=999' }],
    });
    expect(services.fees.link('commissions', [fee.id, 998], 'transfers', moved.id)).toEqual({
      ok: false,
      issues: [{ message: 'Not found id=998' }],
    });
    expect(services.fees.unlink('taxes', [997])).toEqual({ ok: false, issues: [{ message: 'Not found id=997' }] });
    expect(services.fees.of('transfers', 999)).toEqual({ ok: false, issues: [{ message: 'Not found id=999' }] });
    // Nothing was written by the failed calls.
    expect(feesOf('transfers', moved.id)).toEqual([['commission', fee.id]]);
  });

  it('linking changes nothing else of a fee but makes a commission of an investment one, and a fee goes with a record of any date, currency, and type', () => {
    const { services, investment, tax, feesOf } = feesSetup();
    const bought = investment();
    services.commissions.import([
      ['date', 'original_amount', 'original_currency', 'type'],
      ['2025-01-05', '3', 'USD', 'ATM'],
    ]);
    const before = services.commissions.get(services.commissions.list().items[0].id)!;
    const fee = before;
    const paid = tax({ date: '2024-02-02', original_currency: 'GBP', type: 'military' });
    unwrap(services.fees.link('commissions', [fee.id], 'investments', bought.id));
    unwrap(services.fees.link('taxes', [paid.id], 'investments', bought.id));
    // The link is a write of the row, so only the time of its last write may move with it. A commission linked to an
    // investment is an investment.
    expect(services.commissions.get(fee.id)).toEqual({
      ...before,
      investment_id: bought.id,
      investment: true,
      updated_at: expect.any(Number) as number,
    });
    expect(services.commissions.get(fee.id)).toMatchObject({ origin: 'imported' });
    expect(feesOf('investments', bought.id)).toEqual([
      ['tax', paid.id],
      ['commission', fee.id],
    ]);
  });

  it('a deleted record leaves its fees, linked to nothing, also in a batch delete', () => {
    const { services, income, transfer, investment, cryptoInvestment, dividend, commission, tax } = feesSetup();
    const records = {
      incomes: income().id,
      transfers: transfer().id,
      investments: investment().id,
      crypto_investments: cryptoInvestment().id,
      dividends: dividend().id,
    };
    const fees: number[] = [];
    const taxes: number[] = [];
    for (const [table, id] of Object.entries(records) as [keyof typeof records, number][]) {
      fees.push(commission().id);
      taxes.push(tax().id);
      unwrap(services.fees.link('commissions', [fees[fees.length - 1]], table, id));
      unwrap(services.fees.link('taxes', [taxes[taxes.length - 1]], table, id));
    }
    expect(unwrap(services.incomes.batchDelete([records.incomes]))).toMatchObject({ deleted: 1, failed: 0 });
    expect(unwrap(services.transfers.batchDelete({}))).toMatchObject({ deleted: 1, failed: 0 });
    expect(unwrap(services.investments.batchDelete([records.investments]))).toMatchObject({ deleted: 1 });
    expect(unwrap(services.cryptoInvestments.batchDelete({}))).toMatchObject({ deleted: 1, failed: 0 });
    expect(unwrap(services.dividends.batchDelete({}))).toMatchObject({ deleted: 1, failed: 0 });
    const none = {
      income_id: null,
      transfer_id: null,
      investment_id: null,
      crypto_investment_id: null,
      dividend_id: null,
    };
    for (const id of fees) expect(services.commissions.get(id)).toMatchObject(none);
    for (const id of taxes) expect(services.taxes.get(id)).toMatchObject(none);
    expect(services.commissions.list({ linked: true }).total).toBe(0);
  });

  it('counts the commissions and the taxes of the selected records', () => {
    const { services, transfer, commission, tax } = feesSetup();
    const [first, second, third] = [transfer(), transfer({ sent_amount: 200, received_amount: 200 }), transfer()];
    unwrap(services.fees.link('commissions', [commission().id, commission().id], 'transfers', first.id));
    unwrap(services.fees.link('taxes', [tax().id], 'transfers', first.id));
    unwrap(services.fees.link('commissions', [commission().id], 'transfers', second.id));
    expect(services.fees.counts('transfers', [first.id])).toEqual({ commissions: 2, taxes: 1 });
    expect(services.fees.counts('transfers', [first.id, second.id])).toEqual({ commissions: 3, taxes: 1 });
    expect(services.fees.counts('transfers', [third.id])).toEqual({ commissions: 0, taxes: 0 });
    expect(services.fees.counts('transfers', { excludeIds: [first.id] })).toEqual({ commissions: 1, taxes: 0 });
    expect(services.fees.counts('transfers', [])).toEqual({ commissions: 0, taxes: 0 });
  });

  it('links a fee and a record of different accounts and changes neither account', () => {
    const { services, income, commission, black, white } = feesSetup();
    const paid = income({ account_id: white.id });
    const fee = commission({ account_id: black.id });
    const plain = commission();
    expect(unwrap(services.fees.link('commissions', [fee.id, plain.id], 'incomes', paid.id))).toBe(2);
    expect(services.commissions.get(fee.id)).toMatchObject({ income_id: paid.id, account_id: black.id });
    expect(services.commissions.get(plain.id)).toMatchObject({ income_id: paid.id, account_id: null });
    expect(services.incomes.get(paid.id)?.account_id).toBe(white.id);
  });
});
