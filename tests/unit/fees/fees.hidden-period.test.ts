import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { cryptoSetup } from '../crypto-currencies/helpers';
import { feesSetup, received, sent } from './helpers';

const MARCH = { from: '2026-03-01', to: '2026-03-31' };

describe('FeeService.transferHiddenFees', () => {
  it('lists the losses of the transfers received in the period, converted at the received date, with the institution and the account that received', () => {
    const { services, mono, white, wallet, transfer } = feesSetup();
    unwrap(services.rates.create({ date: '2026-03-05', from_currency: 'EUR', to_currency: 'USD', rate: 1.2 }));
    unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'EUR', to_currency: 'USD', rate: 1.25 }));
    const fx = transfer({
      sent_date: '2026-03-05',
      sent_amount: 1000,
      received_date: '2026-03-10',
      received_amount: 1190,
      received_currency: 'USD',
    });
    const cash = transfer({
      to_account_id: wallet.id,
      received_date: '2026-03-08',
      received_amount: 98,
      sent_date: '2026-03-08',
    });
    transfer({ sent_date: '2026-02-20', received_date: '2026-02-28', received_amount: 90 });
    expect(services.fees.transferHiddenFees(MARCH, 'EUR')).toEqual({
      items: [
        {
          transfer_id: cash.id,
          date: '2026-03-08',
          institution_id: wallet.institution_id,
          account_id: wallet.id,
          amount: 2,
          original_amount: 2,
          original_currency: 'EUR',
        },
        {
          transfer_id: fx.id,
          date: '2026-03-10',
          institution_id: mono.id,
          account_id: white.id,
          amount: 8,
          original_amount: 10,
          original_currency: 'USD',
        },
      ],
      total: 10,
      unconverted: { count: 0, currencies: [] },
    });
  });

  it('a transfer that received more than the rate gives, one with a difference of nothing, one with one side, and a crypto transfer are left out', () => {
    const { services, black, white, transfer } = feesSetup();
    unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'EUR', to_currency: 'USD', rate: 1.05 }));
    transfer({ sent_amount: 1000, received_amount: 1068, received_currency: 'USD' });
    transfer();
    unwrap(services.transfers.create(sent(black.id, { sent_amount: 50 })));
    unwrap(services.transfers.create(received(white.id, { received_amount: 50 })));
    expect(services.fees.transferHiddenFees(MARCH, 'EUR').items).toEqual([]);
    const crypto = cryptoSetup();
    crypto.transfer({ from: crypto.spot, sent: [1000, 'USDT'], to: crypto.wallet, received: [999, 'USDT'] });
    expect(crypto.services.fees.transferHiddenFees(MARCH, 'EUR').items).toEqual([]);
  });

  it('an External charge linked to a transfer lowers its hidden fee, and a transfer sent before the period and received in it counts', () => {
    const { services, transfer, commission } = feesSetup();
    const charged = transfer({ sent_amount: 1000, received_amount: 985 });
    commission({ original_amount: 5, external: true, transfer_id: charged.id });
    const late = transfer({ sent_date: '2026-02-25', received_date: '2026-03-02', received_amount: 97 });
    const result = services.fees.transferHiddenFees(MARCH, 'EUR');
    expect(result.items.map((item) => [item.transfer_id, item.amount])).toEqual([
      [late.id, 3],
      [charged.id, 10],
    ]);
    expect(result.total).toBe(13);
  });

  it('a hidden fee without a rate into the report currency counts as 0 and is named in unconverted', () => {
    const { services, transfer } = feesSetup();
    unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'EUR', to_currency: 'GBP', rate: 0.85 }));
    const moved = transfer({ received_amount: 84, received_currency: 'GBP' });
    expect(services.fees.transferHiddenFees(MARCH, 'USD')).toEqual({
      items: [
        expect.objectContaining({ transfer_id: moved.id, amount: 0, original_amount: 1, original_currency: 'GBP' }),
      ],
      total: 0,
      unconverted: { count: 1, currencies: ['GBP'] },
    });
  });
});
