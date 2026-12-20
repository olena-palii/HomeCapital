import { describe, expect, it } from 'vitest';
import { addAccount, addRate } from '../balances/helpers';
import { builtInOf, builtInSetup, importRows, sideOf, unwrap, wallet } from './helpers';
import type { RowSide } from './helpers';

function rowsSetup() {
  const setup = builtInSetup();
  const { services, mono, black, proposalOf } = setup;
  const exchange = (name: string) => {
    const { id } = unwrap(services.institutions.create({ name, kind: 'exchange' }));
    return addAccount(services, { institution_id: id, name: 'Main' });
  };
  const binance = exchange('Binance');
  const okx = exchange('OKX');
  const cash = addAccount(services, { name: 'Wallet' });
  const rows = (...given: RowSide[][]) => importRows(services, mono, given);
  const bank = (amount: number, values: Record<string, unknown> = {}): RowSide => ({
    note: 'Bank',
    amount,
    account: black,
    ...values,
  });
  const targets = (description: string) =>
    proposalOf(description)?.matches.map((match) => match.target?.bank_description) ?? [];
  const lines = (description: string) => proposalOf(description)?.matches.map((match) => match.rules[0].lines[0]) ?? [];
  return { ...setup, binance, okx, cash, rows, bank, targets, lines };
}

describe('ProposalService: the sides of a transfer in one row', () => {
  it('money out of a bank and its other side on an exchange, read from one row, are one transfer, Sure from both sides', () => {
    const { binance, rows, bank, shown, lines } = rowsSetup();
    rows([bank(-1000), { note: 'P2P', amount: 1000, account: binance }]);
    expect(shown('Bank')).toEqual(['Transfer to Binance Main', 'sure']);
    expect(shown('P2P')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect([lines('Bank'), lines('P2P')]).toEqual([['Same row of the statement'], ['Same row of the statement']]);
  });

  it('a withdrawal whose amount includes the commission and its side on Cash are one transfer of one amount, and the commission is only on the bank', () => {
    const { services, mono, black, cash, shown, lines } = rowsSetup();
    const step = (note: string, account: { id: number }, amount: string) => ({
      name: note,
      rows: [
        ['date', 'original_amount', 'original_currency', 'bank_commission_amount', 'bank_description', 'account_id'],
        ['2026-03-03', amount, 'EUR', '10', note, String(account.id)],
      ],
      columns: Object.fromEntries(
        [
          'date',
          'original_amount',
          'original_currency',
          'bank_commission_amount',
          'bank_description',
          'account_id',
        ].map((key) => [key, key]),
      ),
      positions: [1],
      amount_includes_commission: true,
    });
    unwrap(
      services.transactions.importStatement(
        [step('ATM', black, '-2010'), { ...step('Cash', cash, '2010'), commission_paid_by: 'other-side' as const }],
        { institution_id: mono.id, file_name: 'statement.csv' },
      ),
    );
    expect(
      services.transactions
        .list({ sortBy: 'id', sortOrder: 'asc' })
        .items.map((each) => [each.bank_description, each.original_amount, each.bank_commission_amount]),
    ).toEqual([
      ['ATM', -2000, 10],
      ['Cash', 2000, null],
    ]);
    expect(shown('ATM')).toEqual(['Transfer to Cash Wallet', 'sure']);
    expect(shown('Cash')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect([lines('ATM'), lines('Cash')]).toEqual([['Same row of the statement'], ['Same row of the statement']]);
  });

  it('two transactions that are the only ones of their row are a transfer whatever their amounts, and the reason says by how much they differ', () => {
    const { binance, rows, bank, shown, lines } = rowsSetup();
    rows([bank(-1000), { note: 'P2P', amount: 880, account: binance }]);
    expect(shown('Bank')).toEqual(['Transfer to Binance Main', 'sure']);
    expect(shown('P2P')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect([...lines('Bank'), ...lines('P2P')]).toEqual([
      'Same row of the statement, amount differs by 12%',
      'Same row of the statement, amount differs by 12%',
    ]);
  });

  it('of two sides in a row the only one within the close percent is Sure, and the other gets no proposal of the rule with a taken side', () => {
    const { binance, okx, rows, bank, shown, targets, lines } = rowsSetup();
    rows([
      bank(-1000),
      { note: 'To Binance', amount: 985, account: binance },
      { note: 'To OKX', amount: 700, account: okx },
    ]);
    expect(shown('Bank')).toEqual(['Transfer to Binance Main', 'sure']);
    expect([targets('Bank'), targets('To Binance')]).toEqual([['To Binance'], ['Bank']]);
    expect(lines('Bank')).toEqual(['Same row of the statement, amount differs by 1.5%']);
    expect(shown('To Binance')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(shown('To OKX')).toEqual([null, 'unmatched']);
  });

  it('two sides within the close percent are a Choice of both, the closest amount first', () => {
    const { binance, okx, rows, bank, shown, targets } = rowsSetup();
    rows([
      bank(-1000),
      { note: 'To Binance', amount: 990, account: binance },
      { note: 'To OKX', amount: 1000, account: okx },
    ]);
    expect(shown('Bank')).toEqual(['2 options', 'choice']);
    expect(targets('Bank')).toEqual(['To OKX', 'To Binance']);
    const eachWithinTheLimitOfTheBankItShares = ['Transfer from Monobank Black', 'suggestion'];
    expect(shown('To OKX')).toEqual(eachWithinTheLimitOfTheBankItShares);
    expect(shown('To Binance')).toEqual(eachWithinTheLimitOfTheBankItShares);
  });

  it('several sides, all outside the close percent, are a Choice of all of them, the closest amount first', () => {
    const { binance, okx, rows, bank, shown, targets } = rowsSetup();
    rows([
      bank(-1000),
      { note: 'To Binance', amount: 600, account: binance },
      { note: 'To OKX', amount: 800, account: okx },
    ]);
    expect(shown('Bank')).toEqual(['2 options', 'choice']);
    expect(targets('Bank')).toEqual(['To OKX', 'To Binance']);
  });

  it('one side outside the close percent, in a row that gave more, is a Suggestion', () => {
    const { main, binance, rows, bank, shown, lines } = rowsSetup();
    rows([
      bank(-1000),
      { note: 'Other money out', amount: -300, account: main },
      { note: 'P2P', amount: 900, account: binance },
    ]);
    expect(shown('Bank')).toEqual(['Transfer to Binance Main', 'suggestion']);
    expect(lines('Bank')).toEqual(['Same row of the statement, amount differs by 10%']);
  });

  it('a side in another currency is compared by the stored rate, one whose amount the other side names counts as equal, and one without a rate comes last', () => {
    const { services, binance, okx, rows, bank, shown, targets, lines } = rowsSetup();
    addRate(services, '2026-03-03', 'USD', 'EUR', 0.9);
    const usdWorth990EurOnePercentLess = 1100;
    const kraken = addAccount(services, {
      institution_id: unwrap(services.institutions.create({ name: 'Kraken', kind: 'exchange' })).id,
      name: 'Main',
    });
    rows(
      [
        bank(-1000, { note: 'Rated' }),
        { note: 'Without a rate', amount: 1000, original_currency: 'GBP', account: okx },
        { note: 'By the rate', amount: usdWorth990EurOnePercentLess, original_currency: 'USD', account: binance },
      ],
      [
        bank(-500, { note: 'Named', bank_counterparty_amount: 12600, bank_counterparty_currency: 'CZK' }),
        { note: 'Near', amount: 490, account: binance },
        { note: 'Its amount', amount: 12600, original_currency: 'CZK', account: okx },
      ],
      [
        bank(-300, { note: 'All far' }),
        { note: 'No rate', amount: 300, original_currency: 'GBP', account: okx },
        { note: 'Farther', amount: 100, account: binance },
        { note: 'Far', amount: 200, account: kraken },
      ],
    );
    expect(targets('Rated')).toEqual(['By the rate']);
    expect(shown('Rated')).toEqual(['Transfer to Binance Main', 'sure']);
    expect(lines('Rated')).toEqual(['Same row of the statement, amount differs by 1%']);
    expect(targets('Named')).toEqual(['Its amount', 'Near']);
    expect(lines('Named')).toEqual(['Same row of the statement', 'Same row of the statement, amount differs by 2%']);
    expect(targets('All far')).toEqual(['Far', 'Farther', 'No rate']);
  });

  it('the fee of a row is no side of its transfer, and the transfer stays Sure', () => {
    const { cash, rows, bank, shown, targets } = rowsSetup();
    rows([
      bank(-1000, { bank_commission_amount: 10 }),
      { note: 'Fee', amount: -10, account: bank(0).account },
      { note: 'Cash', amount: 1000, account: cash },
    ]);
    expect(shown('Bank')).toEqual(['Transfer to Cash Wallet', 'sure']);
    expect(shown('Cash')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(targets('Cash')).toEqual(['Bank']);
    expect(shown('Fee')).toEqual(['Commission of Transfer', 'sure']);
  });

  it('the tax of a row is no side of its transfer', () => {
    const { services, binance, xtb, trading, shown, targets } = rowsSetup();
    const usd = { original_currency: 'USD', bank_asset: 'AAPL' };
    importRows(services, xtb, [
      [
        { note: 'Dividend', amount: 10, account: trading, ...usd },
        { note: 'Tax', amount: -9, account: trading, ...usd },
        { note: 'Moved on', amount: -8, account: binance, original_currency: 'USD' },
        { note: 'Received', amount: 9, account: binance, original_currency: 'USD' },
      ],
    ]);
    const unmatchedThoughTheTaxIsTheOnlyEqualMoneyOut = [null, 'unmatched'];
    expect(shown('Received')).toEqual(unmatchedThoughTheTaxIsTheOnlyEqualMoneyOut);
    expect(targets('Dividend')).toEqual(['Moved on']);
    expect(targets('Tax')).toEqual(['Dividend']);
  });

  it('an equal payment of another row or of another file is no target while the row gives a side', () => {
    const { mono, privat, main, binance, okx, file, rows, bank, shown, targets } = rowsSetup();
    rows(
      [
        bank(-1000),
        { note: 'To Binance', amount: 900, account: binance },
        { note: 'To OKX', amount: 800, account: okx },
      ],
      [{ note: 'Other row', amount: 1000, account: main }],
    );
    file(privat, [{ bank_description: 'Other file', original_amount: 1000, account_number: '11112222' }]);
    file(mono, [{ bank_description: 'Own money', original_amount: -900, account_number: '26205678' }]);
    expect(targets('Bank')).toEqual(['To Binance', 'To OKX']);
    expect(targets('To Binance')).toEqual(['Bank']);
    for (const other of ['Other row', 'Other file', 'Own money']) expect(shown(other)).toEqual([null, 'unmatched']);
  });

  it('in a row with a side on Cash and one on an exchange, the one within its percent is Sure and hides the other, and two within theirs are a Conflict', () => {
    const { binance, cash, rows, bank, shown, targets, proposalOf } = rowsSetup();
    rows(
      [
        bank(-1000, { note: 'One within' }),
        { note: 'Cash', amount: 1000, account: cash },
        { note: 'P2P', amount: 700, account: binance },
      ],
      [
        bank(-500, { note: 'Both within' }),
        { note: 'Cash 500', amount: 500, account: cash },
        { note: 'P2P 495', amount: 495, account: binance },
      ],
    );
    expect(shown('One within')).toEqual(['Transfer to Cash Wallet', 'sure']);
    expect(targets('One within')).toEqual(['Cash']);
    expect(proposalOf('One within')?.matches[0].rules[0].name).toBe('Built-in: Opposite side of cash transfer');
    expect(shown('Both within')).toEqual(['Several matches', 'conflict']);
    expect(targets('Both within').sort()).toEqual(['Cash 500', 'P2P 495']);
  });

  it('another close percent of Opposite side of transfer changes which side of a row is Sure', () => {
    const setup = rowsSetup();
    const { services, binance, okx, rows, bank, shown, targets } = setup;
    const percent = (value: number) =>
      unwrap(services.rules.update(builtInOf(setup, 'transfer').id, { close_percent: value }));
    rows([
      bank(-1000),
      { note: 'To Binance', amount: 985, account: binance },
      { note: 'To OKX', amount: 940, account: okx },
    ]);
    expect(shown('Bank')).toEqual(['Transfer to Binance Main', 'sure']);

    percent(6);
    expect(shown('Bank')).toEqual(['2 options', 'choice']);
    expect(targets('Bank')).toEqual(['To Binance', 'To OKX']);

    percent(1);
    expect(shown('Bank')).toEqual(['2 options', 'choice']);
    expect(shown('To OKX')).toEqual(['Transfer from Monobank Black', 'suggestion']);
  });

  it('a withdrawal its row gives its cash leaves an equal transfer of the same day to its own other side, also after either rule of transfers is changed', () => {
    const setup = rowsSetup();
    const { services, privat, cash, file, rows, bank, shown, targets } = setup;
    rows([bank(-1000, { note: 'ATM' }), { note: 'Cash', amount: 1000, account: cash }], [bank(-1000)]);
    file(privat, [{ bank_description: 'In', original_amount: 1000, account_number: '11112222' }]);
    const expectPairs = () => {
      expect([targets('ATM'), targets('Bank'), targets('In')]).toEqual([['Cash'], ['In'], ['Bank']]);
      expect(shown('Bank')).toEqual(['Transfer to Privat Card', 'sure']);
    };
    expectPairs();

    const rule = (kind: string, values: Record<string, unknown>) =>
      unwrap(services.rules.update(builtInOf(setup, kind).id, values));
    rule('cash', { enabled: false });
    const withdrawalWithoutItsCashTakesTheFirstPlace = [['In'], []];
    expect([targets('ATM'), targets('Bank')]).toEqual(withdrawalWithoutItsCashTakesTheFirstPlace);

    rule('cash', { enabled: true });
    expectPairs();
    rule('transfer', { close_percent: 5 });
    expectPairs();
  });

  it('a rule of the user that takes the sides of a row offers them in the same order, with the same reason', () => {
    const { services, binance, okx, rows, bank, proposalOf, targets } = rowsSetup();
    unwrap(
      services.rules.create({
        name: 'P2P',
        conditions: [{ field: 'description', operator: 'is', values: ['Bank'] }],
        results: [{ action: 'create', table: 'transfers', transfer_type: 'transfer' }],
      }),
    );
    rows([
      bank(-1000),
      { note: 'To Binance', amount: 990, account: binance },
      { note: 'To OKX', amount: 1000, account: okx },
    ]);
    expect(targets('Bank')).toEqual(['To OKX', 'To Binance']);
    expect(proposalOf('Bank')?.matches.map((match) => match.rules[1].lines[0])).toEqual([
      'Same row of the statement',
      'Same row of the statement, amount differs by 1%',
    ]);
  });

  it('cash moved between two places of cash by two steps from one row of one file is Sure by the row, and another payment of the same amount is no target of it', () => {
    const setup = builtInSetup();
    const { services, mono, file, shown, proposalOf, tx } = setup;
    const { cash } = wallet(setup);
    const safe = addAccount(services, { name: 'Safe' });
    cash(
      [{ bank_description: 'Taken', original_amount: -200, put: 200, put_note: 'Put', put_account: safe.id }],
      [
        { put: '', put_note: '', put_account: '' },
        {
          original_amount: '',
          put: 'original_amount',
          bank_description: '',
          put_note: 'bank_description',
          put_account: 'account_id',
        },
      ],
    );
    file(mono, [{ bank_description: 'Other out', original_amount: -200, account_number: '26205678' }]);

    expect(shown('Taken')).toEqual(['Transfer to Cash Safe', 'sure']);
    expect(shown('Put')).toEqual(['Transfer from Cash Wallet', 'sure']);
    expect(proposalOf('Put')?.matches.map((match) => match.target?.id)).toEqual([tx('Taken')]);
    expect(proposalOf('Taken')?.matches[0].rules[0].lines[0]).toBe('Same row of the statement');
    expect(shown('Other out')).toEqual([null, 'unmatched']);
  });

  it('money moved between two bank accounts by two steps from one row of one file is Sure by the row, whatever its amounts, and another payment of the same amount is no target of it', () => {
    const { mono, privat, file, shown, proposalOf, tx } = builtInSetup();
    file(
      mono,
      [
        {
          bank_description: 'Sold',
          original_amount: -200,
          got: 150,
          got_note: 'Bought',
          got_account: '26205678',
        },
      ],
      [
        { got: '', got_note: '', got_account: '' },
        {
          original_amount: '',
          got: 'original_amount',
          bank_description: '',
          got_note: 'bank_description',
          account_number: '',
          got_account: 'account_number',
        },
      ],
    );
    file(privat, [{ bank_description: 'Other in', original_amount: 200, account_number: '11112222' }]);

    expect(shown('Sold')).toEqual(['Transfer to Monobank Main', 'sure']);
    expect(shown('Bought')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(proposalOf('Sold')?.matches.map((match) => match.target?.id)).toEqual([tx('Bought')]);
    expect(proposalOf('Sold')?.matches[0].rules[0].name).toBe('Built-in: Opposite side of transfer');
    expect(proposalOf('Sold')?.matches[0].rules[0].lines[0]).toBe('Same row of the statement, amount differs by 25%');
    expect(shown('Other in')).toEqual([null, 'unmatched']);
  });

  it('two sides of one row dated 60 days apart stay each the target of the other after a later import next to one of them', () => {
    const { mono, privat, file, shown, proposalOf, tx } = builtInSetup();
    file(
      mono,
      [
        {
          bank_description: 'Sold',
          original_amount: -200,
          got: 150,
          got_note: 'Bought',
          got_date: '2026-01-02',
          got_account: '26205678',
        },
      ],
      [
        { got: '', got_note: '', got_date: '', got_account: '' },
        {
          original_amount: '',
          got: 'original_amount',
          bank_description: '',
          got_note: 'bank_description',
          date: '',
          got_date: 'date',
          account_number: '',
          got_account: 'account_number',
        },
      ],
    );
    expect(shown('Sold')).toEqual(['Transfer to Monobank Main', 'sure']);

    file(privat, [{ bank_description: 'Other in', original_amount: 200, account_number: '11112222' }]);

    expect(shown('Sold')).toEqual(['Transfer to Monobank Main', 'sure']);
    expect(proposalOf('Sold')?.matches.map((match) => match.target?.id)).toEqual([tx('Bought')]);
    expect(shown('Bought')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(shown('Other in')).toEqual([null, 'unmatched']);
  });

  it('a row read by three steps as money out, money in, and a fee keeps the transfer of the two sides Sure, and the fee is no side of it', () => {
    const { mono, file, shown, proposalOf, tx } = builtInSetup();
    file(
      mono,
      [
        {
          bank_description: 'Sold',
          original_amount: -200,
          got: 200,
          got_note: 'Bought',
          got_account: '26205678',
          fee: -3,
          fee_note: 'Fee',
        },
      ],
      [
        { got: '', got_note: '', got_account: '', fee: '', fee_note: '' },
        {
          original_amount: '',
          got: 'original_amount',
          bank_description: '',
          got_note: 'bank_description',
          account_number: '',
          got_account: 'account_number',
          fee: '',
          fee_note: '',
        },
        {
          original_amount: '',
          fee: 'original_amount',
          bank_description: '',
          fee_note: 'bank_description',
          got: '',
          got_note: '',
          got_account: '',
        },
      ],
    );

    expect(shown('Sold')).toEqual(['Transfer to Monobank Main', 'sure']);
    expect(shown('Bought')).toEqual(['Transfer from Monobank Black', 'sure']);
    expect(proposalOf('Bought')?.matches.map((match) => match.target?.id)).toEqual([tx('Sold')]);
    expect(proposalOf('Bought')?.matches[0].rules[0].lines[0]).toBe('Same row of the statement');
    expect(shown('Fee')).toEqual(['Commission of Transfer', 'suggestion']);
  });
});

describe('ProposalService: the commission and the tax of a row', () => {
  it('money out of a row not above the close percent of the operation is a Suggestion of its commission without a condition of the rule, and one above it has no proposal', () => {
    const { black, rows, bank, shown, targets, lines } = rowsSetup();
    rows(
      [bank(-1000, { note: 'Payment' }), { note: 'Fee', amount: -100, account: black }],
      [bank(-2000, { note: 'Other payment' }), { note: 'Not a fee', amount: -200.01, account: black }],
      [
        bank(-900, { note: 'First' }),
        { note: 'Second', amount: -800, account: black },
        { note: 'Fee of either', amount: -9, account: black },
      ],
    );
    expect(shown('Fee')).toEqual(['Commission of operation, 3 Mar', 'suggestion']);
    expect(targets('Fee')).toEqual(['Payment']);
    expect(lines('Fee')).toEqual(['Same row of the statement, not above 10% of the operation']);
    expect(shown('Not a fee')).toEqual([null, 'unmatched']);
    expect(shown('Fee of either')).toEqual(['2 options', 'choice']);
    expect(targets('Fee of either')).toEqual(['First', 'Second']);
  });

  it('one that equals the commission kept on the operation stays Sure and is its only target', () => {
    const { black, rows, bank, shown, targets } = rowsSetup();
    rows([
      bank(-1000, { note: 'First' }),
      { note: 'Second', amount: -800, account: black, bank_commission_amount: 10 },
      { note: 'Fee', amount: -10, account: black },
    ]);
    expect(shown('Fee')).toEqual(['Commission of operation, 3 Mar', 'sure']);
    expect(targets('Fee')).toEqual(['Second']);
  });

  it('a small payment of another row still needs a condition of the rule', () => {
    const setup = rowsSetup();
    const { services, black, rows, bank, shown } = setup;
    rows([bank(-1000)], [{ note: 'Small', amount: -10, account: black }]);
    expect(shown('Small')).toEqual([null, 'unmatched']);

    unwrap(
      services.rules.update(builtInOf(setup, 'commission').id, {
        conditions: [{ field: 'description', operator: 'is', values: ['Small'] }],
      }),
    );
    expect(shown('Small')).toEqual(['Commission of operation, 3 Mar', 'suggestion']);
  });

  it('another close percent of Commission of transaction works out again which transaction of a row is a fee and which is a side of the transfer', () => {
    const setup = rowsSetup();
    const { services, black, binance, rows, bank, shown, targets } = setup;
    rows([bank(-1000), { note: 'Small', amount: -60, account: black }, { note: 'P2P', amount: 900, account: binance }]);
    expect(targets('P2P')).toEqual(['Bank']);
    expect(shown('P2P')).toEqual(['Transfer from Monobank Black', 'suggestion']);
    expect(targets('Small')).toEqual(['Bank']);

    unwrap(services.rules.update(builtInOf(setup, 'commission').id, { close_percent: 5 }));
    expect(shown('P2P')).toEqual(['2 options', 'choice']);
    expect(targets('P2P')).toEqual(['Bank', 'Small']);
    expect(shown('Small')).toEqual(['Transfer to Binance Main', 'suggestion']);
  });

  it('with Commission of transaction disabled its fee has no proposal of the rule and is still no side of the transfer', () => {
    const setup = rowsSetup();
    const { services, black, binance, rows, bank, shown, targets } = setup;
    unwrap(services.rules.update(builtInOf(setup, 'commission').id, { enabled: false }));
    rows([bank(-1000), { note: 'Small', amount: -60, account: black }, { note: 'P2P', amount: 900, account: binance }]);
    expect(shown('Small')).toEqual([null, 'unmatched']);
    expect(targets('P2P')).toEqual(['Bank']);

    unwrap(services.rules.update(builtInOf(setup, 'commission').id, { close_percent: 5 }));
    expect(targets('P2P')).toEqual(['Bank', 'Small']);
  });

  it('the fee of a row has no transfer with an equal payment of another file, whether it equals the commission kept or is within the close percent, and that payment has no proposal from it', () => {
    for (const [kept, level] of [
      [{ bank_commission_amount: 10 }, 'sure'],
      [{}, 'suggestion'],
    ] as const) {
      const { privat, black, binance, file, rows, bank, shown, targets } = rowsSetup();
      rows([
        bank(-1000, kept),
        { note: 'Fee', amount: -10, account: black },
        { note: 'P2P', amount: 1000, account: binance },
      ]);
      file(privat, [{ bank_description: 'In', original_amount: 10, account_number: '11112222' }]);
      expect(shown('Fee')).toEqual(['Commission of Transfer', level]);
      expect(targets('Fee')).toEqual(['Bank']);
      expect(shown('In')).toEqual([null, 'unmatched']);
      expect(shown('Bank')).toEqual(['Transfer to Binance Main', 'sure']);
    }
  });

  it('the tax of a row has no transfer with an equal payment of another file, and that payment has no proposal from it', () => {
    const { services, privat, xtb, trading, file, shown, targets } = rowsSetup();
    const usd = { original_currency: 'USD', bank_asset: 'AAPL', account: trading };
    importRows(services, xtb, [
      [
        { note: 'Dividend', amount: 10, ...usd },
        { note: 'Tax', amount: -1.5, ...usd },
      ],
    ]);
    file(privat, [
      { bank_description: 'In', original_amount: 1.5, original_currency: 'USD', account_number: '11112222' },
    ]);
    expect(shown('Tax')).toEqual(['Tax of income, 3 Mar', 'sure']);
    expect(targets('Tax')).toEqual(['Dividend']);
    expect(shown('In')).toEqual([null, 'unmatched']);
  });

  it('with Commission of transaction disabled its fee has no transfer outside the row either', () => {
    const setup = rowsSetup();
    const { services, privat, black, file, rows, bank, shown } = setup;
    const commission = builtInOf(setup, 'commission').id;
    unwrap(services.rules.update(commission, { enabled: false }));
    rows([bank(-1000), { note: 'Fee', amount: -60, account: black }]);
    file(privat, [{ bank_description: 'In', original_amount: 60, account_number: '11112222' }]);
    expect([shown('Fee'), shown('In')]).toEqual([
      [null, 'unmatched'],
      [null, 'unmatched'],
    ]);

    const limitTheFeeIsAboveSoItMayBeATransferSide = { close_percent: 5 };
    unwrap(services.rules.update(commission, limitTheFeeIsAboveSoItMayBeATransferSide));
    expect(shown('Fee')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(shown('In')).toEqual(['Transfer from Monobank Black', 'sure']);
  });

  it('a payment equal to the fee of a row is paired with its real other side by the time, though the fee is nearer to it', () => {
    const { privat, black, mono, file, rows, bank, shown, targets } = rowsSetup();
    const fee = (note: string, amount: number, values = {}): RowSide => ({ note, amount, account: black, ...values });
    const day = (date: string) => ({ date });
    rows([
      bank(-1000, { note: 'Bank 1', ...day('2026-01-05'), time: '10:00:05' }),
      fee('Fee 1', -10, { ...day('2026-01-05'), time: '10:00:05' }),
    ]);
    file(mono, [
      {
        bank_description: 'Out 1',
        original_amount: -10,
        account_number: '26205678',
        date: '2026-01-05',
        time: '10:01:00',
      },
    ]);
    file(privat, [
      {
        bank_description: 'In 1',
        original_amount: 10,
        account_number: '11112222',
        date: '2026-01-05',
        time: '10:00:10',
      },
    ]);
    expect([targets('In 1'), targets('Out 1')]).toEqual([['Out 1'], ['In 1']]);
    expect(shown('In 1')).toEqual(['Transfer from Monobank Main', 'sure']);
    expect(targets('Fee 1')).toEqual(['Bank 1']);
  });

  it('a payment equal to the fee of a row is paired with its real other side as the only possible pair, the fee aside', () => {
    const { privat, black, main, okx, file, rows, bank, targets } = rowsSetup();
    const fee = (note: string, amount: number, values = {}): RowSide => ({ note, amount, account: black, ...values });
    const day = (date: string) => ({ date });
    rows(
      [bank(-2000, { note: 'Bank 2', ...day('2026-02-10') }), fee('Fee 2', -20, day('2026-02-10'))],
      [{ note: 'Out 2', amount: -20, account: main, ...day('2026-02-10') }],
      [{ note: 'In 2', amount: 20, account: okx, ...day('2026-02-10') }],
      [{ note: 'Out of OKX', amount: -20, account: okx, ...day('2026-02-10') }],
    );
    file(privat, [
      { bank_description: 'From OKX', original_amount: 20, account_number: '11112222', date: '2026-02-10' },
    ]);
    expect([targets('In 2'), targets('Out 2')]).toEqual([['Out 2'], ['In 2']]);
    expect([targets('From OKX'), targets('Out of OKX')]).toEqual([['Out of OKX'], ['From OKX']]);
    expect(targets('Fee 2')).toEqual(['Bank 2']);
  });

  it('a payment equal to the fee of a row is paired with its real other side by the place, the fee stored before it', () => {
    const { privat, black, file, rows, bank, shown, targets } = rowsSetup();
    const fee = (note: string, amount: number, values = {}): RowSide => ({ note, amount, account: black, ...values });
    const day = (date: string) => ({ date });
    rows(
      [bank(-3000, { note: 'Bank 3', ...day('2026-03-05') }), fee('Fee 3', -30, day('2026-03-05'))],
      [{ note: 'Out 3', amount: -30, account: black, ...day('2026-03-05') }],
    );
    file(privat, [{ bank_description: 'In 3', original_amount: 30, account_number: '11112222', date: '2026-03-05' }]);
    expect([targets('In 3'), targets('Out 3')]).toEqual([['Out 3'], ['In 3']]);
    expect(shown('Out 3')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(targets('Fee 3')).toEqual(['Bank 3']);
  });

  it('two payments equal to the fee of a row, stored after it, are paired with their two other sides by the place, as if the fee was not there', () => {
    const { privat, black, file, rows, bank, shown, targets } = rowsSetup();
    const out = (note: string): RowSide => ({ note, amount: -10, account: black });
    rows([bank(-1000), out('Fee')]);
    rows([out('Out 1')], [out('Out 2')]);
    const back = (note: string) => ({ bank_description: note, original_amount: 10, account_number: '11112222' });
    file(privat, [back('In 1'), back('In 2')]);

    expect([targets('Out 1'), targets('Out 2')]).toEqual([['In 1'], ['In 2']]);
    expect([targets('In 1'), targets('In 2')]).toEqual([['Out 1'], ['Out 2']]);
    expect(shown('Out 1')).toEqual(['Transfer to Privat Card', 'sure']);
    expect(targets('Fee')).toEqual(['Bank']);
  });

  it('a fee of another row keeps its Conflict with an equal transfer', () => {
    const { privat, black, file, rows, bank, shown, targets } = rowsSetup();
    rows([bank(-1000, { bank_commission_amount: 10 })], [{ note: 'Fee', amount: -10, account: black }]);
    file(privat, [{ bank_description: 'In', original_amount: 10, account_number: '11112222' }]);
    expect(shown('Fee')).toEqual(['Several matches', 'conflict']);
    expect(targets('Fee').sort()).toEqual(['Bank', 'In']);
    expect(shown('In')).toEqual(['Transfer from Monobank Black', 'sure']);
  });

  it('the delete of the operation of a row gives its fee and an equal payment, close in date too, their transfer', () => {
    const { services, privat, black, file, rows, bank, shown, tx } = rowsSetup();
    rows([bank(-1000, { date: '2026-01-01' }), { note: 'Fee', amount: -10, account: black, date: '2026-01-05' }]);
    file(privat, [{ bank_description: 'In', original_amount: 10, account_number: '11112222', date: '2026-01-14' }]);
    expect(shown('In')).toEqual([null, 'unmatched']);

    unwrap(services.transactions.batchDelete([tx('Bank')]));
    expect(shown('Fee')).toEqual(['Transfer to Privat Card', 'suggestion']);
    expect(shown('In')).toEqual(['Transfer from Monobank Black', 'suggestion']);
  });

  it('with the rules of transfers disabled, an import that moves an operation to another date gives the fee of its row its proposal, also next to another transaction of that date', () => {
    const setup = rowsSetup();
    const { services, black, rows, bank, targets } = setup;
    for (const kind of ['transfer', 'cash'])
      unwrap(services.rules.update(builtInOf(setup, kind).id, { enabled: false }));
    const operation = (values: Record<string, unknown>) =>
      bank(-100, { note: 'Operation', bank_transaction_id: 'T1', ...values });
    rows([operation({}), { note: 'Fee', amount: -20, account: black }]);
    expect(targets('Fee')).toEqual([]);

    const namedCommissionSeventeenDaysFromTheFee = operation({ date: '2026-02-14', bank_commission_amount: 20 });
    rows([bank(-7, { note: 'Other', date: '2026-02-14' })], [namedCommissionSeventeenDaysFromTheFee]);

    expect(targets('Fee')).toEqual(['Operation']);
  });

  it('a fee and its operation made by two steps from one row of one file get the proposal by the row', () => {
    const { xtb, file, shown, proposalOf } = builtInSetup();

    file(
      xtb,
      [
        {
          bank_description: 'Shares',
          original_amount: -1000,
          fee: -2,
          fee_note: 'Fee',
          bank_commission_amount: 2,
          original_currency: 'USD',
          date: '2026-03-07',
          account_number: '33334444',
        },
      ],
      [
        { fee: '', fee_note: '' },
        {
          original_amount: '',
          fee: 'original_amount',
          bank_commission_amount: '',
          bank_description: '',
          fee_note: 'bank_description',
        },
      ],
    );

    const fee = proposalOf('Fee');
    expect(shown('Shares')).toEqual([null, 'unmatched']);
    expect(fee).toMatchObject({ label: 'Commission of operation, 7 Mar', level: 'sure' });
    expect(fee?.matches[0].rules[0].lines[0]).toBe('Same row of the statement');
  });

  it('while a target of the same row counts it is the only target of Commission of transaction', () => {
    const { xtb, file, proposalOf, tx } = builtInSetup();
    file(xtb, [
      {
        bank_description: 'Other trade',
        original_amount: -500,
        bank_commission_amount: 2,
        original_currency: 'USD',
        date: '2026-03-07',
        account_number: '33334444',
      },
    ]);
    file(
      xtb,
      [
        {
          bank_description: 'Shares',
          original_amount: -1000,
          fee: -2,
          fee_note: 'Fee',
          bank_commission_amount: 2,
          original_currency: 'USD',
          date: '2026-03-07',
          account_number: '33334444',
        },
      ],
      [
        { fee: '', fee_note: '' },
        {
          original_amount: '',
          fee: 'original_amount',
          bank_commission_amount: '',
          bank_description: '',
          fee_note: 'bank_description',
        },
      ],
    );

    expect(proposalOf('Fee')?.matches.map((match) => match.target?.id)).toEqual([tx('Shares')]);
  });

  it('a target of the same row of Commission of transaction that is uncertain hides a certain target of the same date', () => {
    const setup = builtInSetup();
    const { xtb, file, proposalOf, tx } = setup;
    file(xtb, [
      {
        bank_description: 'Other trade',
        original_amount: -500,
        bank_commission_amount: 2,
        original_currency: 'USD',
        date: '2026-03-07',
        account_number: '33334444',
      },
    ]);
    sideOf(setup, tx('Other trade'));
    file(
      xtb,
      [
        {
          bank_description: 'Shares',
          original_amount: -1000,
          fee: -2,
          fee_note: 'Fee',
          bank_commission_amount: 2,
          original_currency: 'USD',
          date: '2026-03-07',
          account_number: '33334444',
        },
      ],
      [
        { fee: '', fee_note: '' },
        {
          original_amount: '',
          fee: 'original_amount',
          bank_commission_amount: '',
          bank_description: '',
          fee_note: 'bank_description',
        },
      ],
    );

    const fee = proposalOf('Fee');
    expect(fee?.matches.map((match) => match.target?.id)).toEqual([tx('Shares')]);
    expect(fee).toMatchObject({ label: 'Commission of operation, 7 Mar', level: 'sure' });
  });

  it('while a target of the same row counts it is the only target of Tax withheld of income', () => {
    const { xtb, file, proposalOf, tx } = builtInSetup();
    file(xtb, [
      {
        bank_description: 'Other dividend',
        original_amount: 10,
        original_currency: 'USD',
        date: '2026-03-08',
        bank_asset: 'AAPL',
        account_number: '33334444',
      },
    ]);
    file(
      xtb,
      [
        {
          bank_description: 'Dividend',
          original_amount: 10,
          tax: -1.5,
          tax_note: 'Tax',
          original_currency: 'USD',
          date: '2026-03-08',
          bank_asset: 'AAPL',
          account_number: '33334444',
        },
      ],
      [
        { tax: '', tax_note: '' },
        { original_amount: '', tax: 'original_amount', bank_description: '', tax_note: 'bank_description' },
      ],
    );

    const tax = proposalOf('Tax');
    expect(tax?.matches.map((match) => match.target?.id)).toEqual([tx('Dividend')]);
    expect(tax?.matches[0].rules[0].lines[0]).toBe('Same row of the statement');
    expect(tax?.level).toBe('sure');
  });

  it('a tax and its income of one row of one statement dated 10 days apart are matched by the row', () => {
    const { xtb, file, proposalOf, tx } = builtInSetup();
    file(
      xtb,
      [
        {
          bank_description: 'Dividend',
          original_amount: 10,
          tax: -1.5,
          tax_note: 'Tax',
          tax_date: '2026-02-26',
          original_currency: 'USD',
          date: '2026-03-08',
          bank_asset: 'AAPL',
          account_number: '33334444',
        },
      ],
      [
        { tax: '', tax_note: '', tax_date: '' },
        {
          original_amount: '',
          tax: 'original_amount',
          bank_description: '',
          tax_note: 'bank_description',
          date: '',
          tax_date: 'date',
        },
      ],
    );

    const tax = proposalOf('Tax');
    expect(tax?.matches.map((match) => match.target?.id)).toEqual([tx('Dividend')]);
    expect(tax?.matches[0].rules[0].lines[0]).toBe('Same row of the statement');
    expect(tax?.level).toBe('sure');
  });
});
