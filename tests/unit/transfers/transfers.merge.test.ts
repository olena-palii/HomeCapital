import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { addRate, addTransfer, issuesOf, received, sent, setup, sidesOf } from './helpers';
import { linksSetup } from '../transaction-links/helpers';

const OTHER_SIDE = 'A transfer is merged with a transfer of the other side';

function searchSetup() {
  const { services, black, white } = setup();
  const out = addTransfer(services, sent(black.id, { sent_date: '2026-01-10' }));
  const incoming = (date: string, description: string) =>
    addTransfer(services, received(white.id, { received_date: date, received_description: description }));
  const late = incoming('2026-03-01', 'salary');
  incoming('2026-03-02', 'gift');
  incoming('2026-01-05', 'salary early');
  const both = addTransfer(services, { ...sent(black.id, { sent_description: 'salary' }), ...received(white.id) });
  return { services, out, late, both };
}

describe('TransferService.candidates', () => {
  it('of an outgoing transfer are the incoming ones up to 10 days after it; of an incoming one the outgoing ones up to 10 days before', () => {
    const { services, black, white } = setup();
    const out = addTransfer(services, sent(black.id, { sent_date: '2026-01-10' }));
    const incoming = (date: string) => addTransfer(services, received(white.id, { received_date: date })).id;
    const before = incoming('2026-01-08');
    const sameDay = incoming('2026-01-10');
    const last = incoming('2026-01-20');
    const late = incoming('2026-01-22');
    const otherOut = addTransfer(services, sent(black.id, { sent_date: '2026-01-11' }));
    addTransfer(services, {
      ...sent(white.id, { sent_date: '2026-01-11' }),
      ...received(black.id, { received_date: '2026-01-11' }),
    });
    const ids = (id: number) =>
      unwrap(services.transfers.candidates(id))
        .map((row) => row.id)
        .sort((a, b) => a - b);
    expect(ids(out.id)).toEqual([sameDay, last]);
    expect(ids(last)).toEqual([out.id, otherOut.id]);
    expect(ids(before)).toEqual([]);
    expect(ids(late)).toEqual([]);
  });

  it('are within 10% of the amount, never received above sent in one currency, closest amount first, then closest date', () => {
    const { services, black, white } = setup();
    const out = addTransfer(services, sent(black.id));
    const incoming = (values: Record<string, unknown>) => addTransfer(services, received(white.id, values)).id;
    incoming({ received_amount: 89.99 });
    incoming({ received_amount: 100.5 });
    const edge = incoming({ received_amount: 90 });
    const exactLater = incoming({ received_date: '2026-03-12' });
    const exact = incoming({ received_date: '2026-03-11' });
    const near = incoming({ received_amount: 99 });
    const rows = unwrap(services.transfers.candidates(out.id));
    expect(rows.map((row) => row.id)).toEqual([exact, exactLater, near, edge]);
    expect(rows[0]).toMatchObject({ to_account: 'Monobank - White', received_amount: 100, approx_amount: null });
  });

  it('of an incoming transfer sent the received amount or up to 10% above it', () => {
    const { services, black, white } = setup();
    const got = addTransfer(services, received(white.id, { received_amount: 95, received_date: '2026-02-20' }));
    const outgoing = (amount: number) =>
      addTransfer(services, sent(black.id, { sent_amount: amount, sent_date: '2026-02-19' })).id;
    outgoing(94);
    outgoing(105);
    const more = outgoing(104);
    const same = outgoing(95);
    expect(unwrap(services.transfers.candidates(got.id)).map((row) => row.id)).toEqual([same, more]);
  });

  it('are exactly 10% away too, where the float difference is a bit above, and never on the account of the transfer in one currency', () => {
    const { services, black, white } = setup();
    const out = addTransfer(services, sent(black.id, { sent_amount: 10.3 }));
    const differenceAboveTenPercentAsAFloat = 9.27;
    const edge = addTransfer(services, received(white.id, { received_amount: differenceAboveTenPercentAsAFloat })).id;
    addTransfer(services, received(black.id, { received_amount: 10.3 }));
    const koruna = addTransfer(services, received(black.id, { received_amount: 250, received_currency: 'CZK' })).id;
    expect(unwrap(services.transfers.candidates(out.id)).map((row) => row.id)).toEqual([edge]);
    expect(unwrap(services.transfers.candidates(out.id, '250')).map((row) => row.id)).toEqual([koruna]);
  });

  it('in another currency are compared by the stored rate of their date, and carry the amount in the currency of the transfer', () => {
    const { services, black, white } = setup();
    addRate(services, '2026-03-10', 'USD', 'EUR', 0.5);
    addRate(services, '2026-03-12', 'USD', 'EUR', 0.4);
    const out = addTransfer(services, sent(black.id));
    const incoming = (values: Record<string, unknown>) => addTransfer(services, received(white.id, values)).id;
    const dollars = (amount: number, date = '2026-03-10') =>
      incoming({ received_amount: amount, received_currency: 'USD', received_date: date });
    const hundredUsdIsFiftyEur = dollars(100);
    dollars(179);
    const zlotyWithoutStoredRate = incoming({ received_amount: 100, received_currency: 'PLN' });
    const above = dollars(218);
    const below = dollars(190);
    const euro = incoming({ received_amount: 98 });
    const hundredEurByTheRateOfItsOwnDate = dollars(250, '2026-03-12');
    const later = hundredEurByTheRateOfItsOwnDate;
    const rows = unwrap(services.transfers.candidates(out.id));
    expect(rows.map((row) => row.id)).not.toContain(hundredUsdIsFiftyEur);
    expect(rows.map((row) => row.id)).not.toContain(zlotyWithoutStoredRate);
    expect(rows.map((row) => [row.id, row.approx_amount])).toEqual([
      [later, 100],
      [euro, null],
      [below, 95],
      [above, 109],
    ]);
  });

  it('with search are not limited by the amount, but in one currency still never received above sent', () => {
    const { services, black, white } = setup();
    addRate(services, '2026-03-10', 'USD', 'EUR', 0.5);
    const out = addTransfer(services, sent(black.id));
    const incoming = (values: Record<string, unknown>) =>
      addTransfer(services, received(white.id, { received_description: 'fee kept', ...values })).id;
    incoming({ received_amount: 120 });
    const small = incoming({ received_amount: 40 });
    const dollars = incoming({ received_amount: 100, received_currency: 'USD' });
    const zloty = incoming({ received_amount: 100, received_currency: 'PLN' });
    expect(unwrap(services.transfers.candidates(out.id))).toEqual([]);
    const rows = unwrap(services.transfers.candidates(out.id, 'fee kept'));
    expect(rows.map((row) => [row.id, row.approx_amount])).toEqual([
      [dollars, 50],
      [small, null],
      [zloty, null],
    ]);
  });

  it('with search also give matching transfers outside the 10 days; a transfer with both sides has none', () => {
    const { services, out, late, both } = searchSetup();
    expect(unwrap(services.transfers.candidates(out.id))).toEqual([]);
    expect(unwrap(services.transfers.candidates(out.id, 'salary')).map((row) => row.id)).toEqual([late.id]);
    expect(unwrap(services.transfers.candidates(both.id, 'salary'))).toEqual([]);
  });

  it('with search also look for the text in the account, as the tables name it', () => {
    const { services, out } = searchSetup();
    expect(unwrap(services.transfers.candidates(out.id, 'mono')).length).toBe(2);
    expect(unwrap(services.transfers.candidates(out.id, 'bank - whi')).length).toBe(2);
    expect(unwrap(services.transfers.candidates(out.id, 'wallet'))).toEqual([]);
    expect(issuesOf(services.transfers.candidates(9999))).toEqual([[undefined, 'Not found id=9999']]);
  });
});

describe('TransferService.merge', () => {
  it('keeps the record with the earlier date, deletes the other, and the kept one has both sides, in either order of the ids', () => {
    for (const order of ['out first', 'in first'] as const) {
      const { services, black, white } = setup();
      const koruna = { received_date: '2026-03-12', received_amount: 2500, received_currency: 'CZK' };
      const incoming = addTransfer(services, received(white.id, { ...koruna, received_description: 'got' }));
      const out = addTransfer(services, sent(black.id, { sent_description: 'sent' }));
      const merged = unwrap(
        order === 'out first'
          ? services.transfers.merge(out.id, incoming.id)
          : services.transfers.merge(incoming.id, out.id),
      );
      expect(merged).toMatchObject({
        id: out.id,
        date: '2026-03-10',
        ...sent(black.id, { sent_description: 'sent' }),
        ...received(white.id, { ...koruna, received_description: 'got' }),
      });
      expect(services.transfers.get(incoming.id)).toBeNull();
      expect(services.transfers.list().total).toBe(1);
      const convertedAmountsMovedWithTheSide = services.transfers.list({ currency: 'EUR' }).items[0];
      expect(convertedAmountsMovedWithTheSide).toMatchObject({ sent_converted: 100 });
    }
  });

  it('on equal dates keeps the smaller id', () => {
    const { services, black, white } = setup();
    const incoming = addTransfer(services, received(white.id));
    const out = addTransfer(services, sent(black.id));
    const merged = unwrap(services.transfers.merge(out.id, incoming.id));
    expect(merged).toMatchObject({ id: incoming.id, ...sent(black.id), ...received(white.id) });
    expect(services.transfers.get(out.id)).toBeNull();
  });

  it('makes an ATM of an account of Cash and another one, else an fx for two currencies and a transfer for one, whatever the types were', () => {
    const { services, black, white, wallet, safe } = setup();
    const pair = (outInput: object, inInput: object, to = white.id, from = black.id) => {
      const out = addTransfer(services, { ...sent(from), ...outInput });
      const incoming = addTransfer(services, { ...received(to, { received_date: '2026-03-11' }), ...inInput });
      return unwrap(services.transfers.merge(out.id, incoming.id));
    };
    expect(pair({}, { type: 'fx' }).type).toBe('transfer');
    expect(pair({ type: 'fx' }, {}).type).toBe('transfer');
    expect(pair({ type: 'fx' }, { received_currency: 'USD' }).type).toBe('fx');
    expect(pair({}, { received_currency: 'USD' }).type).toBe('fx');
    const cashOnOneSideOnlyInEitherDirection = [
      pair({}, {}, wallet.id),
      pair({ type: 'fx' }, { received_currency: 'USD' }, wallet.id),
      pair({}, {}, white.id, wallet.id),
    ];
    expect(cashOnOneSideOnlyInEitherDirection.map((merged) => merged.type)).toEqual(['atm', 'atm', 'atm']);
    const twoBankOrTwoCashAccounts = [
      pair({ type: 'atm' }, { type: 'atm' }),
      pair({ type: 'atm' }, { received_currency: 'USD' }, safe.id, wallet.id),
    ];
    expect(twoBankOrTwoCashAccounts.map((merged) => merged.type)).toEqual(['transfer', 'fx']);
  });

  it('rejects the same side, a transfer with both sides, the transfer itself, an unknown id, and a result that breaks a rule, and changes nothing', () => {
    const { services, black, white } = setup();
    const out = addTransfer(services, sent(black.id));
    const out2 = addTransfer(services, sent(white.id));
    const early = addTransfer(services, received(white.id, { received_date: '2026-03-08' }));
    const both = addTransfer(services, { ...sent(black.id), ...received(white.id) });
    const merge = (a: number, b: number) => issuesOf(services.transfers.merge(a, b));
    expect(merge(out.id, out2.id)).toEqual([[undefined, OTHER_SIDE]]);
    expect(merge(out.id, out.id)).toEqual([[undefined, OTHER_SIDE]]);
    expect(merge(out.id, both.id)).toEqual([[undefined, 'Transfer has both sides']]);
    expect(merge(both.id, early.id)).toEqual([[undefined, 'Transfer has both sides']]);
    expect(merge(out.id, 9999)).toEqual([[undefined, 'Not found id=9999']]);
    expect(merge(out.id, early.id)).toEqual([
      ['received_date', 'Received date cannot be more than 1 day before the sent date'],
    ]);
    expect(services.transfers.list().total).toBe(4);
    expect(services.transfers.get(out.id)).toMatchObject({ to_account_id: null, received_date: null });
  });
});

describe('TransferService: a side received 1 day before', () => {
  it('the candidates of Merge keep a side received 1 day before the sent date, with a search text too, and none received 2 days before', () => {
    const { services, black, white } = setup();
    const out = addTransfer(services, sent(black.id, { sent_date: '2026-01-10' }));
    const dayBefore = addTransfer(services, received(white.id, { received_date: '2026-01-09' })).id;
    const twoBefore = addTransfer(services, received(white.id, { received_date: '2026-01-08' })).id;
    const ids = (id: number, search?: string) =>
      unwrap(services.transfers.candidates(id, search))
        .map((row) => row.id)
        .sort((a, b) => a - b);

    expect(ids(out.id)).toEqual([dayBefore]);
    expect(ids(out.id, '100')).toEqual([dayBefore]);
    expect(ids(dayBefore)).toEqual([out.id]);
    expect(ids(twoBefore)).toEqual([]);
  });

  it('Merge of an incoming side dated 1 day before the outgoing one makes the transfer, and 2 days before is rejected', () => {
    const { services, black, white } = setup();
    const out = addTransfer(services, sent(black.id));
    const dayBefore = addTransfer(services, received(white.id, { received_date: '2026-03-09' }));
    const other = addTransfer(services, sent(black.id, { sent_date: '2026-03-11' }));

    expect(unwrap(services.transfers.merge(out.id, dayBefore.id))).toMatchObject({
      sent_date: '2026-03-10',
      received_date: '2026-03-09',
    });
    const twoBefore = addTransfer(services, received(white.id, { received_date: '2026-03-09' }));
    expect(issuesOf(services.transfers.merge(other.id, twoBefore.id))).toEqual([
      ['received_date', 'Received date cannot be more than 1 day before the sent date'],
    ]);
  });
});

describe('TransferService.split', () => {
  it('moves the incoming side to a new transfer of the same type; a transfer with one side is rejected', () => {
    const { services, black, white } = setup();
    const koruna = { received_date: '2026-03-12', received_amount: 2500, received_currency: 'CZK' };
    const full = addTransfer(services, {
      ...sent(black.id, { sent_description: 'to koruna' }),
      ...received(white.id, { ...koruna, received_description: 'from euro' }),
      type: 'fx',
    });
    const { from, to } = unwrap(services.transfers.split(full.id));
    expect(sidesOf(from)).toEqual({
      type: 'fx',
      ...sent(black.id, { sent_description: 'to koruna' }),
      to_account_id: null,
      received_date: null,
      received_amount: null,
      received_currency: null,
      received_description: null,
    });
    expect(from.id).toBe(full.id);
    expect(sidesOf(to)).toEqual({
      type: 'fx',
      from_account_id: null,
      sent_date: null,
      sent_amount: null,
      sent_currency: null,
      sent_description: null,
      ...received(white.id, { ...koruna, received_description: 'from euro' }),
    });
    expect(to.date).toBe('2026-03-12');
    expect(issuesOf(services.transfers.split(from.id))).toEqual([[undefined, 'Transfer has one side']]);
    expect(issuesOf(services.transfers.split(9999))).toEqual([[undefined, 'Not found id=9999']]);
  });

  it('a merge that is split gives the two transfers back as they were, descriptions too', () => {
    const { services, black, white } = setup();
    const out = addTransfer(services, sent(black.id, { sent_description: 'sent' }));
    const incoming = addTransfer(
      services,
      received(white.id, { received_date: '2026-03-12', received_amount: 99.5, received_description: 'got' }),
    );
    const merged = unwrap(services.transfers.merge(out.id, incoming.id));
    const { from, to } = unwrap(services.transfers.split(merged.id));
    expect(sidesOf(from)).toEqual(sidesOf(out));
    expect(sidesOf(to)).toEqual(sidesOf(incoming));
  });
});

describe('TransferService.merge and split of sides made of transactions', () => {
  it('merge keeps the transaction of each side, and split gives them back', () => {
    const { services, tx, link } = linksSetup();
    const out = link('To savings', 'transfers', { sent_amount: 300 });
    const incoming = link('Dividend', 'transfers', { received_amount: 30 });

    const merged = unwrap(services.transfers.merge(out.id, incoming.id));
    expect(merged).toMatchObject({
      sent_transaction_id: tx('To savings'),
      received_transaction_id: tx('Dividend'),
    });

    const { from, to } = unwrap(services.transfers.split(merged.id));
    expect(from).toMatchObject({ sent_transaction_id: tx('To savings'), received_transaction_id: null });
    expect(to).toMatchObject({ sent_transaction_id: null, received_transaction_id: tx('Dividend') });
  });
});
