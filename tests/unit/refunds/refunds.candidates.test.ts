import { describe, it, expect } from 'vitest';
import { refundsSetup, unwrap } from './helpers';

describe('RefundService.candidates', () => {
  it('the records that are not refunds, in the currency of the refund, dated no later, with a remainder not below it: the exact one first, then newest first', () => {
    const { services, expense, income } = refundsSetup();
    const back = expense({ date: '2026-03-14', original_amount: -50 });
    const larger = expense({ date: '2026-03-13', original_amount: 80 });
    const exactOld = expense({ date: '2026-03-01', original_amount: 50 });
    const exactNew = expense({ date: '2026-03-12', original_amount: 50 });
    const sameDay = expense({ date: '2026-03-14', original_amount: 200 });
    expense({ date: '2026-03-15', original_amount: 50, description: 'Later' });
    expense({ date: '2026-03-10', original_amount: 49.99, description: 'Smaller' });
    expense({ date: '2026-03-10', original_amount: 50, original_currency: 'USD', description: 'Other currency' });
    expense({ date: '2026-03-10', original_amount: -50, description: 'A refund' });
    income({ original_amount: 50 });

    const found = unwrap(services.refunds.candidates('expenses', back.id));

    expect(found.map((row) => row.id)).toEqual([exactNew.id, exactOld.id, sameDay.id, larger.id]);
    expect(found[0]).toEqual({
      id: exactNew.id,
      date: '2026-03-12',
      original_amount: 50,
      original_currency: 'EUR',
      description: null,
      label: 'Food',
      remainder: 50,
    });
  });

  it('the remainder counts the refunds already linked: a record given back in full is none, one given back in part is one for what is left', () => {
    const { services, expense } = refundsSetup();
    const bought = expense({ original_amount: 200 });
    expense({ original_amount: -50, refund_of_id: bought.id });
    const ids = (amount: number) => {
      const back = expense({ original_amount: amount });
      return unwrap(services.refunds.candidates('expenses', back.id)).map((row) => [row.id, row.remainder]);
    };

    expect(ids(-150)).toEqual([[bought.id, 150]]);
    expect(ids(-180)).toEqual([]);
    expense({ original_amount: -150, refund_of_id: bought.id });
    expect(ids(-1)).toEqual([]);
    // The refund itself does not count against its own original.
    const linked = expense({ original_amount: -1 });
    const other = expense({ original_amount: 1 });
    unwrap(services.refunds.link('expenses', linked.id, other.id));
    expect(unwrap(services.refunds.candidates('expenses', linked.id)).map((row) => row.id)).toEqual([other.id]);
  });

  it('a refund in another currency takes nothing from the remainder of its original', () => {
    const { services, expense } = refundsSetup();
    const bought = expense({ original_amount: 100 });
    const foreign = expense({ original_amount: -5, refund_of_id: bought.id });
    // The currency of a linked refund may be changed later: the link stays.
    unwrap(services.expenses.update(foreign.id, { original_amount: -5000, original_currency: 'USD' }));
    const back = expense({ original_amount: -100 });

    expect(unwrap(services.refunds.candidates('expenses', back.id)).map((row) => [row.id, row.remainder])).toEqual([
      [bought.id, 100],
    ]);
  });

  it('with a search, the matching records of any amount, still not refunds, in the currency of the refund, and dated no later', () => {
    const { services, expense } = refundsSetup();
    const back = expense({ date: '2026-03-14', original_amount: -50 });
    const small = expense({ original_amount: 10, description: 'Jacket' });
    const full = expense({ original_amount: 50, description: 'Jacket, again' });
    expense({ original_amount: -50, refund_of_id: full.id });
    expense({ date: '2026-03-15', original_amount: 50, description: 'Jacket later' });
    expense({ original_amount: 50, original_currency: 'USD', description: 'Jacket in dollars' });
    expense({ original_amount: -5, description: 'Jacket refund' });
    expense({ original_amount: 50, description: 'Shoes' });

    expect(unwrap(services.refunds.candidates('expenses', back.id, 'jacket')).map((row) => row.id)).toEqual([
      full.id,
      small.id,
    ]);
    expect(services.refunds.candidates('expenses', 999)).toEqual({
      ok: false,
      issues: [{ message: 'Not found id=999' }],
    });
    expect(services.refunds.candidates('expenses', small.id)).toMatchObject({ ok: false });
  });

  it('without a search, a refund with an account is offered the records on that account or without one; one without an account, every record', () => {
    const { services, expense, black, white } = refundsSetup();
    const onBlack = expense({ account_id: black.id, original_amount: 60 });
    const onWhite = expense({ account_id: white.id, original_amount: 70 });
    const unknown = expense({ original_amount: 80 });
    const ids = (input: Record<string, unknown>, search?: string) => {
      const back = expense({ original_amount: -50, ...input });
      return unwrap(services.refunds.candidates('expenses', back.id, search))
        .map((row) => row.id)
        .sort((a, b) => a - b);
    };
    expect(ids({ account_id: black.id })).toEqual([onBlack.id, unknown.id]);
    expect(ids({})).toEqual([onBlack.id, onWhite.id, unknown.id]);
  });

  it('with a search, the candidates are of any account', () => {
    const { services, expense, black, white } = refundsSetup();
    const onBlack = expense({ account_id: black.id, description: 'Shoes' });
    const onWhite = expense({ account_id: white.id, description: 'Shoes' });
    const unknown = expense({ description: 'Shoes' });
    const back = expense({ original_amount: -50, account_id: black.id });
    expect(
      unwrap(services.refunds.candidates('expenses', back.id, 'shoes'))
        .map((row) => row.id)
        .sort((a, b) => a - b),
    ).toEqual([onBlack.id, onWhite.id, unknown.id]);
  });

  it('a tax return or a refund of a commission with an account is also offered the External records', () => {
    const { services, add, black, white } = refundsSetup();
    for (const table of ['taxes', 'commissions'] as const) {
      const onBlack = add[table]({ account_id: black.id, original_amount: 60 });
      add[table]({ account_id: white.id, original_amount: 70 });
      const unknown = add[table]({ original_amount: 80 });
      const external = add[table]({ external: true, original_amount: 90 });
      const back = add[table]({ original_amount: -50, account_id: black.id });
      const ids = unwrap(services.refunds.candidates(table, back.id)).map((row) => row.id);
      expect(ids.sort(), table).toEqual([onBlack.id, unknown.id, external.id]);
    }
  });

  it('an External original says so, as a candidate and as the original of a linked refund', () => {
    const { services, add, black } = refundsSetup();
    for (const table of ['taxes', 'commissions'] as const) {
      const onBlack = add[table]({ account_id: black.id, original_amount: 60 });
      const external = add[table]({ external: true, original_amount: 90 });
      const back = add[table]({ original_amount: -50, account_id: black.id });
      const found = unwrap(services.refunds.candidates(table, back.id));
      expect(
        found.map((row) => [row.id, row.external]),
        table,
      ).toEqual([
        [external.id, true],
        [onBlack.id, undefined],
      ]);
      unwrap(services.refunds.link(table, back.id, external.id));
      expect(unwrap(services.refunds.of(table, back.id)).original, table).toMatchObject({
        id: external.id,
        external: true,
      });
    }
  });
});
