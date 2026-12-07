import { describe, it, expect } from 'vitest';
import { HEADER, importInto, picked, row, setup } from './helpers';

/** Header with a status, a reference, a direction, and a time. */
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
    expect(picked(services, ['date', 'time', 'bank_date'])).toEqual([
      { date: '2025-12-31', time: '22:30:00', bank_date: '2026-01-01' },
      { date: '2026-01-02', time: null, bank_date: '2026-01-02' },
    ]);
  });

  it('two rows of one account, date of the file, and amount with different times of the file are two transactions', () => {
    const { services, mono, main } = setup();
    importInto(services, mono.id, main.id, [FULL, full({ date: '2026-01-10', time: '00:30' })]);
    // 01:30 in Prague is 00:30 UTC, the time of the stored row, but the file wrote another time.
    const other = importInto(services, mono.id, main.id, [FULL, full({ date: '2026-01-10', time: '01:30' })], {
      time_zone: 'Europe/Prague',
    });
    expect([other.imported, other.duplicates]).toEqual([1, 0]);
    expect(picked(services, ['time', 'bank_time'])).toEqual([
      { time: '00:30:00', bank_time: '00:30:00' },
      { time: '00:30:00', bank_time: '01:30:00' },
    ]);
  });
});
