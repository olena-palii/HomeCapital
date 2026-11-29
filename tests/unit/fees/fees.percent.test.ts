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
    // No rate is stored into GBP, and none is needed while the fee is in the currency of the income.
    expect(percent('incomes', paid.id, 'GBP')).toBeCloseTo(1, 10);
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

  it('of an income is against the amount plus its External fees', () => {
    const { services, income, commission, tax, percent } = percentSetup();
    const of = (amount: number, fees: [kind: 'commissions' | 'taxes', id: number][]) => {
      const paid = income({ original_amount: amount });
      for (const [kind, id] of fees) unwrap(services.fees.link(kind, [id], 'incomes', paid.id));
      return percent('incomes', paid.id);
    };
    const external = { external: true };
    expect(of(980, [['commissions', commission({ ...external, original_amount: 20 }).id]])).toBeCloseTo(2, 10);
    expect(of(800, [['taxes', tax({ ...external, original_amount: 200 }).id]])).toBeCloseTo(20, 10);
    expect(
      of(780, [
        ['taxes', tax({ ...external, original_amount: 200 }).id],
        ['commissions', commission({ ...external, original_amount: 20 }).id],
        ['commissions', commission({ original_amount: 5 }).id],
      ]),
    ).toBeCloseTo(22.5, 10);
  });

  it('of a dividend with a tax withheld on an account, or of Unknown, stays against the amount of the dividend', () => {
    const { services, dividend, tax, percent, black } = percentSetup();
    for (const account_id of [black.id, null]) {
      const paid = dividend({ original_amount: 10 });
      unwrap(services.fees.link('taxes', [tax({ original_amount: 1.5, account_id }).id], 'dividends', paid.id));
      expect(percent('dividends', paid.id)).toBeCloseTo(15, 10);
    }
  });

  it('an External fee below zero lowers the sum and is not in the whole amount; one in another currency is converted', () => {
    const { services, income, commission, tax, percent } = percentSetup();
    const back = income({ original_amount: 800 });
    const taxes = [tax({ external: true, original_amount: 200 }), tax({ external: true, original_amount: -50 })];
    unwrap(
      services.fees.link(
        'taxes',
        taxes.map((one) => one.id),
        'incomes',
        back.id,
      ),
    );
    // 150 of 800 + 200.
    expect(percent('incomes', back.id)).toBeCloseTo(15, 10);
    // 200 USD on the 10th is 100 EUR: 100 of 900 + 100.
    const foreign = income({ original_amount: 900 });
    const fee = commission({ external: true, original_amount: 200, original_currency: 'USD' });
    unwrap(services.fees.link('commissions', [fee.id], 'incomes', foreign.id));
    expect(percent('incomes', foreign.id)).toBeCloseTo(10, 10);
  });

  it('there is none when the whole amount is nothing: a reversed income with an External tax of its amount', () => {
    const { services, income, tax, percent } = percentSetup();
    const reversed = income({ original_amount: -200 });
    unwrap(services.fees.link('taxes', [tax({ external: true, original_amount: 200 }).id], 'incomes', reversed.id));
    expect(percent('incomes', reversed.id)).toBeNull();
  });

  it('of an investment with an External fee stays against the proceeds', () => {
    const { services, investment, commission, percent } = percentSetup();
    const bought = investment();
    const fee = commission({ external: true, original_amount: 5 });
    unwrap(services.fees.link('commissions', [fee.id], 'investments', bought.id));
    expect(percent('investments', bought.id)).toBeCloseTo(5, 10);
  });

  it('of a record whose fees are all in its currency takes no rate: the dates and the chosen currency change nothing', () => {
    const { services, income, commission, percent } = percentSetup();
    // The rate of USD into EUR is 0.5 on the 10th and 0.25 on the 12th, and there is none into GBP.
    const paid = income({ original_amount: 80, original_currency: 'USD' });
    const fee = commission({ date: '2026-03-12', external: true, original_amount: 20, original_currency: 'USD' });
    unwrap(services.fees.link('commissions', [fee.id], 'incomes', paid.id));
    expect(percent('incomes', paid.id, 'EUR')).toBeCloseTo(20, 10);
    expect(percent('incomes', paid.id, 'GBP')).toBeCloseTo(20, 10);
    // One fee in another currency brings every amount into the chosen one again.
    const other = commission({ original_amount: 10, original_currency: 'EUR' });
    unwrap(services.fees.link('commissions', [other.id], 'incomes', paid.id));
    // 5 EUR and 10 EUR of 40 EUR + 5 EUR.
    expect(percent('incomes', paid.id, 'EUR')).toBeCloseTo((15 / 45) * 100, 10);
    expect(percent('incomes', paid.id, 'GBP')).toBeNull();
  });
});
