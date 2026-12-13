import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { StatementFormat } from '@services';
import { applyFormat, fittingFormats, readCsv } from '../../../src/csv';
import { unwrap } from '../helpers';
import { addAccount, addBank, newServices } from './helpers';
import type { Services } from './helpers';

/** The sample files of statements: invented people, accounts, and amounts. */
const SAMPLES = path.resolve('tests/fixtures/statements');

/** A step that reads these columns, takes every row, and keeps the sign. */
const step = (name: string, columns: Record<string, string>, more: Partial<StatementFormat['steps'][number]> = {}) => ({
  name,
  filters: [],
  columns,
  fixed: {},
  sign: 'as-is' as const,
  ...more,
});

/**
 * The accounts of the bank of a sample: Current 26••••1111 with the closed card Black ending in 0411, Wallet
 * 47••••3344, and Savings by its IBAN.
 */
function bank(services: Services) {
  const north = addBank(services, 'Northbank');
  const current = addAccount(services, {
    institution_id: north.id,
    name: 'Current',
    account_number: '26201111',
    currency: 'EUR',
  });
  const wallet = addAccount(services, { institution_id: north.id, name: 'Wallet', account_number: '4711223344/2010' });
  const savings = addAccount(services, {
    institution_id: north.id,
    name: 'Savings',
    iban: 'UA21 3223 1300 0000 0000 0000 9999',
  });
  unwrap(
    services.cards.create({
      account_id: current.id,
      name: 'Black',
      currency: 'EUR',
      last_four: '0411',
      status: 'closed',
    }),
  );
  return { north, current, wallet, savings };
}

type Bank = ReturnType<typeof bank>;

/** A case of a layout: its file, its format, and the transactions its import stores. */
type Sample = {
  file: string;
  format: (accounts: Bank) => Omit<StatementFormat, 'name' | 'institution_id'>;
  stored: (accounts: Bank) => Record<string, unknown>[];
};

/** The account of the file of a format: Current. */
const ofCurrent = ({ current }: Bank) => ({ account: String(current.id) });

const samples: Record<string, Sample> = {
  'rows above the header': {
    file: 'rows-above-header.csv',
    format: (accounts) => ({
      ...ofCurrent(accounts),
      header: ['Date', 'Description', 'Amount'],
      steps: [step('Cards', { Date: 'date', Description: 'bank_description', Amount: 'original_amount' })],
    }),
    stored: ({ current }) => [
      {
        date: '2026-03-05',
        original_amount: -4.5,
        original_currency: 'EUR',
        bank_description: 'Coffee House',
        account_id: current.id,
      },
      {
        date: '2026-03-07',
        original_amount: -12,
        original_currency: 'EUR',
        bank_description: 'Book Shop',
        account_id: current.id,
      },
    ],
  },
  'another encoding and separator': {
    file: 'encoding-and-separator.csv',
    format: ({ wallet }) => ({
      account: String(wallet.id),
      header: ['Дата', 'Опис', 'Сума'],
      steps: [
        step(
          'Operations',
          { Дата: 'date', Опис: 'bank_description', Сума: 'original_amount' },
          { fixed: { original_currency: 'UAH' } },
        ),
      ],
    }),
    stored: ({ wallet }) => [
      {
        date: '2026-03-02',
        original_amount: -45.5,
        original_currency: 'UAH',
        bank_description: 'Кава',
        account_id: wallet.id,
      },
      {
        date: '2026-03-03',
        original_amount: 120,
        original_currency: 'UAH',
        bank_description: 'Повернення',
        account_id: wallet.id,
      },
    ],
  },
  'a footer': {
    file: 'footer.csv',
    format: (accounts) => ({
      ...ofCurrent(accounts),
      header: ['Date', 'Text', 'Amount'],
      steps: [
        step(
          'Payments',
          { Date: 'date', Text: 'bank_description', Amount: 'original_amount' },
          { filters: [{ column: 'Text', condition: 'not-one-of', values: [''] }] },
        ),
      ],
    }),
    stored: ({ current }) => [
      {
        date: '2026-03-02',
        original_amount: -20,
        original_currency: 'EUR',
        bank_description: 'Grocer',
        account_id: current.id,
      },
      {
        date: '2026-03-04',
        original_amount: -8.25,
        original_currency: 'EUR',
        bank_description: 'Pharmacy',
        account_id: current.id,
      },
    ],
  },
  'a row taken by two steps': {
    file: 'row-two-steps.csv',
    format: ({ wallet }) => ({
      account: String(wallet.id),
      header: ['Date', 'Operation', 'Asset', 'Quantity', 'Amount', 'Fee'],
      steps: [
        step(
          'Trades',
          {
            Date: 'date',
            Operation: 'bank_direction',
            Asset: 'bank_asset',
            Quantity: 'bank_quantity',
            Amount: 'original_amount',
          },
          { fixed: { original_currency: 'USD' } },
        ),
        step(
          'Fees',
          { Date: 'date', Asset: 'bank_asset', Fee: 'original_amount' },
          { fixed: { original_currency: 'USD', bank_description: 'Fee' } },
        ),
      ],
    }),
    stored: ({ wallet }) => [
      {
        date: '2026-03-03',
        original_amount: -500,
        original_currency: 'USD',
        bank_asset: 'ACME',
        bank_quantity: 10,
        bank_direction: 'Buy',
        bank_description: null,
        account_id: wallet.id,
      },
      {
        date: '2026-03-10',
        original_amount: 210,
        original_currency: 'USD',
        bank_asset: 'ACME',
        bank_quantity: 4,
        bank_direction: 'Sell',
        bank_description: null,
        account_id: wallet.id,
      },
      {
        date: '2026-03-03',
        original_amount: -1.5,
        original_currency: 'USD',
        bank_asset: 'ACME',
        bank_quantity: null,
        bank_direction: null,
        bank_description: 'Fee',
        account_id: wallet.id,
      },
      {
        date: '2026-03-10',
        original_amount: -1,
        original_currency: 'USD',
        bank_asset: 'ACME',
        bank_quantity: null,
        bank_direction: null,
        bank_description: 'Fee',
        account_id: wallet.id,
      },
    ],
  },
  'amount that includes the commission': {
    file: 'amount-includes-commission.csv',
    format: (accounts) => ({
      ...ofCurrent(accounts),
      header: ['Date', 'Description', 'Amount', 'Commission'],
      steps: [
        step(
          'Card',
          {
            Date: 'date',
            Description: 'bank_description',
            Amount: 'original_amount',
            Commission: 'bank_commission_amount',
          },
          { amount_includes_commission: true },
        ),
        step(
          'Fees',
          { Date: 'date', Commission: 'original_amount' },
          {
            filters: [{ column: 'Commission', condition: 'not-one-of', values: ['', '0.00'] }],
            fixed: { bank_description: 'Commission' },
            sign: 'invert',
          },
        ),
      ],
    }),
    stored: () => [
      { date: '2026-03-02', original_amount: -1000, bank_commission_amount: 10, bank_description: 'Grocery Store' },
      { date: '2026-03-04', original_amount: -25, bank_commission_amount: 0, bank_description: 'Bookshop' },
      { date: '2026-03-06', original_amount: 1000, bank_commission_amount: 10, bank_description: 'Transfer received' },
      { date: '2026-03-02', original_amount: -10, bank_commission_amount: null, bank_description: 'Commission' },
      { date: '2026-03-06', original_amount: -10, bank_commission_amount: null, bank_description: 'Commission' },
    ],
  },
  'money out written positive, with an amount that includes the commission': {
    file: 'amount-includes-commission-inverted.csv',
    format: (accounts) => ({
      ...ofCurrent(accounts),
      header: ['Date', 'Description', 'Amount', 'Fee'],
      steps: [
        step(
          'Card',
          { Date: 'date', Description: 'bank_description', Amount: 'original_amount', Fee: 'bank_commission_amount' },
          { sign: 'invert', amount_includes_commission: true },
        ),
        step(
          'Fees',
          { Date: 'date', Fee: 'original_amount' },
          {
            filters: [{ column: 'Fee', condition: 'not-one-of', values: [''] }],
            fixed: { bank_description: 'Fee' },
          },
        ),
      ],
    }),
    stored: () => [
      { date: '2026-03-02', original_amount: -3000, bank_commission_amount: -0.25, bank_description: 'Hotel' },
      { date: '2026-03-05', original_amount: 50, bank_commission_amount: null, bank_description: 'Refund' },
      { date: '2026-03-02', original_amount: -0.25, bank_commission_amount: null, bank_description: 'Fee' },
    ],
  },
  'money out and money in in their own columns, both with the commission in them': {
    file: 'amount-includes-commission-two-columns.csv',
    format: (accounts) => ({
      ...ofCurrent(accounts),
      header: ['Date', 'Description', 'Money out', 'Money in', 'Fee'],
      steps: [
        step(
          'Money out',
          {
            Date: 'date',
            Description: 'bank_description',
            'Money out': 'original_amount',
            Fee: 'bank_commission_amount',
          },
          {
            filters: [{ column: 'Money out', condition: 'not-one-of', values: [''] }],
            sign: 'invert',
            amount_includes_commission: true,
          },
        ),
        step(
          'Money in',
          {
            Date: 'date',
            Description: 'bank_description',
            'Money in': 'original_amount',
            Fee: 'bank_commission_amount',
          },
          {
            filters: [{ column: 'Money in', condition: 'not-one-of', values: [''] }],
            amount_includes_commission: true,
          },
        ),
        step(
          'Fees',
          { Date: 'date', Fee: 'original_amount' },
          {
            filters: [{ column: 'Fee', condition: 'not-one-of', values: [''] }],
            fixed: { bank_description: 'Fee' },
            sign: 'invert',
          },
        ),
      ],
    }),
    stored: () => [
      {
        date: '2026-03-03',
        original_amount: -510.3,
        bank_commission_amount: 2.1,
        bank_description: 'Exchanged to EUR',
      },
      {
        date: '2026-03-03',
        original_amount: 20410.5,
        bank_commission_amount: 0.43,
        bank_description: 'Exchanged from USD',
      },
      { date: '2026-03-07', original_amount: 100, bank_commission_amount: null, bank_description: 'Top-up' },
      { date: '2026-03-03', original_amount: -2.1, bank_commission_amount: null, bank_description: 'Fee' },
      { date: '2026-03-03', original_amount: -0.43, bank_commission_amount: null, bank_description: 'Fee' },
    ],
  },
  'rows no step takes': {
    file: 'rows-no-step-takes.csv',
    format: (accounts) => ({
      ...ofCurrent(accounts),
      header: ['Date', 'Kind', 'Amount', 'Description'],
      steps: [
        step(
          'Cards',
          { Date: 'date', Amount: 'original_amount', Description: 'bank_description' },
          { filters: [{ column: 'Kind', condition: 'one-of', values: ['Card'] }] },
        ),
      ],
    }),
    stored: ({ current }) => [
      {
        date: '2026-03-01',
        original_amount: -12.5,
        original_currency: 'EUR',
        bank_description: 'Grocer',
        account_id: current.id,
      },
      {
        date: '2026-03-03',
        original_amount: -40,
        original_currency: 'EUR',
        bank_description: 'Fuel',
        account_id: current.id,
      },
    ],
  },
  'a currency in a header': {
    file: 'currency-in-header.csv',
    // The format was made from a file in USD: the brackets of a header do not keep it from fitting.
    format: ({ wallet }) => ({
      account: String(wallet.id),
      header: ['Date', 'Amount (USD)', 'Note'],
      steps: [step('Payments', { Date: 'date', 'Amount (USD)': 'original_amount', Note: 'bank_description' })],
    }),
    stored: ({ wallet }) => [
      {
        date: '2026-03-06',
        original_amount: -15,
        original_currency: 'EUR',
        bank_description: 'Museum',
        account_id: wallet.id,
      },
      {
        date: '2026-03-08',
        original_amount: -6.4,
        original_currency: 'EUR',
        bank_description: 'Bakery',
        account_id: wallet.id,
      },
    ],
  },
  'money out and money in': {
    file: 'money-out-money-in.csv',
    format: (accounts) => ({
      ...ofCurrent(accounts),
      header: ['Date', 'Description', 'Money out', 'Money in'],
      steps: [
        step(
          'Money out',
          { Date: 'date', Description: 'bank_description', 'Money out': 'original_amount' },
          { filters: [{ column: 'Money out', condition: 'not-one-of', values: [''] }], sign: 'invert' },
        ),
        step(
          'Money in',
          { Date: 'date', Description: 'bank_description', 'Money in': 'original_amount' },
          { filters: [{ column: 'Money in', condition: 'not-one-of', values: [''] }] },
        ),
      ],
    }),
    stored: ({ current }) => [
      {
        date: '2026-03-01',
        original_amount: -800,
        original_currency: 'EUR',
        bank_description: 'Rent',
        account_id: current.id,
      },
      {
        date: '2026-03-05',
        original_amount: 2500,
        original_currency: 'EUR',
        bank_description: 'Salary',
        account_id: current.id,
      },
    ],
  },
  'several accounts by card and by number': {
    file: 'accounts-by-card-and-number.csv',
    format: () => ({
      header: ['Date', 'Card', 'Account', 'Amount', 'Description'],
      steps: [
        step(
          'Operations',
          {
            Date: 'date',
            Card: 'card_number',
            Account: 'account_number',
            Amount: 'original_amount',
            Description: 'bank_description',
          },
          { fixed: { original_currency: 'EUR' } },
        ),
      ],
    }),
    stored: ({ current, wallet, savings }) => [
      {
        date: '2026-03-01',
        original_amount: -10,
        original_currency: 'EUR',
        bank_description: 'Taxi',
        account_id: current.id,
      },
      {
        date: '2026-03-02',
        original_amount: -3,
        original_currency: 'EUR',
        bank_description: 'Snack',
        account_id: wallet.id,
      },
      {
        date: '2026-03-03',
        original_amount: -7,
        original_currency: 'EUR',
        bank_description: 'Bus',
        account_id: savings.id,
      },
    ],
  },
};

describe('StatementFormatService: sample files', () => {
  it.each(Object.entries(samples))(
    'a sample file of each case of a layout, read by its format and imported, stores the expected transactions: %s',
    (_name, sample) => {
      const services = newServices();
      const accounts = bank(services);
      unwrap(
        services.statementFormats.create({
          name: 'Sample',
          institution_id: accounts.north.id,
          ...sample.format(accounts),
        }),
      );
      const formats = services.statementFormats.all();
      const bytes = new Uint8Array(readFileSync(path.join(SAMPLES, sample.file)));
      // As the wizard reads a file: the formats that fit it, then the rows from the header row of the format.
      const first = readCsv(bytes);
      const [fitting] = fittingFormats(first.lead, formats);
      expect(fitting?.format.name).toBe('Sample');
      const { rows } = readCsv(bytes, { ...first.settings, headerRow: fitting.headerRow });
      const read = applyFormat(rows, fitting.format, { amount: 'original_amount', currency: 'original_currency' });
      const result = unwrap(
        services.transactions.importStatement(
          read.steps.map(({ rows: taken, ...each }) => ({ ...each, rows: taken })),
          {
            institution_id: accounts.north.id,
            ...(fitting.format.account ? { account_id: Number(fitting.format.account) } : {}),
            file_name: sample.file,
            format_id: fitting.format.id,
          },
        ),
      );
      expect(result.failed).toBe(0);
      const expected = sample.stored(accounts);
      const keys = Object.keys(expected[0]);
      const stored = services.transactions
        .list({ size: 100, sortBy: 'id', sortOrder: 'asc' })
        .items.map((transaction) =>
          Object.fromEntries(keys.map((key) => [key, (transaction as Record<string, unknown>)[key]])),
        );
      expect(stored).toEqual(expected);
    },
  );
});

describe('who paid the commission an amount includes', () => {
  it.each([
    { side: 'bank', amount: '-2010', commission: '10', sign: 'as-is', stored: [-2000, 10] },
    { side: 'bank', amount: '2010', commission: '10', sign: 'invert', stored: [-2000, 10] },
    { side: 'bank', amount: '45152.94', commission: '100.76', sign: 'as-is', stored: [45253.7, 100.76] },
    { side: 'Cash', amount: '-2010', commission: '10', sign: 'invert', stored: [2000, null] },
    { side: 'Cash', amount: '-2010', commission: '10', sign: 'absolute', stored: [2000, null] },
  ] as const)(
    'a row of $amount with a commission of $commission, read with $sign on the $side side, is stored as $stored.0',
    ({ side, amount, commission, sign, stored }) => {
      const services = newServices();
      const { north, current } = bank(services);
      const cash = addAccount(services, { name: 'Purse', currency: 'EUR' });
      const columns = { Date: 'date', Amount: 'original_amount', Commission: 'bank_commission_amount' };
      const format = unwrap(
        services.statementFormats.create({
          name: 'Card',
          institution_id: north.id,
          account: String(current.id),
          header: Object.keys(columns),
          steps: [
            step('Step', columns, {
              sign,
              amount_includes_commission: true,
              ...(side === 'Cash' ? { commission_paid_by: 'other-side', fixed: { account_id: String(cash.id) } } : {}),
            }),
          ],
        }),
      );
      const { steps } = applyFormat([Object.keys(columns), ['2026-03-02', amount, commission]], format, {
        amount: 'original_amount',
        currency: 'original_currency',
      });
      expect(steps.map((each) => services.transactions.statementAmounts(each))).toEqual([[stored[0]]]);
      unwrap(
        services.transactions.importStatement(steps, {
          institution_id: north.id,
          account_id: current.id,
          file_name: 'statement.csv',
        }),
      );
      const { items } = services.transactions.list();
      expect(items.map((each) => [each.original_amount, each.bank_commission_amount])).toEqual([stored]);
    },
  );
});
