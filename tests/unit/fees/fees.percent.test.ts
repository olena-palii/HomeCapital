import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { cryptoSetup } from '../crypto-currencies/helpers';
import { feesSetup, received } from './helpers';

/** Services with the rates of USD into EUR: 0.5 on 2026-03-10 and 0.25 on 2026-03-12. */
function percentSetup() {
  const setup = feesSetup();
  const { services } = setup;
  unwrap(services.rates.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'EUR', rate: 0.5 }));
  unwrap(services.rates.create({ date: '2026-03-12', from_currency: 'USD', to_currency: 'EUR', rate: 0.25 }));
  const percent = (table: 'incomes' | 'transfers' | 'investments' | 'dividends', id: number, currency = 'EUR') =>
    unwrap(services.fees.of(table, id, currency)).percent;
  return { ...setup, percent };
}

describe('FeeService: the percent of the fees of a record', () => {
  it('is the fees converted by their own dates against the converted amount of the record', () => {
    const { services, income, dividend, investment, transfer, white, commission, tax, percent } = percentSetup();
    // 2 USD on the 10th is 1 EUR, 4 EUR, and 2 USD on the 12th is 0.5 EUR: 5.5 of 100 EUR.
    const charge = (table: 'incomes' | 'transfers' | 'investments' | 'dividends', id: number) => {
      const fees = [
        commission({ original_amount: 2, original_currency: 'USD' }),
        commission({ date: '2026-03-12', original_amount: 2, original_currency: 'USD' }),
      ];
      unwrap(
        services.fees.link(
          'commissions',
          fees.map((fee) => fee.id),
          table,
          id,
        ),
      );
      unwrap(services.fees.link('taxes', [tax({ original_amount: 4 }).id], table, id));
    };
    const records = {
      incomes: income().id,
      dividends: dividend().id,
      // The proceeds: 10 at 10 EUR.
      investments: investment().id,
    };
    for (const [table, id] of Object.entries(records) as [keyof typeof records, number][]) {
      charge(table, id);
      expect(percent(table, id)).toBeCloseTo(5.5, 10);
    }
    // 200 USD sent is 100 EUR; 90 EUR arrived, so the hidden fee is 10 EUR; with 1 EUR of commission: 11 of 100.
    const moved = transfer({ sent_amount: 200, sent_currency: 'USD', received_amount: 90 });
    unwrap(services.fees.link('commissions', [commission().id], 'transfers', moved.id));
    expect(percent('transfers', moved.id)).toBeCloseTo(11, 10);
    // A transfer with one side: the fees against that side.
    const got = unwrap(services.transfers.create(received(white.id, { received_amount: 50 })));
    unwrap(services.fees.link('commissions', [commission().id], 'transfers', got.id));
    expect(percent('transfers', got.id)).toBeCloseTo(2, 10);
  });

  it('a linked tax return is a line with a negative amount that lowers the percent', () => {
    const { services, dividend, tax, percent } = percentSetup();
    const paid = dividend({ original_currency: 'USD' });
    const back = tax({ original_amount: -5, original_currency: 'USD' });
    unwrap(
      services.fees.link(
        'taxes',
        [tax({ original_amount: 15, original_currency: 'USD' }).id, back.id],
        'dividends',
        paid.id,
      ),
    );

    const fees = unwrap(services.fees.of('dividends', paid.id, 'USD'));

    expect(fees.items.find((item) => item.id === back.id)).toMatchObject({ kind: 'tax', original_amount: -5 });
    expect(percent('dividends', paid.id, 'USD')).toBeCloseTo(10, 10);
  });

  it('a linked refund of a commission lowers the percent, below zero when more came back than was charged', () => {
    const { services, income, commission, percent } = percentSetup();
    const paid = income();
    const charged = commission({ original_amount: 4 });
    unwrap(services.fees.link('commissions', [charged.id, commission({ original_amount: -1 }).id], 'incomes', paid.id));
    expect(percent('incomes', paid.id)).toBeCloseTo(3, 10);
    unwrap(services.fees.link('commissions', [commission({ original_amount: -5 }).id], 'incomes', paid.id));
    expect(percent('incomes', paid.id)).toBeCloseTo(-2, 10);
  });

  it('is none without a currency or a fee, without a rate for a fee or the record, for a crypto transfer, and for a record of nothing', () => {
    const { services, income, commission, percent } = percentSetup();
    const paid = income();
    expect(percent('incomes', paid.id)).toBeNull();
    unwrap(services.fees.link('commissions', [commission().id], 'incomes', paid.id));
    expect(percent('incomes', paid.id)).toBeCloseTo(1, 10);
    expect(unwrap(services.fees.of('incomes', paid.id)).percent).toBeNull();
    // No rate is stored into GBP.
    expect(percent('incomes', paid.id, 'GBP')).toBeNull();
    const inPounds = income({ original_currency: 'GBP' });
    unwrap(services.fees.link('commissions', [commission().id], 'incomes', inPounds.id));
    expect(percent('incomes', inPounds.id)).toBeNull();
    const withPounds = income();
    unwrap(services.fees.link('commissions', [commission({ original_currency: 'GBP' }).id], 'incomes', withPounds.id));
    expect(percent('incomes', withPounds.id)).toBeNull();
    const nothing = income({ original_amount: 0 });
    unwrap(services.fees.link('commissions', [commission().id], 'incomes', nothing.id));
    expect(percent('incomes', nothing.id)).toBeNull();
    const crypto = cryptoSetup();
    const bought = crypto.transfer({
      from: crypto.spot,
      sent: [1000, 'USDT'],
      to: crypto.euro,
      received: [900, 'EUR'],
    });
    const fee = unwrap(
      crypto.services.commissions.create({ date: '2026-03-10', original_amount: 1, original_currency: 'EUR' }),
    );
    unwrap(crypto.services.fees.link('commissions', [fee.id], 'transfers', bought.id));
    expect(unwrap(crypto.services.fees.of('transfers', bought.id, 'EUR')).percent).toBeNull();
  });
});
