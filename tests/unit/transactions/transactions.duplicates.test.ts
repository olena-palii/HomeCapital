import { describe, it, expect } from 'vitest';
import { HEADER, importInto, picked, row, setup } from './helpers';

const FULL = [...HEADER, 'bank_status', 'bank_reference', 'bank_direction', 'time'];
const full = (values: Partial<Record<string, string>> = {}) => [
  ...row(values),
  values.bank_status ?? 'Done',
  values.bank_reference ?? 'R1',
  values.bank_direction ?? 'Debit',
  values.time ?? '',
];

describe('TransactionService.importStatement: duplicates and changed operations', () => {
  it('a row with an id equal in every value to the stored transaction is a duplicate', () => {
    const { services, mono, main } = setup();
    importInto(services, mono.id, main.id, [FULL, full({ bank_transaction_id: 'T1' })]);
    const again = importInto(services, mono.id, main.id, [FULL, full({ bank_transaction_id: 'T1' })]);
    expect([again.imported, again.duplicates, again.updated, again.changed]).toEqual([0, 1, 0, 0]);
    expect(again.duplicateRows).toEqual([FULL, full({ bank_transaction_id: 'T1' })]);
  });

  it('two rows with one id in two currencies are two transactions', () => {
    const { services, mono, main } = setup();
    importInto(services, mono.id, main.id, [FULL, full({ bank_transaction_id: 'T1' })]);
    const other = importInto(services, mono.id, main.id, [
      FULL,
      full({ bank_transaction_id: 'T1', original_currency: 'USD' }),
    ]);
    expect([other.imported, other.duplicates]).toEqual([1, 0]);
    expect(picked(services, ['original_currency'])).toEqual([
      { original_currency: 'EUR' },
      { original_currency: 'USD' },
    ]);
  });

  it('the same id with another status only writes the status and counts it as updated', () => {
    const { services, mono, main } = setup();
    importInto(services, mono.id, main.id, [FULL, full({ bank_transaction_id: 'T1', bank_status: 'Pending' })]);
    const again = importInto(services, mono.id, main.id, [FULL, full({ bank_transaction_id: 'T1' })]);
    expect([again.imported, again.duplicates, again.updated, again.changed]).toEqual([0, 0, 1, 0]);
    expect(picked(services, ['bank_status'])).toEqual([{ bank_status: 'Done' }]);
  });

  it('the same file again with one more column fills the values of the rows with an id and counts them as updated', () => {
    const { services, mono, main } = setup();
    const rows = (extra: string[]) => [
      [...full({ bank_transaction_id: 'T1' }), ...extra],
      [...full({ bank_transaction_id: 'T2', bank_description: 'Tea' }), ...extra],
    ];
    importInto(services, mono.id, main.id, [FULL, ...rows([]).map((cells) => cells.slice(0, FULL.length))]);
    const again = importInto(services, mono.id, main.id, [[...FULL, 'bank_category'], ...rows(['Food'])]);
    expect([again.imported, again.duplicates, again.updated, again.changed]).toEqual([0, 0, 2, 0]);
    expect(again.changedRows).toEqual([]);
    expect(picked(services, ['bank_transaction_id', 'bank_category'])).toEqual([
      { bank_transaction_id: 'T1', bank_category: 'Food' },
      { bank_transaction_id: 'T2', bank_category: 'Food' },
    ]);
  });

  it('a row with an id that fills a value and has another amount is changed; one that also has another status is updated', () => {
    const { services, mono, main } = setup();
    importInto(services, mono.id, main.id, [
      FULL,
      full({ bank_transaction_id: 'T1' }),
      full({ bank_transaction_id: 'T2', bank_status: 'Pending' }),
    ]);
    const header = [...FULL, 'bank_category'];
    const changedRow = [...full({ bank_transaction_id: 'T1', original_amount: '11' }), 'Food'];
    const again = importInto(services, mono.id, main.id, [
      header,
      changedRow,
      [...full({ bank_transaction_id: 'T2' }), 'Food'],
    ]);
    expect([again.imported, again.duplicates, again.updated, again.changed]).toEqual([0, 0, 1, 1]);
    expect(again.changedRows).toEqual([header, changedRow]);
    expect(picked(services, ['bank_transaction_id', 'original_amount', 'bank_status', 'bank_category'])).toEqual([
      { bank_transaction_id: 'T1', original_amount: 11, bank_status: 'Done', bank_category: 'Food' },
      { bank_transaction_id: 'T2', original_amount: 10, bank_status: 'Done', bank_category: 'Food' },
    ]);
  });

  it('the same id with another amount, date, or description takes the new values and counts as changed', () => {
    const { services, mono, main } = setup();
    importInto(services, mono.id, main.id, [
      FULL,
      full({ bank_transaction_id: 'T1' }),
      full({ bank_transaction_id: 'T2' }),
      full({ bank_transaction_id: 'T3' }),
    ]);
    const changedRows = [
      full({ bank_transaction_id: 'T1', original_amount: '11' }),
      full({ bank_transaction_id: 'T2', date: '2026-03-09' }),
      full({ bank_transaction_id: 'T3', bank_description: 'Tea' }),
    ];
    const again = importInto(services, mono.id, main.id, [FULL, ...changedRows]);
    expect([again.imported, again.duplicates, again.updated, again.changed]).toEqual([0, 0, 0, 3]);
    expect(again.changedRows).toEqual([FULL, ...changedRows]);
    expect(picked(services, ['bank_transaction_id', 'date', 'original_amount', 'bank_description'])).toEqual([
      { bank_transaction_id: 'T1', date: '2026-03-10', original_amount: 11, bank_description: 'Coffee' },
      { bank_transaction_id: 'T2', date: '2026-03-09', original_amount: 10, bank_description: 'Coffee' },
      { bank_transaction_id: 'T3', date: '2026-03-10', original_amount: 10, bank_description: 'Tea' },
    ]);
  });

  it('rows without an id are counted: two stored and three in the file add one', () => {
    const { services, mono, black, main } = setup();
    importInto(services, mono.id, main.id, [HEADER, row(), row()]);
    const again = importInto(services, mono.id, main.id, [HEADER, row(), row(), row()]);
    expect([again.imported, again.duplicates]).toEqual([1, 2]);
    const others = importInto(services, mono.id, main.id, [
      HEADER,
      row({ date: '2026-03-09' }),
      row({ original_amount: '11' }),
      row({ original_currency: 'USD' }),
      row({ bank_description: 'Tea' }),
    ]);
    expect([others.imported, others.duplicates]).toEqual([4, 0]);
    const onCard = importInto(services, mono.id, black.id, [HEADER, row()]);
    expect([onCard.imported, onCard.duplicates]).toEqual([1, 0]);
  });

  it('two rows of one file with the same id are counted as rows without one', () => {
    const { services, mono, main } = setup();
    const result = importInto(services, mono.id, main.id, [
      HEADER,
      row({ bank_transaction_id: 'T1' }),
      row({ bank_transaction_id: 'T1', original_amount: '12' }),
    ]);
    expect([result.imported, result.changed]).toEqual([2, 0]);
    const again = importInto(services, mono.id, main.id, [
      HEADER,
      row({ bank_transaction_id: 'T1' }),
      row({ bank_transaction_id: 'T1', original_amount: '13' }),
    ]);
    expect([again.imported, again.duplicates, again.updated, again.changed]).toEqual([1, 1, 0, 0]);
  });

  it('compares the time only when both have one', () => {
    const { services, mono, main } = setup();
    importInto(services, mono.id, main.id, [FULL, full()]);
    const withTime = importInto(services, mono.id, main.id, [FULL, full({ time: '10:00' })]);
    expect([withTime.imported, withTime.duplicates, withTime.updated]).toEqual([0, 0, 1]);
    importInto(services, mono.id, main.id, [FULL, full({ bank_description: 'Tea', time: '10:00' })]);
    const otherTime = importInto(services, mono.id, main.id, [FULL, full({ bank_description: 'Tea', time: '11:00' })]);
    expect([otherTime.imported, otherTime.duplicates]).toEqual([1, 0]);
  });

  it('a row without an id that differs only in its reference, status, or direction is a duplicate', () => {
    const { services, mono, main } = setup();
    importInto(services, mono.id, main.id, [FULL, full()]);
    for (const values of [{ bank_reference: 'R2' }, { bank_status: 'Pending' }, { bank_direction: 'Credit' }]) {
      const again = importInto(services, mono.id, main.id, [FULL, full(values)]);
      expect([again.imported, again.duplicates]).toEqual([0, 1]);
    }
  });

  it('a row without an id that only adds values its stored transaction lacks fills them and counts it as updated', () => {
    const { services, mono, main } = setup();
    importInto(services, mono.id, main.id, [HEADER, row()]);
    const header = [...HEADER, 'bank_status', 'bank_variable_symbol'];
    const again = importInto(services, mono.id, main.id, [header, [...row(), 'Done', '2026001']]);
    expect([again.imported, again.duplicates, again.updated]).toEqual([0, 0, 1]);
    expect(picked(services, ['bank_description', 'bank_status', 'bank_variable_symbol'])).toEqual([
      { bank_description: 'Coffee', bank_status: 'Done', bank_variable_symbol: '2026001' },
    ]);
  });

  it('a row without an id with a value other than a stored one fills nothing and is a duplicate', () => {
    const { services, mono, main } = setup();
    importInto(services, mono.id, main.id, [FULL, full()]);
    const header = [...FULL, 'bank_category'];
    const again = importInto(services, mono.id, main.id, [header, [...full({ bank_status: 'Pending' }), 'Food']]);
    expect([again.imported, again.duplicates, again.updated]).toEqual([0, 1, 0]);
    expect(picked(services, ['bank_status', 'bank_category'])).toEqual([{ bank_status: 'Done', bank_category: null }]);
  });

  it('compares and writes only the values a row gives: a file with fewer columns erases nothing', () => {
    const { services, mono, main } = setup();
    importInto(services, mono.id, main.id, [
      [...FULL, 'bank_counterparty'],
      [...full({ bank_transaction_id: 'T1' }), 'Cafe'],
      [...full({ bank_transaction_id: 'T2' }), 'Shop'],
    ]);
    const fewer = importInto(services, mono.id, main.id, [
      HEADER,
      row({ bank_transaction_id: 'T1' }),
      row({ bank_transaction_id: 'T2', original_amount: '11' }),
    ]);
    expect([fewer.imported, fewer.duplicates, fewer.updated, fewer.changed]).toEqual([0, 1, 0, 1]);
    expect(picked(services, ['original_amount', 'bank_status', 'bank_reference', 'bank_counterparty'])).toEqual([
      { original_amount: 10, bank_status: 'Done', bank_reference: 'R1', bank_counterparty: 'Cafe' },
      { original_amount: 11, bank_status: 'Done', bank_reference: 'R1', bank_counterparty: 'Shop' },
    ]);
  });

  it('a row whose id two stored transactions share is counted as a row without an id', () => {
    const { services, mono, main } = setup();
    importInto(services, mono.id, main.id, [
      HEADER,
      row({ bank_transaction_id: 'T1' }),
      row({ bank_transaction_id: 'T1', original_amount: '12' }),
    ]);
    const again = importInto(services, mono.id, main.id, [
      HEADER,
      row({ bank_transaction_id: 'T1', original_amount: '13' }),
    ]);
    expect([again.imported, again.duplicates, again.updated, again.changed]).toEqual([1, 0, 0, 0]);
    expect(picked(services, ['original_amount'])).toEqual([
      { original_amount: 10 },
      { original_amount: 12 },
      { original_amount: 13 },
    ]);
  });

  it('the same file imported again with another zone finds its rows as duplicates', () => {
    const { services, mono, main } = setup();
    const file = [
      FULL,
      full({ date: '2026-01-01', time: '00:30' }),
      full({ date: '2026-01-02', bank_description: 'Tea' }),
    ];
    importInto(services, mono.id, main.id, file, { time_zone: 'Europe/Kyiv' });
    const again = importInto(services, mono.id, main.id, file, { time_zone: 'Europe/Prague' });
    expect([again.imported, again.duplicates, again.updated, again.changed]).toEqual([0, 2, 0, 0]);
    expect(picked(services, ['date', 'time', 'utc_datetime'])).toEqual([
      { date: '2026-01-01', time: '00:30:00', utc_datetime: '2025-12-31T22:30:00Z' },
      { date: '2026-01-02', time: null, utc_datetime: null },
    ]);
  });

  it('two rows of one account, date of the file, and amount with different times of the file are two transactions', () => {
    const { services, mono, main } = setup();
    importInto(services, mono.id, main.id, [FULL, full({ date: '2026-01-10', time: '00:30' })]);
    const sameRowWithAnotherTime = importInto(
      services,
      mono.id,
      main.id,
      [FULL, full({ date: '2026-01-10', time: '01:30' })],
      {
        time_zone: 'Europe/Prague',
      },
    );
    expect([sameRowWithAnotherTime.imported, sameRowWithAnotherTime.duplicates]).toEqual([1, 0]);
    expect(picked(services, ['time'])).toEqual([{ time: '00:30:00' }, { time: '01:30:00' }]);
  });

  describe('a time a second apart', () => {
    const stored = (services: ReturnType<typeof setup>['services']) => picked(services, ['time', 'bank_category']);

    it('a row with an id whose time is 1 second from the stored one and gives nothing new is a duplicate and keeps the time', () => {
      const { services, mono, main } = setup();
      importInto(services, mono.id, main.id, [FULL, full({ bank_transaction_id: 'T1', time: '10:00:00' })]);
      const again = importInto(services, mono.id, main.id, [
        FULL,
        full({ bank_transaction_id: 'T1', time: '10:00:01' }),
      ]);
      expect([again.imported, again.duplicates, again.updated, again.changed]).toEqual([0, 1, 0, 0]);
      expect(stored(services)).toEqual([{ time: '10:00:00', bank_category: null }]);
    });

    it('such a row that fills a value the stored one lacks is updated, not changed, and the time stays', () => {
      const { services, mono, main } = setup();
      importInto(services, mono.id, main.id, [FULL, full({ bank_transaction_id: 'T1', time: '10:00:00' })]);
      const again = importInto(services, mono.id, main.id, [
        [...FULL, 'bank_category'],
        [...full({ bank_transaction_id: 'T1', time: '09:59:59' }), 'Food'],
      ]);
      expect([again.imported, again.duplicates, again.updated, again.changed]).toEqual([0, 0, 1, 0]);
      expect(stored(services)).toEqual([{ time: '10:00:00', bank_category: 'Food' }]);
    });

    it('a row whose time is 2 seconds from the stored one is changed and its time is written', () => {
      const { services, mono, main } = setup();
      importInto(services, mono.id, main.id, [FULL, full({ bank_transaction_id: 'T1', time: '10:00:00' })]);
      const again = importInto(services, mono.id, main.id, [
        FULL,
        full({ bank_transaction_id: 'T1', time: '10:00:02' }),
      ]);
      expect([again.imported, again.duplicates, again.updated, again.changed]).toEqual([0, 0, 0, 1]);
      expect(stored(services)).toEqual([{ time: '10:00:02', bank_category: null }]);
    });
  });

  describe('a sync over a file and a file over a sync', () => {
    const WIDE = [...HEADER, 'bank_status', 'bank_category', 'bank_exchange_rate'];
    const wide = (values: Partial<Record<string, string>> = {}) => [
      ...row({ original_currency: 'USD', bank_description: 'To CZK', ...values }),
      values.bank_status ?? 'COMPLETED',
      values.bank_category ?? '',
      values.bank_exchange_rate ?? '',
    ];
    const kept = (services: ReturnType<typeof setup>['services']) =>
      picked(services, ['bank_description', 'original_amount', 'bank_status', 'bank_category']);

    it('a row of a sync over a stored transaction a file wrote keeps the values of the file and is a duplicate', () => {
      const { services, mono, main } = setup();
      importInto(services, mono.id, main.id, [
        WIDE,
        wide({ bank_transaction_id: 'T1', original_amount: '-668.05', bank_category: 'Exchange' }),
      ]);
      const sync = importInto(
        services,
        mono.id,
        main.id,
        [WIDE, wide({ bank_transaction_id: 'T1', original_amount: '-670.26', bank_description: 'Other' })],
        { fetched: true },
      );
      expect([sync.imported, sync.duplicates, sync.updated, sync.changed]).toEqual([0, 1, 0, 0]);
      expect(kept(services)).toEqual([
        { bank_description: 'To CZK', original_amount: -668.05, bank_status: 'COMPLETED', bank_category: 'Exchange' },
      ]);
    });

    it('such a row with another status writes the status only and is updated', () => {
      const { services, mono, main } = setup();
      importInto(services, mono.id, main.id, [
        WIDE,
        wide({ bank_transaction_id: 'T1', original_amount: '-668.05', bank_status: 'PENDING' }),
      ]);
      const sync = importInto(
        services,
        mono.id,
        main.id,
        [WIDE, wide({ bank_transaction_id: 'T1', original_amount: '-670.26' })],
        { fetched: true },
      );
      expect([sync.imported, sync.duplicates, sync.updated, sync.changed]).toEqual([0, 0, 1, 0]);
      expect(kept(services)).toEqual([
        { bank_description: 'To CZK', original_amount: -668.05, bank_status: 'COMPLETED', bank_category: null },
      ]);
    });

    it('a row of a sync over a transaction only a sync wrote is updated and changed as before', () => {
      const { services, mono, main } = setup();
      importInto(services, mono.id, main.id, [WIDE, wide({ bank_transaction_id: 'T1', original_amount: '-670.26' })], {
        fetched: true,
      });
      const again = importInto(
        services,
        mono.id,
        main.id,
        [WIDE, wide({ bank_transaction_id: 'T1', original_amount: '-668.05' })],
        { fetched: true },
      );
      expect([again.imported, again.duplicates, again.updated, again.changed]).toEqual([0, 0, 0, 1]);
      expect(kept(services)).toEqual([
        { bank_description: 'To CZK', original_amount: -668.05, bank_status: 'COMPLETED', bank_category: null },
      ]);
    });

    const syncedConversion = () => {
      const context = setup();
      const { services, mono, main } = context;
      importInto(services, mono.id, main.id, [WIDE, wide({ bank_transaction_id: 'T1', original_amount: '-670.26' })], {
        fetched: true,
      });
      return { context, services, mono, main };
    };
    const fileOfConversion = [
      WIDE,
      wide({
        bank_transaction_id: 'T1',
        original_amount: '-668.05',
        bank_category: 'Exchange',
        bank_exchange_rate: '21.7',
      }),
      wide({ original_amount: '-2.21', bank_description: 'Fee' }),
    ];

    it('a file over a sync changes the amount, adds the row of the fee, fills the category and the rate, and stores nothing twice', () => {
      const { services, mono, main } = syncedConversion();
      const file = importInto(services, mono.id, main.id, fileOfConversion);
      expect([file.imported, file.duplicates, file.updated, file.changed]).toEqual([1, 0, 0, 1]);
      expect(picked(services, ['bank_description', 'original_amount', 'bank_category', 'bank_exchange_rate'])).toEqual([
        { bank_description: 'To CZK', original_amount: -668.05, bank_category: 'Exchange', bank_exchange_rate: 21.7 },
        { bank_description: 'Fee', original_amount: -2.21, bank_category: null, bank_exchange_rate: null },
      ]);
    });

    it('a sync over those rows of the file leaves the amount of the file and its fee, so the sum of the account stays', () => {
      const { services, mono, main } = syncedConversion();
      importInto(services, mono.id, main.id, fileOfConversion);
      const sync = importInto(
        services,
        mono.id,
        main.id,
        [WIDE, wide({ bank_transaction_id: 'T1', original_amount: '-670.26' })],
        { fetched: true },
      );
      expect([sync.imported, sync.duplicates, sync.updated, sync.changed]).toEqual([0, 1, 0, 0]);
      const amounts = picked(services, ['original_amount']).map((each) => each.original_amount as number);
      expect(amounts).toEqual([-668.05, -2.21]);
      expect(Math.round(amounts.reduce((a, b) => a + b, 0) * 100) / 100).toBe(-670.26);
    });
  });
});
