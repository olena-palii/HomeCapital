import { describe, it, expect } from 'vitest';
import { refundsSetup, TABLES, unwrap } from './helpers';

describe('RefundService: the original of a refund', () => {
  it('link points a refund at a record of its table, and unlink takes the original away', () => {
    const { services, expense } = refundsSetup();
    const bought = expense({ original_amount: 200 });
    const back = expense({ original_amount: -50 });

    expect(services.refunds.link('expenses', back.id, bought.id)).toEqual({ ok: true, data: undefined });
    expect(services.expenses.get(back.id)?.refund_of_id).toBe(bought.id);
    expect(services.refunds.unlink('expenses', [back.id])).toEqual({ ok: true, data: 1 });
    expect(services.expenses.get(back.id)?.refund_of_id).toBeNull();
  });

  it('link is rejected for a refund that is not negative, an original that is a refund, and an id of no record; it replaces the original', () => {
    const { services, expense } = refundsSetup();
    const [bought, other, zero] = [expense(), expense(), expense({ original_amount: 0 })];
    const [back, more] = [expense({ original_amount: -50 }), expense({ original_amount: -10 })];
    const link = (refund: number, original: number) => services.refunds.link('expenses', refund, original);

    expect(link(other.id, bought.id)).toEqual({
      ok: false,
      issues: [{ field: 'refund_of_id', message: 'Only a refund is linked to the expense it gives back' }],
    });
    expect(link(zero.id, bought.id)).toMatchObject({ ok: false });
    expect(link(back.id, more.id)).toEqual({
      ok: false,
      issues: [{ field: 'refund_of_id', message: 'A refund is linked to an expense that is not a refund' }],
    });
    expect(link(back.id, back.id)).toMatchObject({ ok: false });
    expect(link(back.id, 999)).toEqual({ ok: false, issues: [{ field: 'refund_of_id', message: 'Not found id=999' }] });
    expect(link(999, bought.id)).toEqual({ ok: false, issues: [{ message: 'Not found id=999' }] });
    expect(services.refunds.unlink('expenses', [999])).toEqual({
      ok: false,
      issues: [{ message: 'Not found id=999' }],
    });

    unwrap(link(back.id, bought.id));
    unwrap(link(back.id, zero.id));
    expect(services.expenses.get(back.id)?.refund_of_id).toBe(zero.id);
    // An original with a refund is no refund itself, so it takes no original.
    expect(link(more.id, back.id)).toMatchObject({ ok: false });
  });

  it('works in each of the five tables, and create and update take refund_of_id', () => {
    const { services, add } = refundsSetup();
    for (const table of TABLES) {
      const service = services[table];
      const original = add[table]();
      const back = add[table]({ original_amount: -40 });
      unwrap(services.refunds.link(table, back.id, original.id));
      expect(service.get(back.id)?.refund_of_id, table).toBe(original.id);
      const created = add[table]({ original_amount: -5, refund_of_id: original.id });
      expect(created.refund_of_id, table).toBe(original.id);
      expect(service.update(created.id, { refund_of_id: null }), table).toMatchObject({ data: { refund_of_id: null } });
      expect(
        service.create({ ...created, id: undefined, original_amount: 5, refund_of_id: original.id } as never),
      ).toMatchObject({
        ok: false,
      });
    }
  });

  it('a refund that stops being negative loses its original, an original that becomes a refund loses its refunds, and a deleted original leaves them', () => {
    const { services, expense } = refundsSetup();
    const [first, second, third] = [expense(), expense(), expense()];
    const [a, b, c, d] = [-1, -2, -3, -4].map((original_amount) => expense({ original_amount }));
    const of = (id: number) => services.expenses.get(id)?.refund_of_id;
    unwrap(services.refunds.link('expenses', a.id, first.id));
    unwrap(services.refunds.link('expenses', b.id, first.id));
    unwrap(services.refunds.link('expenses', c.id, second.id));
    unwrap(services.refunds.link('expenses', d.id, third.id));

    expect(unwrap(services.expenses.update(a.id, { original_amount: 1 })).refund_of_id).toBeNull();
    unwrap(services.expenses.update(first.id, { original_amount: -100 }));
    expect(of(b.id)).toBeNull();
    unwrap(services.expenses.delete(second.id));
    expect(services.expenses.get(c.id)).toMatchObject({ refund_of_id: null, original_amount: -3 });
    unwrap(services.expenses.batchDelete([third.id]));
    expect(services.expenses.get(d.id)).toMatchObject({ refund_of_id: null });
  });

  it('a link stays whatever currency, date, or amount either end is changed to', () => {
    const { services, expense } = refundsSetup();
    const bought = expense({ original_amount: 200 });
    const back = expense({ original_amount: -150 });
    unwrap(services.refunds.link('expenses', back.id, bought.id));

    unwrap(services.expenses.update(bought.id, { original_amount: 120, original_currency: 'USD', date: '2026-03-12' }));
    unwrap(services.expenses.update(back.id, { original_amount: -500, date: '2026-01-01' }));

    expect(services.expenses.get(back.id)?.refund_of_id).toBe(bought.id);
  });

  it('linked filters the refunds by their original; any other record is in neither answer', () => {
    const { services, expense } = refundsSetup();
    const bought = expense();
    const linked = expense({ original_amount: -1, refund_of_id: bought.id });
    const free = expense({ original_amount: -2 });
    const ids = (value?: boolean) =>
      services.expenses.list({ linked: value, sortBy: 'id', sortOrder: 'asc' }).items.map((row) => row.id);
    expect(ids(true)).toEqual([linked.id]);
    expect(ids(false)).toEqual([free.id]);
    expect(ids()).toEqual([bought.id, linked.id, free.id]);
  });

  it('linked reads the original of a refund of a fee, and the record of a commission or a withholding tax that is not one', () => {
    const { services, add, income } = refundsSetup();
    const paid = income();
    for (const table of ['commissions', 'taxes'] as const) {
      const charged = add[table]();
      unwrap(services.fees.link(table, [charged.id], 'incomes', paid.id));
      const pending = add[table]();
      const back = add[table]({ original_amount: -1, refund_of_id: pending.id });
      const lone = add[table]({ original_amount: -2 });
      const ids = (value: boolean) =>
        services[table].list({ linked: value, sortBy: 'id', sortOrder: 'asc' }).items.map((row) => row.id);
      expect(ids(true), table).toEqual([charged.id, back.id]);
      expect(ids(false), table).toEqual([pending.id, lone.id]);
    }
    // A tax that is not a withholding tax takes no record: it is in neither answer.
    const advance = add.taxes({ withheld: false });
    expect(services.taxes.list({ linked: false }).items.map((row) => row.id)).not.toContain(advance.id);
    expect(services.taxes.list({ linked: true }).items.map((row) => row.id)).not.toContain(advance.id);
  });

  it('export, import, and a bulk update of a table neither read nor write the original', () => {
    const { services, expense } = refundsSetup();
    const bought = expense();
    const back = expense({ original_amount: -1, refund_of_id: bought.id });
    expect(services.expenses.export({}, ['refund_of_id'] as never)).toMatchObject({ ok: false });
    expect(services.expenses.describe().importFields.optional).not.toContain('refund_of_id');
    expect(services.expenses.batchUpdate([back.id], { refund_of_id: null })).toMatchObject({ ok: false });
    expect(services.expenses.get(back.id)?.refund_of_id).toBe(bought.id);
  });
});
