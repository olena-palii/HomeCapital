import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { feesSetup } from './helpers';

describe('FeeService: the fees of a record', () => {
  it('are ordered by date; on one date the sent currency, the hidden fee, the received currency, then any other', () => {
    const { services, transfer, commission, tax } = feesSetup();
    unwrap(services.rates.create({ date: '2026-03-05', from_currency: 'EUR', to_currency: 'USD', rate: 1.075 }));
    const moved = transfer({
      sent_date: '2026-03-05',
      sent_amount: 1000,
      received_date: '2026-03-10',
      received_amount: 1068,
      received_currency: 'USD',
    });
    const other = tax({ original_currency: 'GBP' });
    const inReceived = commission({ original_currency: 'USD' });
    const inSent = commission({ original_currency: 'EUR' });
    const earlier = commission({ date: '2026-03-05', original_currency: 'USD', type: 'banking', description: 'SWIFT' });
    const later = tax({ date: '2026-03-12' });
    for (const fee of [inReceived, inSent, earlier])
      unwrap(services.fees.link('commissions', [fee.id], 'transfers', moved.id));
    unwrap(services.fees.link('taxes', [other.id, later.id], 'transfers', moved.id));
    const items = unwrap(services.fees.of('transfers', moved.id)).items;
    expect(items.map((item) => [item.date, item.kind, item.original_currency, item.id])).toEqual([
      ['2026-03-05', 'commission', 'USD', earlier.id],
      ['2026-03-10', 'commission', 'EUR', inSent.id],
      ['2026-03-10', 'hidden', 'USD', null],
      ['2026-03-10', 'commission', 'USD', inReceived.id],
      ['2026-03-10', 'tax', 'GBP', other.id],
      ['2026-03-12', 'tax', 'EUR', later.id],
    ]);
    expect(items[0]).toEqual({
      kind: 'commission',
      id: earlier.id,
      date: '2026-03-05',
      original_amount: 1,
      original_currency: 'USD',
      type: 'banking',
      description: 'SWIFT',
      follows: false,
      external: false,
    });
  });

  it('say which of them are External; the hidden fee of a transfer is not', () => {
    const { services, transfer, commission, tax } = feesSetup();
    const moved = transfer({ sent_amount: 1000, received_amount: 900 });
    const outside = commission({ external: true });
    const direct = commission();
    const withheld = tax({ external: true });
    unwrap(services.fees.link('commissions', [outside.id, direct.id], 'transfers', moved.id));
    unwrap(services.fees.link('taxes', [withheld.id], 'transfers', moved.id));
    const items = unwrap(services.fees.of('transfers', moved.id)).items;
    expect(Object.fromEntries(items.map((item) => [item.id ?? item.kind, item.external]))).toEqual({
      [outside.id]: true,
      [direct.id]: false,
      [withheld.id]: true,
      hidden: false,
    });
  });

  it('a fee linked to a crypto investment lists it as its record: the code and the operation, the date and the proceeds', () => {
    const { services, cryptoInvestment, commission } = feesSetup();
    const bought = cryptoInvestment({ description: 'Top up' });
    const fee = commission();
    unwrap(services.fees.link('commissions', [fee.id], 'crypto_investments', bought.id));

    expect(services.commissions.list({ linked: true }).items.map((row) => row.record)).toEqual([
      {
        table: 'crypto_investments',
        id: bought.id,
        label: 'USDT Buy',
        parts: [{ date: '2026-03-10', amount: 100, currency: 'EUR' }],
        description: 'Top up',
      },
    ]);
  });
});
