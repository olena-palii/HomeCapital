import { describe, expect, it } from 'vitest';
import { addAccount } from '../balances/helpers';
import { builtInOf, builtInSetup, unwrap } from './helpers';
import type { FileRow } from './helpers';

/**
 * The setup of the built-in rules with the crypto exchange Kraken and its USD account Spot. `broker` imports rows of
 * Trading of XTB and `exchange` rows of Spot as one file, each row `-1000.00 USD` on 2026-03-07 by default; `rule`
 * stores a rule of the transactions whose description starts with a text, by default Investment, Sure.
 */
function tradesSetup() {
  const base = builtInSetup();
  const { services, xtb, file } = base;
  const kraken = unwrap(services.institutions.create({ name: 'Kraken', kind: 'exchange' }));
  const spot = addAccount(services, {
    institution_id: kraken.id,
    name: 'Spot',
    currency: 'USD',
    account_number: '44445555',
  });
  const rowsOf = (account: string, rows: FileRow[]) =>
    rows.map((row) => ({
      date: '2026-03-07',
      original_amount: -1000,
      original_currency: 'USD',
      account_number: account,
      ...row,
    }));
  const broker = (rows: FileRow[], steps?: Record<string, string>[]) => file(xtb, rowsOf('33334444', rows), steps);
  const exchange = (rows: FileRow[], steps?: Record<string, string>[]) => file(kraken, rowsOf('44445555', rows), steps);
  const rule = (text: string, values: Record<string, unknown> = {}) =>
    unwrap(
      services.rules.create({
        name: `Rule ${text}`,
        conditions: [{ field: 'description', operator: 'starts with', values: [text] }],
        results: [{ action: 'create', table: 'investments' }],
        level: 'sure',
        ...values,
      }),
    );
  return { ...base, kraken, spot, broker, exchange, rule };
}

/** The trade of `10 VWCE` a row of a broker file has. */
const VWCE = { bank_asset: 'VWCE', bank_quantity: 10 };

describe('ProposalService: a rule makes a trade', () => {
  it('a rule with the result Investment proposes Investment for a buy read from a broker file, and Approve makes the buy with its stock, quantity, amount, and broker', () => {
    const { services, xtb, broker, rule, shown, tx } = tradesSetup();
    unwrap(services.stocks.create({ ticker: 'VWCE' }));
    rule('Buy');
    broker([{ bank_description: 'Buy', ...VWCE }]);

    expect(shown('Buy')).toEqual(['Investment', 'sure']);
    expect(unwrap(services.proposals.approve(tx('Buy')))).toMatchObject({ status: 'approved', approved: 1 });

    expect(services.investments.list({}).items).toMatchObject([
      {
        date: '2026-03-07',
        operation: 'buy',
        stock: 'VWCE',
        quantity: 10,
        original_amount: 1000,
        original_currency: 'USD',
        broker_id: xtb.id,
        transaction_id: tx('Buy'),
      },
    ]);
  });

  it('money in gives a sale, and a quantity below zero is kept without its sign', () => {
    const { services, broker, rule, tx } = tradesSetup();
    rule('Sell');
    broker([{ bank_description: 'Sell', bank_asset: 'VWCE', bank_quantity: -4, original_amount: 420 }]);

    unwrap(services.proposals.approve(tx('Sell')));

    expect(services.investments.list({}).items).toMatchObject([
      { operation: 'sell', quantity: 4, original_amount: 420 },
    ]);
  });

  it('a rule with the result Crypto Investment proposes it for an order of a crypto exchange, and Approve makes it with the coin', () => {
    const { services, kraken, exchange, rule, shown, tx } = tradesSetup();
    unwrap(services.cryptoCurrencies.create({ code: 'BTC', name: 'Bitcoin' }));
    rule('Order', { results: [{ action: 'create', table: 'crypto_investments' }] });
    exchange([{ bank_description: 'Order', bank_asset: 'btc', bank_quantity: 0.01234567 }]);

    expect(shown('Order')).toEqual(['Crypto Investment', 'sure']);
    unwrap(services.proposals.approve(tx('Order')));

    expect(services.cryptoInvestments.list({}).items).toMatchObject([
      {
        operation: 'buy',
        asset: 'BTC',
        quantity: 0.01234567,
        original_amount: 1000,
        exchange_id: kraken.id,
        transaction_id: tx('Order'),
      },
    ]);
  });

  it('a transaction without a quantity gets no proposal of a rule with a trade result, also when the rule has another result', () => {
    const { services, broker, rule, shown, proposalOf } = tradesSetup();
    rule('Cash');
    rule('Other', { results: [{ action: 'create', table: 'investments' }, { action: 'ignore' }] });
    broker([
      { bank_description: 'Cash in', original_amount: 300 },
      { bank_description: 'Other cash', original_amount: 200, bank_asset: 'VWCE' },
    ]);
    broker([{ bank_description: 'Other trade', ...VWCE }]);

    expect(shown('Cash in')).toEqual([null, 'unmatched']);
    expect(shown('Other cash')).toEqual([null, 'unmatched']);
    expect(proposalOf('Other trade')?.matches.map((match) => match.label)).toEqual(['Investment', 'Ignore']);

    // A rule written after the import is worked out by the same rule.
    unwrap(services.rules.update(services.rules.list({ search: 'Rule Cash' }).items[0].id, { level: 'suggestion' }));
    expect(shown('Cash in')).toEqual([null, 'unmatched']);
  });

  it('Approve adds a stock and a crypto currency the list does not have', () => {
    const { services, broker, exchange, rule, tx } = tradesSetup();
    rule('Buy');
    rule('Order', { results: [{ action: 'create', table: 'crypto_investments' }] });
    broker([{ bank_description: 'Buy', ...VWCE }]);
    exchange([{ bank_description: 'Order', bank_asset: 'SOL', bank_quantity: 3 }]);

    unwrap(services.proposals.approve(tx('Buy')));
    unwrap(services.proposals.approve(tx('Order')));

    expect(services.stocks.list({}).items.map((stock) => stock.ticker)).toEqual(['VWCE']);
    expect(services.cryptoCurrencies.list({}).items.map((coin) => coin.code)).toEqual(['SOL']);
    expect(services.investments.list({}).items).toMatchObject([{ stock: 'VWCE' }]);
    expect(services.cryptoInvestments.list({}).items).toMatchObject([{ asset: 'SOL' }]);
  });

  it('Approve answers Broker must be a broker for an investment on an account of a bank, the transaction stays pending, and no stock is added', () => {
    const { services, mono, file, rule, shown, tx } = tradesSetup();
    rule('Buy');
    file(mono, [{ bank_description: 'Buy', ...VWCE }]);

    expect(services.proposals.approve(tx('Buy'))).toMatchObject({
      ok: false,
      issues: [{ message: 'Broker must be a broker' }],
    });

    expect(shown('Buy')).toEqual(['Investment', 'sure']);
    expect(services.investments.list({}).total).toBe(0);
    expect(services.stocks.list({}).total).toBe(0);
  });

  it('Batch Approve makes every Sure trade of the selection, and two trades of one new ticker add it once', () => {
    const { services, broker, exchange, rule, tx } = tradesSetup();
    rule('Buy');
    rule('Order', { results: [{ action: 'create', table: 'crypto_investments' }] });
    rule('Maybe', { level: 'suggestion' });
    broker([
      { bank_description: 'Buy one', ...VWCE },
      { bank_description: 'Buy two', original_amount: -2000, bank_asset: 'VWCE', bank_quantity: 20 },
      { bank_description: 'Maybe', original_amount: -3000, bank_asset: 'VUAA', bank_quantity: 30 },
    ]);
    exchange([{ bank_description: 'Order', bank_asset: 'SOL', bank_quantity: 3 }]);

    const ids = ['Buy one', 'Buy two', 'Maybe', 'Order'].map(tx);
    expect(unwrap(services.proposals.batchApprove(ids))).toMatchObject({ approved: 3, ignored: 0, left: 1, failed: 0 });

    expect(
      services.investments.list({ sortBy: 'quantity', sortOrder: 'asc' }).items.map((row) => [row.stock, row.quantity]),
    ).toEqual([
      ['VWCE', 10],
      ['VWCE', 20],
    ]);
    expect(services.cryptoInvestments.list({}).total).toBe(1);
    expect(services.stocks.list({}).items.map((stock) => stock.ticker)).toEqual(['VWCE']);
  });
});

/** The steps of a file whose rows hold a trade and its fee: the fee is read without the asset and the quantity. */
const TRADE_AND_FEE: Record<string, string>[] = [
  { fee: '', fee_text: '' },
  {
    fee: 'original_amount',
    fee_text: 'bank_description',
    original_amount: '',
    bank_description: '',
    bank_asset: '',
    bank_quantity: '',
  },
];

describe('ProposalService: the fee of a trade', () => {
  it('the fee of a pending trade with a Sure proposal gets Commission of Investment, or of Crypto Investment, and Approve of it approves the trade first', () => {
    const { services, broker, exchange, rule, shown, tx } = tradesSetup();
    rule('Buy');
    rule('Order', { results: [{ action: 'create', table: 'crypto_investments' }] });
    broker([{ bank_description: 'Buy', ...VWCE, fee: -2, fee_text: 'Broker fee' }], TRADE_AND_FEE);
    exchange(
      [{ bank_description: 'Order', bank_asset: 'SOL', bank_quantity: 3, fee: -1, fee_text: 'Exchange fee' }],
      TRADE_AND_FEE,
    );

    expect(shown('Broker fee')?.[0]).toBe('Commission of Investment');
    expect(shown('Exchange fee')?.[0]).toBe('Commission of Crypto Investment');

    for (const fee of ['Broker fee', 'Exchange fee'])
      expect(unwrap(services.proposals.approve(tx(fee)))).toMatchObject({ status: 'approved', approved: 2 });

    const [investment] = services.investments.list({}).items;
    const [order] = services.cryptoInvestments.list({}).items;
    expect(investment.transaction_id).toBe(tx('Buy'));
    expect(order.transaction_id).toBe(tx('Order'));
    expect(services.commissions.list({ sortBy: 'original_amount', sortOrder: 'desc' }).items).toMatchObject([
      { original_amount: 2, investment_id: investment.id, transaction_id: tx('Broker fee') },
      { original_amount: 1, crypto_investment_id: order.id, transaction_id: tx('Exchange fee') },
    ]);
  });

  it('the fee of a trade whose proposal is a Suggestion gets Commission of operation with its date', () => {
    const { services, broker, rule, shown, tx } = tradesSetup();
    rule('Buy', { level: 'suggestion' });
    broker([{ bank_description: 'Buy', ...VWCE, fee: -2, fee_text: 'Broker fee' }], TRADE_AND_FEE);

    expect(shown('Buy')).toEqual(['Investment', 'suggestion']);
    expect(shown('Broker fee')?.[0]).toBe('Commission of operation, 7 Mar');
    expect(services.proposals.approve(tx('Broker fee'))).toMatchObject({
      ok: false,
      issues: [{ message: 'Approve the operation first' }],
    });
  });

  it('Batch Approve of a trade and its fee makes the investment and the commission linked to it', () => {
    const { services, broker, rule, shown, tx } = tradesSetup();
    rule('Buy');
    broker(
      [{ bank_description: 'Buy', ...VWCE, bank_commission_amount: 2, fee: -2, fee_text: 'Broker fee' }],
      [TRADE_AND_FEE[0], { ...TRADE_AND_FEE[1], bank_commission_amount: '' }],
    );
    expect(shown('Broker fee')).toEqual(['Commission of Investment', 'sure']);

    expect(unwrap(services.proposals.batchApprove([tx('Broker fee'), tx('Buy')]))).toMatchObject({
      approved: 2,
      ignored: 0,
      left: 0,
      failed: 0,
    });

    const [investment] = services.investments.list({}).items;
    expect(investment).toMatchObject({ stock: 'VWCE', original_amount: 1000 });
    expect(services.commissions.list({}).items).toMatchObject([{ original_amount: 2, investment_id: investment.id }]);
  });
});

describe('ProposalService: built-in rules leave trades out', () => {
  /** A row of 1000 USD of Main of Monobank or of Card of Privat. */
  const bank = (account: string, description: string, amount: number): FileRow => ({
    bank_description: description,
    original_amount: amount,
    original_currency: 'USD',
    date: '2026-03-07',
    account_number: account,
  });

  it('a buy and an equal deposit on another account are no transfer, and the deposit is paired with its real other side', () => {
    const { mono, privat, file, broker, shown } = tradesSetup();
    broker([{ bank_description: 'Buy', ...VWCE }]);
    file(mono, [bank('26205678', 'Deposit', 1000)]);

    expect(shown('Buy')).toEqual([null, 'unmatched']);
    expect(shown('Deposit')).toEqual([null, 'unmatched']);

    file(privat, [bank('11112222', 'Sent', -1000)]);

    expect(shown('Deposit')).toEqual(['Transfer from Privat Card', 'sure']);
    expect(shown('Sent')).toEqual(['Transfer to Monobank Main', 'sure']);
    expect(shown('Buy')).toEqual([null, 'unmatched']);
  });

  it('a buy of a stock on the day of its dividend is no tax of it, and the real tax keeps Tax of Dividend', () => {
    const { broker, rule, shown } = tradesSetup();
    rule('Dividend', { results: [{ action: 'create', table: 'dividends' }] });
    broker([
      { bank_description: 'Dividend', original_amount: 10, bank_asset: 'AAPL' },
      { bank_description: 'Withheld', original_amount: -1.5, bank_asset: 'AAPL' },
    ]);
    broker([{ bank_description: 'Buy', original_amount: -8, bank_asset: 'AAPL', bank_quantity: 1 }]);

    expect(shown('Buy')).toEqual([null, 'unmatched']);
    expect(shown('Withheld')).toEqual(['Tax of Dividend', 'sure']);
  });

  it('a sale with the description of an earlier buy is no refund', () => {
    const { broker, shown } = tradesSetup();
    broker([
      { bank_description: 'VWCE order', ...VWCE, date: '2026-03-05' },
      { bank_description: 'VWCE order.', ...VWCE, original_amount: 900 },
    ]);

    expect(shown('VWCE order')).toEqual([null, 'unmatched']);
    expect(shown('VWCE order.')).toEqual([null, 'unmatched']);
  });

  it('the fee of a sale that names the asset of the sale is its commission and not its tax', () => {
    const { broker, rule, proposalOf } = tradesSetup();
    broker(
      [{ bank_description: 'Sell', ...VWCE, original_amount: 1000, fee: -2, fee_text: 'Broker fee' }],
      [TRADE_AND_FEE[0], { ...TRADE_AND_FEE[1], bank_asset: 'bank_asset' }],
    );

    const labels = () => proposalOf('Broker fee')?.matches.map((match) => match.label);
    expect(labels()).toEqual(['Commission of operation, 7 Mar']);
    rule('Sell');
    expect(labels()).toEqual(['Commission of Investment']);
  });

  it('an import that gives a stored transaction its quantity works out its proposal and those of its neighbors again', () => {
    const { mono, privat, file, broker, rule, shown } = tradesSetup();
    rule('Buy');
    const order = { bank_description: 'Buy', bank_transaction_id: 'T1' };
    broker([order]);
    file(mono, [bank('26205678', 'Deposit', 1000)]);
    file(privat, [bank('11112222', 'Sent', -1000)]);
    expect(shown('Buy')).toEqual(['Transfer to Monobank Main', 'suggestion']);
    expect(shown('Deposit')).toEqual(['2 options', 'choice']);

    broker([{ ...order, ...VWCE }]);

    expect(shown('Buy')).toEqual(['Investment', 'sure']);
    expect(shown('Deposit')).toEqual(['Transfer from Privat Card', 'sure']);
    expect(shown('Sent')).toEqual(['Transfer to Monobank Main', 'sure']);
  });

  /** The steps of a file with a trade and its fee, both with the asset; the trade without its quantity when not read. */
  const withAsset = (quantity = true): Record<string, string>[] => [
    { ...TRADE_AND_FEE[0], ...(quantity ? {} : { bank_quantity: '' }) },
    { ...TRADE_AND_FEE[1], bank_asset: 'bank_asset', bank_transaction_id: '', bank_commission_amount: '' },
  ];
  /** A buy `-8.00` of VWCE and its fee `-0.05` of one row. */
  const buyWithFee = {
    ...VWCE,
    bank_description: 'Buy',
    bank_transaction_id: 'T1',
    original_amount: -8,
    fee: -0.05,
    fee_text: 'Fee',
  };
  /** A dividend `+10.00` of VWCE and its tax `-1.50` of the day of the trade, a row each. */
  const dividendAndTax = [
    { bank_description: 'Dividend', original_amount: 10, bank_asset: 'VWCE' },
    { bank_description: 'Withheld', original_amount: -1.5, bank_asset: 'VWCE' },
  ];

  it('the fee of the row of a buy on the day of a dividend of its stock is only its commission, Sure when the buy keeps it and a Suggestion when not, and the real tax keeps Tax of Dividend', () => {
    for (const [kept, level] of [
      [{ bank_commission_amount: 0.05 }, 'sure'],
      [{}, 'suggestion'],
    ] as const) {
      const { broker, rule, shown } = tradesSetup();
      rule('Dividend', { results: [{ action: 'create', table: 'dividends' }] });
      rule('Buy');
      broker(dividendAndTax);
      broker([{ ...buyWithFee, ...kept }], withAsset());

      expect(shown('Fee')).toEqual(['Commission of Investment', level]);
      expect(shown('Withheld')).toEqual(['Tax of Dividend', 'sure']);
    }
  });

  it('the fee of a row is worked out again when a later import gives its trade the quantity, and when the trade is deleted', () => {
    const { services, broker, rule, shown, tx } = tradesSetup();
    rule('Dividend', { results: [{ action: 'create', table: 'dividends' }] });
    rule('Buy');
    broker(dividendAndTax);
    broker([buyWithFee], withAsset(false));
    expect(shown('Fee')).toEqual(['Tax of Dividend', 'sure']);

    broker([buyWithFee], [withAsset()[0]]);
    expect(shown('Fee')).toEqual(['Commission of Investment', 'suggestion']);

    unwrap(services.transactions.batchDelete([tx('Buy')]));
    expect(shown('Fee')).toEqual(['Tax of Dividend', 'sure']);
  });

  it('with only Tax withheld of income enabled, the fee follows its trade too, and a dividend read after a buy of its stock gives a stored tax its proposal', () => {
    const setup = tradesSetup();
    const { services, broker, rule, shown, tx } = setup;
    for (const kind of ['transfer', 'cash', 'refund', 'commission'])
      unwrap(services.rules.update(builtInOf(setup, kind).id, { enabled: false }));
    rule('Dividend', { results: [{ action: 'create', table: 'dividends' }] });
    const [dividend, tax] = dividendAndTax;
    broker([tax]);
    expect(shown('Withheld')).toEqual([null, 'unmatched']);

    // The buy without its quantity and the dividend are of one account, date, and asset, the buy first. The dividend
    // has no fee, so the second step leaves its row out.
    broker([buyWithFee, dividend], withAsset(false));
    expect(shown('Withheld')).toEqual(['Tax of Dividend', 'sure']);
    expect(shown('Fee')).toEqual(['Tax of Dividend', 'sure']);

    broker([buyWithFee], [withAsset()[0]]);
    expect(shown('Fee')).toEqual([null, 'unmatched']);
    expect(shown('Withheld')).toEqual(['Tax of Dividend', 'sure']);

    unwrap(services.transactions.batchDelete([tx('Buy')]));
    expect(shown('Fee')).toEqual(['Tax of Dividend', 'sure']);
  });
});
