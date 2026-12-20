import { describe, it, expect } from 'vitest';
import { unwrap } from '../helpers';
import { feesSetup, received, sent } from './helpers';

describe('FeeService: candidates', () => {
  it('the fees linked to nothing with the date and the currency of the record, those below 10% first, newest first', () => {
    const { services, transfer, income, commission } = feesSetup();
    const thousandEurSentOn5thAnd1068UsdReceivedOn10th = transfer({
      sent_date: '2026-03-05',
      sent_amount: 1000,
      received_date: '2026-03-10',
      received_amount: 1068,
      received_currency: 'USD',
    });
    const ofSent = commission({ date: '2026-03-05', original_amount: 5 });
    const ofReceived = commission({ original_amount: 3, original_currency: 'USD' });
    const big = commission({ original_amount: 200, original_currency: 'USD' });
    const edge = commission({ date: '2026-03-05', original_amount: 100 });
    commission({ date: '2026-03-05', original_currency: 'USD' });
    commission({ original_currency: 'EUR' });
    commission({ date: '2026-03-07' });
    const taken = commission({ date: '2026-03-05', original_amount: 2 });
    unwrap(services.fees.link('commissions', [taken.id], 'incomes', income().id));
    const moved = thousandEurSentOn5thAnd1068UsdReceivedOn10th;
    const ids = (kind: 'commissions', search?: string) =>
      unwrap(services.fees.candidates(kind, 'transfers', moved.id, search)).map((fee) => fee.id);
    const belowTenthOfTheirSideNewestFirst = [ofReceived.id, ofSent.id];
    const hundredIsNotBelowTenthOfThousand = edge.id;
    expect(ids('commissions')).toEqual([...belowTenthOfTheirSideNewestFirst, big.id, hundredIsNotBelowTenthOfThousand]);
    expect(services.fees.candidates('commissions', 'transfers', 999)).toEqual({
      ok: false,
      issues: [{ message: 'Not found id=999' }],
    });
  });

  it('with a search, the commissions linked to nothing in the currency of a side, from the day the record was sent, of any amount', () => {
    const { services, transfer, income, commission } = feesSetup();
    const hundredEurSentOn5thAnd108UsdReceivedOn10th = {
      sent_date: '2026-03-05',
      received_amount: 108,
      received_currency: 'USD',
    };
    const moved = transfer(hundredEurSentOn5thAnd108UsdReceivedOn10th);
    const wire = (input: Record<string, unknown>) => commission({ description: 'Wire fee', ...input });
    const sentSide = wire({ date: '2026-03-06' });
    const receivedSide = wire({ date: '2026-03-12', original_currency: 'USD' });
    const fixedFeeAboveWhatWasSent = wire({ date: '2026-03-07', original_amount: 500 });
    wire({ date: '2026-03-06', original_currency: 'GBP' });
    wire({ date: '2026-03-04' });
    commission({ date: '2026-03-06', description: 'Card' });
    const taken = wire({ date: '2026-03-06' });
    unwrap(services.fees.link('commissions', [taken.id], 'incomes', income().id));
    const found = unwrap(services.fees.candidates('commissions', 'transfers', moved.id, ' wire '));
    const belowTenthOfSideInTheirCurrency = [receivedSide.id, sentSide.id];
    expect(found.map((fee) => fee.id)).toEqual([...belowTenthOfSideInTheirCurrency, fixedFeeAboveWhatWasSent.id]);
  });

  it('with a search, the taxes linked to nothing in the currency received, from the day the record was sent, not above what was received', () => {
    const { services, black, transfer, tax } = feesSetup();
    const hundredEurSentOn5thAnd108UsdReceivedOn10th = {
      sent_date: '2026-03-05',
      received_amount: 108,
      received_currency: 'USD',
    };
    const moved = transfer(hundredEurSentOn5thAnd108UsdReceivedOn10th);
    const held = (input: Record<string, unknown>) => tax({ description: 'Held', ...input });
    const later = held({ date: '2026-03-12', original_amount: 50, original_currency: 'USD' });
    const whole = held({ original_amount: 108, original_currency: 'USD' });
    held({ original_amount: 200, original_currency: 'USD' });
    const inCurrencySent = { original_amount: 5 };
    held(inCurrencySent);
    held({ original_amount: 5, original_currency: 'GBP' });
    held({ date: '2026-03-04', original_amount: 5, original_currency: 'USD' });
    const ids = (id: number) => unwrap(services.fees.candidates('taxes', 'transfers', id, 'held')).map((fee) => fee.id);
    const belowHalfOfReceivedThenNewest = [later.id, whole.id];
    expect(ids(moved.id)).toEqual(belowHalfOfReceivedThenNewest);
    const sentOnly = unwrap(services.transfers.create(sent(black.id, { sent_currency: 'USD', sent_amount: 1068 })));
    expect(ids(sentOnly.id), 'a transfer that only sent received nothing to tax').toEqual([]);
  });

  it('the records of one table with the date and the currency of the fee, a transfer by either side', () => {
    const { services, black, white, transfer, income, commission } = feesSetup();
    const fee = commission({ original_amount: 3, original_currency: 'USD' });
    const bySent = transfer({ sent_amount: 20, sent_currency: 'USD', received_currency: 'GBP' });
    const byReceived = transfer({ sent_date: '2026-03-08', received_amount: 1068, received_currency: 'USD' });
    const oneSide = unwrap(
      services.transfers.create(received(white.id, { received_amount: 500, received_currency: 'USD' })),
    );
    const dateOfOneSideCurrencyOfOther = { sent_date: '2026-03-08', sent_currency: 'USD', received_currency: 'GBP' };
    transfer(dateOfOneSideCurrencyOfOther);
    transfer();
    const records = (table: 'incomes' | 'transfers', search?: string) =>
      unwrap(services.fees.records('commissions', fee.id, table, search)).map((record) => record.id);
    const threeUsdBelowTenthOf1068AndOf500NewestFirst = [oneSide.id, byReceived.id];
    const threeUsdIs15PercentOf20 = bySent.id;
    expect(records('transfers')).toEqual([...threeUsdBelowTenthOf1068AndOf500NewestFirst, threeUsdIs15PercentOf20]);
    const record = unwrap(services.fees.records('commissions', fee.id, 'transfers'))[1];
    const label = (id: number) => services.accounts.choices().find((account) => account.id === id)!.label;
    expect(record).toEqual({
      table: 'transfers',
      id: byReceived.id,
      label: `${label(black.id)} -> ${label(white.id)}`,
      parts: [
        { date: '2026-03-08', amount: 100, currency: 'EUR' },
        { date: '2026-03-10', amount: 1068, currency: 'USD' },
      ],
    });
    const inDollars = income({ original_currency: 'USD', description: 'Bonus' });
    income({ description: 'Bonus' });
    income({ date: '2026-03-09', original_currency: 'USD' });
    expect(records('incomes')).toEqual([inDollars.id]);
    expect(
      records('incomes', 'bonus'),
      'a search keeps the currency of the commission, sent no later than its date',
    ).toEqual([inDollars.id]);
    const later = transfer({ sent_date: '2026-03-11', received_date: '2026-03-12', sent_currency: 'USD' });
    transfer({ sent_description: 'Bonus' });
    const before = transfer({ sent_date: '2026-03-01', sent_currency: 'USD', sent_description: 'Bonus' });
    expect(records('transfers', 'bonus')).toEqual([before.id]);
    expect(records('transfers')).not.toContain(later.id);
    expect(services.fees.records('commissions', 999, 'incomes')).toEqual({
      ok: false,
      issues: [{ message: 'Not found id=999' }],
    });
  });

  it('the taxes linked to nothing on the date and in the currency of what was received, below 50% of it, newest first', () => {
    const { services, black, transfer, income, tax } = feesSetup();
    const thousandEurSentOn5thAnd1068UsdReceivedOn10th = transfer({
      sent_date: '2026-03-05',
      sent_amount: 1000,
      received_date: '2026-03-10',
      received_amount: 1068,
      received_currency: 'USD',
    });
    const moved = thousandEurSentOn5thAnd1068UsdReceivedOn10th;
    const small = tax({ original_amount: 150, original_currency: 'USD' });
    const large = tax({ original_amount: 480, original_currency: 'USD' });
    const halfOfReceived = { original_amount: 534, original_currency: 'USD', description: 'Half' };
    tax(halfOfReceived);
    const onDateAndInCurrencySent = { date: '2026-03-05', original_amount: 7, description: 'Sent side' };
    tax(onDateAndInCurrencySent);
    const ids = (table: 'transfers' | 'incomes', id: number, search?: string) =>
      unwrap(services.fees.candidates('taxes', table, id, search)).map((fee) => fee.id);
    expect(ids('transfers', moved.id)).toEqual([large.id, small.id]);
    expect(ids('transfers', moved.id, 'half'), 'a search goes up to the whole amount received').toHaveLength(1);
    expect(ids('transfers', moved.id, 'sent side'), 'a search skips the currency sent').toEqual([]);
    const sentOnly = unwrap(services.transfers.create(sent(black.id, { sent_currency: 'USD', sent_amount: 1068 })));
    expect(ids('transfers', sentOnly.id), 'a transfer that only sent received nothing to tax').toEqual([]);
    const oneAmount = income({ original_amount: 1000, original_currency: 'USD' });
    expect(ids('incomes', oneAmount.id), 'a record with one amount matches by its own date and currency').toEqual([
      large.id,
      small.id,
    ]);
  });

  it('a refund of a commission and a return of a tax are no candidates, with or without a search, linked to a record or not', () => {
    const { services, income, dividend, tax, commission } = feesSetup();
    const pay = income({ original_amount: 1000 });
    const other = dividend({ original_amount: 1000 });
    const returned = tax({ original_amount: -60, description: 'Back' });
    const refunded = commission({ original_amount: -1, description: 'Back' });
    const ids = (kind: 'taxes' | 'commissions', search?: string) =>
      unwrap(services.fees.candidates(kind, 'incomes', pay.id, search)).map((fee) => fee.id);
    for (const kind of ['taxes', 'commissions'] as const) {
      expect(ids(kind), kind).toEqual([]);
      expect(ids(kind, 'back'), kind).toEqual([]);
    }
    unwrap(services.fees.link('taxes', [returned.id], 'dividends', other.id));
    unwrap(services.fees.link('commissions', [refunded.id], 'dividends', other.id));
    expect([ids('taxes'), ids('commissions')], 'linked to a record without the fee it gives back').toEqual([[], []]);
  });

  it('the records a tax may be of: on its date and in its currency by what was received, the tax below 50% of it', () => {
    const { services, white, transfer, income, tax } = feesSetup();
    const due = tax({ original_amount: 150, original_currency: 'USD' });
    const byReceived = transfer({ sent_date: '2026-03-08', received_amount: 1068, received_currency: 'USD' });
    const oneSide = unwrap(
      services.transfers.create(received(white.id, { received_amount: 500, received_currency: 'USD' })),
    );
    const sentSideMatchesTheTax = { sent_amount: 2000, sent_currency: 'USD', received_currency: 'GBP' };
    transfer(sentSideMatchesTheTax);
    const taxIsHalfOfReceived = { received_amount: 300, received_currency: 'USD', received_description: 'Small' };
    transfer(taxIsHalfOfReceived);
    const records = (table: 'incomes' | 'transfers', search?: string) =>
      unwrap(services.fees.records('taxes', due.id, table, search)).map((record) => record.id);
    expect(records('transfers')).toEqual([oneSide.id, byReceived.id]);
    expect(records('transfers', 'small')).toHaveLength(1);
    transfer({ received_amount: 100, received_currency: 'USD', received_description: 'Tiny' });
    transfer({ received_amount: 9000, received_currency: 'GBP', received_description: 'Tiny' });
    const enough = transfer({ received_amount: 150, received_currency: 'USD', received_description: 'Tiny' });
    transfer({
      sent_date: '2026-03-11',
      received_date: '2026-03-11',
      received_currency: 'USD',
      received_amount: 900,
      received_description: 'Tiny',
    });
    expect(records('transfers', 'tiny'), 'sent no later than the tax, received no less in its currency').toEqual([
      enough.id,
    ]);
    const pay = income({ original_amount: 1000, original_currency: 'USD' });
    income({ original_amount: 200, original_currency: 'USD' });
    expect(records('incomes')).toEqual([pay.id]);
  });

  it('a tax and an income match by date and currency, as every other record does', () => {
    const { services, income, tax } = feesSetup();
    const pay = income({ original_amount: 1000, original_currency: 'USD' });
    const same = tax({ original_amount: 150, original_currency: 'USD', description: 'Levy' });
    const other = tax({ original_amount: 200, description: 'Levy' });
    const ids = (search?: string) =>
      unwrap(services.fees.candidates('taxes', 'incomes', pay.id, search)).map((fee) => fee.id);
    expect(ids()).toEqual([same.id]);
    expect(ids('levy')).toEqual([same.id]);
    expect(unwrap(services.fees.records('taxes', other.id, 'incomes'))).toEqual([]);
    expect(unwrap(services.fees.records('taxes', same.id, 'incomes')).map((record) => record.id)).toEqual([pay.id]);
  });

  it('without a search, a fee with an account goes with the incomes and dividends on it or without one, a transfer with it on either side, and every investment', () => {
    const { services, income, dividend, investment, transfer, commission, tax, broker, black, white, wallet } =
      feesSetup();
    const main = unwrap(services.accounts.create({ institution_id: broker.id, name: 'Main' }));
    const records = {
      incomes: [income({ account_id: black.id }), income({ account_id: white.id }), income()],
      dividends: [dividend({ account_id: main.id }), dividend()],
      investments: [investment()],
      transfers: [transfer(), transfer({ ...sent(wallet.id), ...received(white.id) })],
    } as const;
    for (const kind of ['commissions', 'taxes'] as const) {
      const add = kind === 'commissions' ? commission : tax;
      const fees = { black: add({ account_id: black.id }), main: add({ account_id: main.id }), unknown: add() };
      const offered = (table: keyof typeof records, index: number) =>
        unwrap(services.fees.candidates(kind, table, records[table][index].id))
          .map((fee) => fee.id)
          .sort((a, b) => (a as number) - (b as number));
      const all = [fees.black.id, fees.main.id, fees.unknown.id];
      expect(offered('incomes', 0), kind).toEqual([fees.black.id, fees.unknown.id]);
      expect(offered('incomes', 1), kind).toEqual([fees.unknown.id]);
      expect(offered('incomes', 2), kind).toEqual(all);
      expect(offered('dividends', 0), kind).toEqual([fees.main.id, fees.unknown.id]);
      expect(offered('dividends', 1), kind).toEqual(all);
      expect(offered('investments', 0), kind).toEqual(all);
      const sentFromBlack = 0;
      expect(offered('transfers', sentFromBlack), kind).toEqual([fees.black.id, fees.unknown.id]);
      expect(offered('transfers', 1), kind).toEqual([fees.unknown.id]);
      const recordsOfFee = (feeId: number, table: keyof typeof records) =>
        unwrap(services.fees.records(kind, feeId, table))
          .map((record) => record.id)
          .sort((a, b) => a - b);
      expect(recordsOfFee(fees.black.id, 'incomes'), kind).toEqual([records.incomes[0].id, records.incomes[2].id]);
      expect(recordsOfFee(fees.black.id, 'transfers'), kind).toEqual([records.transfers[0].id]);
      expect(recordsOfFee(fees.main.id, 'dividends'), kind).toEqual(records.dividends.map((row) => row.id));
      expect(recordsOfFee(fees.main.id, 'investments'), kind).toEqual([records.investments[0].id]);
      expect(recordsOfFee(fees.unknown.id, 'incomes'), kind).toEqual(records.incomes.map((row) => row.id));
      expect(services[kind].batchDelete(all).ok).toBe(true);
    }
  });

  it('with a search, the account limits no candidate', () => {
    const { services, income, commission, black, white } = feesSetup();
    const paid = income({ account_id: white.id, description: 'Invoice' });
    const fee = commission({ account_id: black.id, description: 'Wire fee' });
    expect(unwrap(services.fees.candidates('commissions', 'incomes', paid.id)).map((row) => row.id)).toEqual([]);
    expect(unwrap(services.fees.candidates('commissions', 'incomes', paid.id, 'wire')).map((row) => row.id)).toEqual([
      fee.id,
    ]);
    expect(unwrap(services.fees.records('commissions', fee.id, 'incomes')).map((row) => row.id)).toEqual([]);
    expect(unwrap(services.fees.records('commissions', fee.id, 'incomes', 'invoice')).map((row) => row.id)).toEqual([
      paid.id,
    ]);
  });

  it('an External fee goes with a record on any account, from both ends', () => {
    const { services, income, commission, black } = feesSetup();
    const paid = income({ account_id: black.id });
    const outside = commission({ external: true });
    expect(unwrap(services.fees.candidates('commissions', 'incomes', paid.id)).map((fee) => fee.id)).toEqual([
      outside.id,
    ]);
    expect(unwrap(services.fees.records('commissions', outside.id, 'incomes')).map((record) => record.id)).toEqual([
      paid.id,
    ]);
  });

  it('an External tax is measured against what was received plus the tax: it is a candidate below the received amount', () => {
    const { services, income, tax } = feesSetup();
    const paid = income({ original_amount: 600 });
    const outside = tax({ original_amount: 400, external: true });
    tax({ original_amount: 400, description: 'On an account' });
    const above = tax({ original_amount: 700, external: true });
    expect(unwrap(services.fees.candidates('taxes', 'incomes', paid.id)).map((fee) => fee.id)).toEqual([outside.id]);
    const records = (id: number) => unwrap(services.fees.records('taxes', id, 'incomes')).map((record) => record.id);
    expect(records(outside.id)).toEqual([paid.id]);
    expect(records(above.id)).toEqual([]);
  });

  it('the External fees linked to an income count in what a candidate is measured against, in its currency only', () => {
    const { services, income, tax } = feesSetup();
    const [inEur, inUsd] = [income({ original_amount: 600 }), income({ original_amount: 600 })];
    unwrap(services.fees.link('taxes', [tax({ original_amount: 400, external: true }).id], 'incomes', inEur.id));
    const foreign = tax({ original_amount: 400, original_currency: 'USD', external: true });
    unwrap(services.fees.link('taxes', [foreign.id], 'incomes', inUsd.id));
    const belowHalfOf600Plus400NotOf600 = 450;
    const next = tax({ original_amount: belowHalfOf600Plus400NotOf600 });
    expect(unwrap(services.fees.candidates('taxes', 'incomes', inEur.id)).map((fee) => fee.id)).toEqual([next.id]);
    expect(unwrap(services.fees.candidates('taxes', 'incomes', inUsd.id))).toEqual([]);
    expect(unwrap(services.fees.records('taxes', next.id, 'incomes')).map((record) => record.id)).toEqual([inEur.id]);
  });

  it('a small External commission comes first by the whole amount of the record', () => {
    const { services, income, commission } = feesSetup();
    const paid = income({ original_amount: 100 });
    const belowTenthOf100Plus10Point5NotOf100 = 10.5;
    const outside = commission({ original_amount: belowTenthOf100Plus10Point5NotOf100, external: true });
    const direct = commission({ original_amount: belowTenthOf100Plus10Point5NotOf100 });
    expect(unwrap(services.fees.candidates('commissions', 'incomes', paid.id)).map((fee) => fee.id)).toEqual([
      outside.id,
      direct.id,
    ]);
  });

  it('a record comes with its description, when it has one', () => {
    const { services, income, dividend, investment, transfer, commission } = feesSetup();
    const fee = commission();
    const described = (table: 'incomes' | 'dividends' | 'investments' | 'transfers') =>
      unwrap(services.fees.records('commissions', fee.id, table)).map((record) => [record.id, record.description]);
    const [bonus, plain] = [income({ description: 'Bonus' }), income()];
    expect(described('incomes')).toEqual([
      [plain.id, undefined],
      [bonus.id, 'Bonus'],
    ]);
    const paid = dividend({ description: 'Q1' });
    const bought = investment({ description: 'Plan' });
    const moved = transfer({ sent_description: 'Rent', received_description: 'From Black' });
    expect(described('dividends')).toEqual([[paid.id, 'Q1']]);
    expect(described('investments')).toEqual([[bought.id, 'Plan']]);
    expect(described('transfers')).toEqual([[moved.id, 'Rent / From Black']]);
  });

  it('with a search, a tax is not above the whole amount of an income: what was received plus its External fees', () => {
    const { services, income, tax } = feesSetup();
    const found = (id: number) => unwrap(services.fees.candidates('taxes', 'incomes', id, 'levy')).map((fee) => fee.id);
    const grossIncome = 900;
    const withheld = 500;
    const net = income({ original_amount: grossIncome - withheld, description: 'Bonus' });
    const outside = tax({ original_amount: withheld, external: true, description: 'Levy' });
    const direct = tax({ original_amount: 500, description: 'Levy' });
    expect(found(net.id)).toEqual([outside.id]);
    const records = (id: number) =>
      unwrap(services.fees.records('taxes', id, 'incomes', 'bonus')).map((record) => record.id);
    expect(records(outside.id)).toEqual([net.id]);
    expect(records(direct.id)).toEqual([]);
    const withinIncomePlusLinkedExternal = 350;
    const half = income({ original_amount: 300 });
    unwrap(services.fees.link('taxes', [tax({ original_amount: 300, external: true }).id], 'incomes', half.id));
    const next = tax({ original_amount: withinIncomePlusLinkedExternal, description: 'Levy' });
    expect(found(half.id)).toContain(next.id);
  });
});
