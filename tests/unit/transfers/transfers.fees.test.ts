import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { feesSetup, received, sent } from '../fees/helpers';

describe('TransferService: the fees of merged and split transfers', () => {
  it('merge gives the kept transfer the fees of both, and its hidden fee appears', () => {
    const { services, black, white, commission, tax, feesOf } = feesSetup();
    const out = unwrap(services.transfers.create(sent(black.id, { sent_amount: 1000 })));
    const into = unwrap(services.transfers.create(received(white.id, { received_amount: 985 })));
    const [ofOut, ofInto, due] = [commission(), commission(), tax()];
    unwrap(services.fees.link('commissions', [ofOut.id], 'transfers', out.id));
    unwrap(services.fees.link('commissions', [ofInto.id], 'transfers', into.id));
    unwrap(services.fees.link('taxes', [due.id], 'transfers', into.id));
    const merged = unwrap(services.transfers.merge(into.id, out.id));
    expect(feesOf('transfers', merged.id)).toEqual([
      ['commission', ofOut.id],
      ['commission', ofInto.id],
      ['tax', due.id],
      ['hidden', null],
    ]);
    expect(services.commissions.list({ linked: false }).total).toBe(0);
  });

  it('split sends a fee with the side of its currency, else of its date, else with the sent side', () => {
    const { services, transfer, commission, tax, feesOf } = feesSetup();
    const link = (id: number, fees: { id: number }[], kind: 'commissions' | 'taxes' = 'commissions') =>
      unwrap(
        services.fees.link(
          kind,
          fees.map((fee) => fee.id),
          'transfers',
          id,
        ),
      );
    // Two currencies: by the currency, whatever the date; a third currency goes by the date.
    const exchanged = transfer({
      sent_date: '2026-03-05',
      received_date: '2026-03-10',
      received_amount: 110,
      received_currency: 'USD',
    });
    const inSent = commission({ original_currency: 'EUR' });
    const inReceived = commission({ date: '2026-03-05', original_currency: 'USD' });
    const thirdOnReceived = tax({ original_currency: 'GBP' });
    const thirdOnSent = tax({ date: '2026-03-05', original_currency: 'GBP' });
    const thirdElsewhere = tax({ date: '2026-03-07', original_currency: 'GBP' });
    link(exchanged.id, [inSent, inReceived]);
    link(exchanged.id, [thirdOnReceived, thirdOnSent, thirdElsewhere], 'taxes');
    const first = unwrap(services.transfers.split(exchanged.id));
    expect(feesOf('transfers', first.from.id)).toEqual([
      ['tax', thirdOnSent.id],
      ['tax', thirdElsewhere.id],
      ['commission', inSent.id],
    ]);
    expect(feesOf('transfers', first.to.id)).toEqual([
      ['commission', inReceived.id],
      ['tax', thirdOnReceived.id],
    ]);
    // One currency: by the date.
    const delayed = transfer({ sent_date: '2026-03-05', received_date: '2026-03-10' });
    const onSent = commission({ date: '2026-03-05' });
    const onReceived = commission({ date: '2026-03-10' });
    const between = commission({ date: '2026-03-07' });
    link(delayed.id, [onSent, onReceived, between]);
    const second = unwrap(services.transfers.split(delayed.id));
    expect(feesOf('transfers', second.from.id)).toEqual([
      ['commission', onSent.id],
      ['commission', between.id],
    ]);
    expect(feesOf('transfers', second.to.id)).toEqual([['commission', onReceived.id]]);
    // One currency on one date: all with the sent side.
    const sameDay = transfer();
    const fees = [commission(), commission()];
    link(sameDay.id, fees);
    const third = unwrap(services.transfers.split(sameDay.id));
    expect(feesOf('transfers', third.from.id)).toEqual(fees.map((fee) => ['commission', fee.id]));
    expect(feesOf('transfers', third.to.id)).toEqual([]);
  });

  it('a refund linked to its fee goes where the fee goes when a transfer is split or merged, whatever its own date', () => {
    const { services, transfer, commission } = feesSetup();
    const moved = transfer({ sent_date: '2026-03-05', received_date: '2026-03-10' });
    // By their dates the commission stays with the sent side, and its refund alone would go with the received one.
    const charged = commission({ date: '2026-03-05' });
    unwrap(services.fees.link('commissions', [charged.id], 'transfers', moved.id));
    const back = unwrap(
      services.commissions.create({
        date: '2026-03-10',
        original_amount: -1,
        original_currency: 'EUR',
        refund_of_id: charged.id,
      }),
    );
    const recordsOf = () => [charged, back].map((fee) => services.commissions.get(fee.id)?.transfer_id);

    const halves = unwrap(services.transfers.split(moved.id));
    expect(recordsOf()).toEqual([halves.from.id, halves.from.id]);

    const whole = unwrap(services.transfers.merge(halves.to.id, halves.from.id));
    expect(recordsOf()).toEqual([whole.id, whole.id]);
  });
});
