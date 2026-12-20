import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { feesSetup, received, sent } from '../fees/helpers';

function linkerOf(services: ReturnType<typeof feesSetup>['services']) {
  return (id: number, fees: { id: number }[], kind: 'commissions' | 'taxes' = 'commissions') =>
    unwrap(
      services.fees.link(
        kind,
        fees.map((fee) => fee.id),
        'transfers',
        id,
      ),
    );
}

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

  it('split of two currencies sends a fee by its currency whatever its date, and a third currency by the date', () => {
    const { services, transfer, commission, tax, feesOf } = feesSetup();
    const link = linkerOf(services);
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
  });

  it('split of one currency sends a fee by its date, and one between the dates with the sent side', () => {
    const { services, transfer, commission, feesOf } = feesSetup();
    const link = linkerOf(services);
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
  });

  it('split of one currency on one date sends all fees with the sent side', () => {
    const { services, transfer, commission, feesOf } = feesSetup();
    const link = linkerOf(services);
    const sameDay = transfer();
    const fees = [commission(), commission()];
    link(sameDay.id, fees);
    const third = unwrap(services.transfers.split(sameDay.id));
    expect(feesOf('transfers', third.from.id)).toEqual(fees.map((fee) => ['commission', fee.id]));
    expect(feesOf('transfers', third.to.id)).toEqual([]);
  });

  it('a refund linked to its fee goes where the fee goes when a transfer is split or merged, whatever its own date', () => {
    const { services, transfer, commission } = feesSetup();
    const refundDateOfTheReceivedSide = '2026-03-10';
    const moved = transfer({ sent_date: '2026-03-05', received_date: refundDateOfTheReceivedSide });
    const chargedOnTheSentDate = commission({ date: '2026-03-05' });
    const charged = chargedOnTheSentDate;
    unwrap(services.fees.link('commissions', [charged.id], 'transfers', moved.id));
    const back = unwrap(
      services.commissions.create({
        date: refundDateOfTheReceivedSide,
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
