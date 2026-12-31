import { describe, expect, it } from 'vitest';
import type { FormatStep } from '@services';
import { applyFormat, fittingFormats, stepCounts } from '../../../src/csv';
import { unwrap } from '../helpers';
import { addAccount, format, newServices, step } from './helpers';
import type { Services } from './helpers';

const HEADER = [
  'Date',
  'Type',
  'Symbol',
  'Quantity',
  'Price',
  'Price Currency',
  'Gross Amount',
  'Commission',
  'Net Amount',
];

const KEYS = { amount: 'original_amount', currency: 'original_currency' };

const PRODUCT = { multiply: ['Quantity', 'Price'] };
const COMMISSION_IN_PRICE_CURRENCY = { multiply: ['Commission', 'Quantity', 'Price'], divide: ['Gross Amount'] };

const ofTypes = (...values: string[]) => ({ column: 'Type', condition: 'one-of' as const, values });
const withCommission = { column: 'Commission', condition: 'not-one-of' as const, values: [''] };

const EXCHANGE = ofTypes('Forex Trade Component');
const TRADE = ofTypes('Buy', 'Sell');

const BOUGHT = step({
  name: 'Exchange, bought side',
  filters: [EXCHANGE],
  columns: { Date: 'date', Quantity: 'original_amount' },
  fixed: { original_currency: 'EUR' },
});
const PAID = step({
  name: 'Exchange, paid side',
  filters: [EXCHANGE],
  columns: { Date: 'date', 'Price Currency': 'original_currency' },
  calculated: { original_amount: PRODUCT },
  sign: 'invert',
});
const TRADES = step({
  name: 'Trades',
  filters: [TRADE],
  columns: {
    Date: 'date',
    Symbol: 'bank_asset',
    Quantity: 'bank_quantity',
    Price: 'bank_price',
    'Price Currency': 'original_currency',
  },
  calculated: { original_amount: PRODUCT, bank_commission_amount: COMMISSION_IN_PRICE_CURRENCY },
  sign: 'invert',
});
const TRADE_COMMISSIONS = step({
  name: 'Trade commissions',
  filters: [TRADE, withCommission],
  columns: { Date: 'date', Symbol: 'bank_asset', 'Price Currency': 'original_currency' },
  calculated: { original_amount: COMMISSION_IN_PRICE_CURRENCY },
  sign: 'invert',
});
const BROKER: FormatStep[] = [
  BOUGHT,
  PAID,
  step({
    name: 'Exchange commissions',
    filters: [EXCHANGE, withCommission],
    columns: { Date: 'date', Commission: 'original_amount' },
    fixed: { original_currency: 'USD' },
  }),
  TRADES,
  TRADE_COMMISSIONS,
  step({
    name: 'Cash',
    filters: [ofTypes('Dividend')],
    columns: { Date: 'date', Symbol: 'bank_asset', 'Gross Amount': 'original_amount' },
    fixed: { original_currency: 'USD' },
  }),
];

const row = (type: string, symbol: string, ...cells: string[]) => ['2026-03-02', type, symbol, ...cells, ''];
const exchange = (quantity: string, price: string, gross = '-10.0', commission = '-') =>
  row('Forex Trade Component', 'EUR.USD', quantity, price, 'USD', gross, commission);
const trade = (quantity: string, price: string, currency: string, gross: string, commission: string) =>
  row(quantity.startsWith('-') ? 'Sell' : 'Buy', 'ABCD', quantity, price, currency, gross, commission);

function broker() {
  const services = newServices();
  const institution = unwrap(services.institutions.create({ name: 'Eastbroker', kind: 'broker', code: 'EB' }));
  const account = addAccount(services, { institution_id: institution.id, name: 'Trading' });
  return { services, institution, account };
}

function imported(steps: FormatStep[], rows: string[][], setup = broker()) {
  const { services, institution, account } = setup;
  const stored = unwrap(
    services.statementFormats.create(format(institution.id, { account: String(account.id), header: HEADER, steps })),
  );
  const file = [HEADER, ...rows];
  const read = applyFormat(file, stored, KEYS);
  const result = unwrap(
    services.transactions.importStatement(read.steps, {
      institution_id: institution.id,
      account_id: account.id,
      file_name: 'activity.csv',
      file_rows: file,
    }),
  );
  return { services, read, result };
}

const storedRows = (services: Services) =>
  services.transactions.list({ size: 1000, sortBy: 'id', sortOrder: 'asc' }).items;

const amounts = (services: Services) =>
  storedRows(services).map((each) => [each.original_amount, each.original_currency]);

const errorsOf = (failedRows: string[][]) => failedRows.slice(1).map((cells) => cells[cells.length - 1]);

describe('a step that calculates the amount from columns', () => {
  it('a statement with exchanges, trades in two currencies, and a dividend ends at the balance of each currency', () => {
    const { services, result } = imported(BROKER, [
      row('Dividend', 'WXYZ', '-', '-', '-', '30.0', '-'),
      exchange('1000.0', '1.10', '-10.0', '-2.0'),
      exchange('0.5', '1.1', '-4.2E-7'),
      exchange('-0.2', '1.09', '0.001'),
      trade('50.0', '10.0', 'EUR', '-545.0', '-3.27'),
      trade('2.0', '25.5', 'USD', '-51.0', '-1.0'),
    ]);
    expect(result.failed).toBe(0);
    const balances = Object.fromEntries(
      services.balanceChecks.list({}).items.map((each) => [each.currency, Number(each.balance.toFixed(4))]),
    );
    expect(balances).toEqual({ EUR: 497.3, USD: -1124.332 });
  });

  it('a buy is money out, a sale money in, and the commission of both is money out', () => {
    const { services } = imported(
      [TRADES, TRADE_COMMISSIONS],
      [trade('50.0', '10.0', 'EUR', '-545.0', '-3.27'), trade('-50.0', '10.0', 'EUR', '545.0', '-3.27')],
    );
    expect(storedRows(services).map((each) => [each.original_amount, each.bank_quantity, each.bank_price])).toEqual([
      [-500, 50, 10],
      [500, -50, 10],
      [-3, null, null],
      [-3, null, null],
    ]);
  });

  it('both directions of an exchange get opposite signs on their two sides', () => {
    const { services } = imported([BOUGHT, PAID], [exchange('1000.0', '1.10'), exchange('-200.0', '1.05')]);
    expect(amounts(services)).toEqual([
      [1000, 'EUR'],
      [-200, 'EUR'],
      [-1100, 'USD'],
      [210, 'USD'],
    ]);
  });

  it('a sign rule takes rows by the sign of the calculated amount', () => {
    const rows = [exchange('1000.0', '1.10'), exchange('-200.0', '1.05'), exchange('0', '1.05')];
    const taken = (sign: FormatStep['sign']) => {
      const { services } = imported([{ ...PAID, sign }], rows);
      return amounts(services).map(([amount]) => amount);
    };
    expect(taken('as-is')).toEqual([1100, -210, 0]);
    expect(taken('absolute')).toEqual([1100, 210, 0]);
    expect(taken('invert')).toEqual([-1100, 210, 0]);
    expect(taken('negative')).toEqual([210]);
    expect(taken('positive')).toEqual([1100]);
    expect(taken('non-negative')).toEqual([1100, 0]);
    expect(taken('non-positive')).toEqual([210, 0]);
  });

  it('the amount is kept to eight decimals, so small exchanges do not lose cents', () => {
    const { services } = imported(
      [PAID],
      Array.from({ length: 10 }, (_, at) => ({ quantity: `0.00${at + 1}`, price: '1.12345678' })).map(
        ({ quantity, price }) => exchange(quantity, price),
      ),
    );
    const total = storedRows(services).reduce((sum, each) => sum + each.original_amount, 0);
    expect(storedRows(services)[0].original_amount).toBe(-0.00112346);
    expect(total).toBeCloseTo(-(0.045 + 0.001) * 1.12345678, 6);
  });

  it('the columns are read in the number format of the file', () => {
    const { services } = imported([PAID], [exchange('1 000,50', '1,10'), exchange('2 000,00', '1,20')]);
    expect(amounts(services).map(([amount]) => amount)).toEqual([-1100.55, -2400]);
  });

  it('a number in scientific notation is read', () => {
    const { services, result } = imported([BOUGHT, PAID], [exchange('5.0E-4', '1.10'), exchange('-1.2E3', '1.10')]);
    expect(result.failed).toBe(0);
    expect(amounts(services).map(([amount]) => amount)).toEqual([0.0005, -1200, -0.00055, 1320]);
  });

  it('a row whose amount cannot be calculated fails with the column that stops it', () => {
    const { services, result } = imported(
      [TRADE_COMMISSIONS],
      [
        trade('-', '10.0', 'EUR', '-545.0', '-3.27'),
        trade('50.0', '', 'EUR', '-545.0', '-3.27'),
        trade('50.0', 'ten', 'EUR', '-545.0', '-3.27'),
        trade('50.0', '10.0', 'EUR', '0.0', '-3.27'),
        trade('50.0', '10.0', 'EUR', '-', '-3.27'),
        trade('50.0', '10.0', 'EUR', '-545.0', '-3.27'),
      ],
    );
    expect(errorsOf(result.failedRows)).toEqual([
      'Amount cannot be calculated: Quantity is blank',
      'Amount cannot be calculated: Price is blank',
      'Amount cannot be calculated: Price is not a number: ten',
      'Amount cannot be calculated: Gross Amount is 0',
      'Amount cannot be calculated: Gross Amount is blank',
    ]);
    expect(result.failedRows[0]).toEqual([...HEADER, 'Error']);
    expect(amounts(services)).toEqual([[-3, 'EUR']]);
  });

  it('a zero among the multiplied columns gives an amount of 0', () => {
    const { services } = imported([PAID], [exchange('0.0', '1.10')]);
    expect(amounts(services)).toEqual([[0, 'USD']]);
  });

  it('a trade without a commission has none, and one whose commission cannot be calculated fails', () => {
    const { services, result } = imported(
      [TRADES],
      [trade('50.0', '10.0', 'EUR', '-545.0', '-'), trade('50.0', '10.0', 'EUR', '0', '-3.27')],
    );
    expect(storedRows(services).map((each) => [each.original_amount, each.bank_commission_amount])).toEqual([
      [-500, null],
    ]);
    expect(errorsOf(result.failedRows)).toEqual(['Commission cannot be calculated: Gross Amount is 0']);
  });

  it('every number field can be calculated, with several columns multiplied and several divided by', () => {
    const { services, result } = imported(
      [
        step({
          name: 'Trades',
          columns: { Date: 'date', Symbol: 'bank_asset' },
          fixed: { original_currency: 'EUR', bank_original_currency: 'USD', bank_counterparty_currency: 'USD' },
          calculated: {
            original_amount: { multiply: ['Gross Amount'] },
            bank_quantity: { multiply: ['Net Amount'], divide: ['Price'] },
            bank_price: { multiply: ['Net Amount'], divide: ['Quantity'] },
            bank_original_amount: { multiply: ['Quantity', 'Price', 'Commission'] },
            bank_exchange_rate: { multiply: ['Gross Amount'], divide: ['Quantity', 'Price'] },
            bank_balance_after: { multiply: ['Net Amount', 'Price'], divide: ['Commission', 'Quantity'] },
            bank_counterparty_amount: { multiply: ['Net Amount'] },
          },
        }),
      ],
      [['2026-03-02', 'Buy', 'ABCD', '4.0', '5.0', 'EUR', '30.0', '2.0', '20.0']],
    );
    expect(result.failed).toBe(0);
    expect(storedRows(services)[0]).toMatchObject({
      original_amount: 30,
      bank_quantity: 4,
      bank_price: 5,
      bank_original_amount: 40,
      bank_exchange_rate: 1.5,
      bank_balance_after: 12.5,
      bank_counterparty_amount: 20,
    });
  });

  it('a field that may be empty stays empty when a column it is calculated from is blank, and fails on text or a division by 0', () => {
    const priced = step({
      name: 'Rows',
      columns: { Date: 'date', 'Net Amount': 'original_amount' },
      fixed: { original_currency: 'EUR' },
      calculated: { bank_price: { multiply: ['Gross Amount'], divide: ['Quantity'] } },
    });
    const of = (quantity: string, gross: string) => ['2026-03-02', 'Buy', 'ABCD', quantity, '', '', gross, '', '20.0'];
    const { services, result } = imported(
      [priced],
      [of('4.0', '10.0'), of('-', '10.0'), of('4.0', ''), of('0', '10.0'), of('four', '10.0')],
    );
    expect(storedRows(services).map((each) => each.bank_price)).toEqual([2.5, null, null]);
    expect(errorsOf(result.failedRows)).toEqual([
      'Price cannot be calculated: Quantity is 0',
      'Price cannot be calculated: Quantity is not a number: four',
    ]);
  });

  it('a step that calculates the quantity reads trades, so each row needs an asset and a quantity', () => {
    const trades = step({
      name: 'Trades',
      columns: { Date: 'date', Symbol: 'bank_asset', 'Gross Amount': 'original_amount' },
      fixed: { original_currency: 'EUR' },
      calculated: { bank_quantity: { multiply: ['Gross Amount'], divide: ['Price'] } },
    });
    const { services, result } = imported(
      [trades],
      [row('Buy', 'ABCD', '', '5.0', 'EUR', '30.0', ''), row('Buy', '', '', '5.0', 'EUR', '30.0', '')],
    );
    expect(storedRows(services).map((each) => each.bank_quantity)).toEqual([6]);
    expect(result.failed).toBe(1);
  });

  it('the commission of a trade is in the currency of the trade, and its own transaction is found as the commission of it', () => {
    const { services } = imported([TRADES, TRADE_COMMISSIONS], [trade('50.0', '10.0', 'EUR', '-545.0', '-3.27')]);
    const [operation, commission] = storedRows(services);
    expect([operation.bank_commission_amount, operation.original_currency]).toEqual([3, 'EUR']);
    const proposed = services.transactions
      .list({ withProposals: true })
      .items.find((each) => each.id === commission.id)?.proposal;
    expect(proposed).toMatchObject({ table: 'commissions', level: 'sure' });
  });

  it('a calculated amount that includes the commission is stored without it, after the sign rule', () => {
    const { services, read } = imported(
      [
        {
          ...PAID,
          columns: { ...PAID.columns, Commission: 'bank_commission_amount' },
          amount_includes_commission: true,
        },
      ],
      [exchange('1000.0', '1.10', '-10.0', '-2.0')],
    );
    expect(amounts(services)).toEqual([[-1098, 'USD']]);
    expect(services.transactions.statementAmounts(read.steps[0])).toEqual([-1098]);
  });

  it('the preview gives the amounts and the commissions the import stores, and null where one cannot be calculated', () => {
    const { services, read } = imported(
      [TRADES],
      [trade('50.0', '10.0', 'EUR', '-545.0', '-3.27'), trade('5.0', '', 'EUR', '-545.0', '-3.27')],
    );
    expect(services.transactions.statementAmounts(read.steps[0])).toEqual([-500, null]);
    expect(services.transactions.statementAmounts(read.steps[0], { field: 'bank_commission_amount' })).toEqual([
      3,
      null,
    ]);
  });

  it('a second import of the file finds every row again', () => {
    const setup = broker();
    const rows = [exchange('3.33', '1.1234'), trade('40.0', '12.5', 'EUR', '-545.0', '-3.27')];
    const { read } = imported(BROKER, rows, setup);
    const again = unwrap(
      setup.services.transactions.importStatement(read.steps, {
        institution_id: setup.institution.id,
        account_id: setup.account.id,
        file_name: 'again.csv',
      }),
    );
    expect([again.imported, again.duplicates]).toEqual([0, 4]);
  });
});

describe('a format with a calculated step', () => {
  const stored = (steps: FormatStep[]) => ({
    ...format(1, { header: HEADER, steps }),
    id: 1,
    last_used_at: null,
  });

  it('fits only a file with the columns the calculation reads', () => {
    expect(fittingFormats([HEADER], [stored([TRADES])])).toHaveLength(1);
    expect(fittingFormats([HEADER.filter((name) => name !== 'Gross Amount')], [stored([TRADES])])).toEqual([]);
  });

  it('counts the rows the sign of the calculated amount leaves', () => {
    const rows = [HEADER, exchange('1000.0', '1.10'), exchange('-200.0', '1.05'), exchange('-', '1.05')];
    expect(stepCounts(rows, stored([{ ...PAID, sign: 'positive' }]), KEYS)).toEqual([{ rows: 2, overlap: 0 }]);
  });

  it('a zero in scientific notation counts as zero', () => {
    const rows = [HEADER, exchange('0E-7', '1.10'), exchange('5E-7', '1.10')];
    expect(stepCounts(rows, stored([{ ...PAID, sign: 'positive' }]), KEYS)).toEqual([{ rows: 1, overlap: 0 }]);
  });

  it('is read back as it was given, goes to a file and comes from it', () => {
    const { services, institution, account } = broker();
    const given = format(institution.id, { account: String(account.id), header: HEADER, steps: BROKER });
    const created = unwrap(services.statementFormats.create(given));
    expect(created.steps).toEqual(BROKER);
    const file = services.statementFormats.toFile();
    unwrap(services.statementFormats.batchDelete([created.id]));
    expect(unwrap(services.statementFormats.importFile(file)).imported).toBe(1);
    expect(services.statementFormats.all()[0].steps).toEqual(BROKER);
  });

  it('a step without a calculation is stored and written without the key', () => {
    const { services, institution, account } = broker();
    const plain = step({ calculated: {} });
    unwrap(services.statementFormats.create(format(institution.id, { account: String(account.id), steps: [plain] })));
    expect(services.statementFormats.all()[0].steps).toEqual([step()]);
    expect(services.statementFormats.toFile()).not.toContain('calculated');
  });

  it.each([
    {
      why: 'a field that is no number',
      given: step({ calculated: { bank_asset: PRODUCT } }),
      message: 'Step "Transactions": bank_asset is not a number, so it cannot be calculated',
    },
    {
      why: 'no column to multiply',
      given: step({ columns: { Date: 'date' }, calculated: { original_amount: { multiply: [] } } }),
      message: 'Step "Transactions": a calculated field needs a column to multiply',
    },
    {
      why: 'an amount also mapped',
      given: step({ calculated: { original_amount: PRODUCT } }),
      message: 'Step "Transactions": Amount is both calculated and mapped',
    },
    {
      why: 'a commission also set by hand',
      given: step({
        fixed: { bank_commission_amount: '1' },
        calculated: { bank_commission_amount: PRODUCT },
      }),
      message: 'Step "Transactions": Commission is both calculated and mapped',
    },
  ])('$why is refused', ({ given, message }) => {
    const { services, institution, account } = broker();
    const result = services.statementFormats.create(
      format(institution.id, { account: String(account.id), steps: [given] }),
    );
    expect(result).toEqual({ ok: false, issues: [{ field: 'steps', message }] });
  });
});
