import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { cryptoSetup } from '../crypto-currencies/helpers';
import { feesSetup, received, sent } from './helpers';

describe('FeeService: the hidden fee of a transfer', () => {
  it('is the sent amount at the stored rate of the sent date less the received amount, in the received currency', () => {
    const { services, transfer, feesOf } = feesSetup();
    unwrap(services.rates.create({ date: '2026-03-05', from_currency: 'EUR', to_currency: 'USD', rate: 1.075 }));
    unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'EUR', to_currency: 'USD', rate: 1.2 }));
    const moved = transfer({
      sent_date: '2026-03-05',
      sent_amount: 1000,
      received_date: '2026-03-10',
      received_amount: 1068,
      received_currency: 'USD',
    });
    expect(unwrap(services.fees.of('transfers', moved.id)).items).toEqual([
      {
        kind: 'hidden',
        id: null,
        date: '2026-03-10',
        original_amount: 7,
        original_currency: 'USD',
        type: null,
        description: null,
        follows: false,
        external: false,
      },
    ]);
    expect(feesOf('transfers', moved.id)).toEqual([['hidden', null]]);
  });

  it('in one currency is what was sent less what arrived, and is below zero when more arrived than the rate gives', () => {
    const { services, transfer } = feesSetup();
    const hidden = (id: number) => unwrap(services.fees.of('transfers', id)).items.map((item) => item.original_amount);
    expect(hidden(transfer({ sent_amount: 1000, received_amount: 985 }).id)).toEqual([15]);
    unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'EUR', to_currency: 'USD', rate: 1.05 }));
    const better = transfer({ sent_amount: 1000, received_amount: 1068, received_currency: 'USD' });
    expect(hidden(better.id)).toEqual([-18]);
  });

  it('there is none without a stored rate, with one side, for a crypto transfer, and for a difference of nothing', () => {
    const { services, black, white, transfer, feesOf } = feesSetup();
    const noRate = transfer({ received_currency: 'GBP', received_amount: 80 });
    expect(feesOf('transfers', noRate.id)).toEqual([]);
    const sentOnly = unwrap(services.transfers.create(sent(black.id)));
    const receivedOnly = unwrap(services.transfers.create(received(white.id)));
    expect(feesOf('transfers', sentOnly.id)).toEqual([]);
    expect(feesOf('transfers', receivedOnly.id)).toEqual([]);
    expect(feesOf('transfers', transfer().id)).toEqual([]);
    const crypto = cryptoSetup();
    const bought = crypto.transfer({
      from: crypto.euro,
      sent: [900, 'EUR'],
      to: crypto.spot,
      received: [1000, 'USDT'],
    });
    const moved = crypto.transfer({
      from: crypto.spot,
      sent: [0.01, 'BTC'],
      to: crypto.wallet,
      received: [0.0099, 'BTC'],
    });
    expect(unwrap(crypto.services.fees.of('transfers', bought.id)).items).toEqual([]);
    expect(unwrap(crypto.services.fees.of('transfers', moved.id)).items).toEqual([]);
  });

  it('is lowered by the External fees linked to the transfer: what they took did not vanish', () => {
    const { services, transfer, commission, tax, feesOf } = feesSetup();
    const moved = transfer({ sent_amount: 1000, received_amount: 980 });
    const outside = commission({ external: true, original_amount: 20 });
    unwrap(services.fees.link('commissions', [outside.id], 'transfers', moved.id));
    expect(feesOf('transfers', moved.id)).toEqual([['commission', outside.id]]);
    expect(unwrap(services.fees.of('transfers', moved.id, 'EUR')).percent).toBeCloseTo(2, 10);

    const both = transfer({ sent_amount: 1000, received_amount: 950 });
    unwrap(
      services.fees.link('commissions', [commission({ external: true, original_amount: 20 }).id], 'transfers', both.id),
    );
    unwrap(services.fees.link('taxes', [tax({ external: true, original_amount: 10 }).id], 'transfers', both.id));
    const hidden = unwrap(services.fees.of('transfers', both.id)).items.find((item) => item.kind === 'hidden');
    expect(hidden?.original_amount).toBe(20);
  });

  it('is not changed by a fee on an account or an External fee below zero; an External fee in another currency is taken out at the rate of its own date, and without that rate there is no hidden fee', () => {
    const { services, transfer, commission } = feesSetup();
    unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'EUR', rate: 0.5 }));
    const hidden = (fee: Record<string, unknown>) => {
      const moved = transfer({ sent_amount: 1000, received_amount: 980 });
      unwrap(services.fees.link('commissions', [commission(fee).id], 'transfers', moved.id));
      return unwrap(services.fees.of('transfers', moved.id))
        .items.filter((item) => item.kind === 'hidden')
        .map((item) => item.original_amount);
    };
    expect(hidden({ original_amount: 5 })).toEqual([20]);
    expect(hidden({ external: true, original_amount: -5 })).toEqual([20]);
    // 30 USD on the 10th is 15 EUR.
    expect(hidden({ external: true, original_amount: 30, original_currency: 'USD' })).toEqual([5]);
    expect(hidden({ external: true, original_amount: 10, original_currency: 'GBP' })).toEqual([]);
  });
});
