import { describe, it, expect } from 'vitest';
import { setup, stepOf } from './helpers';

describe('TransactionService.statementAmounts', () => {
  const COLUMNS = { Date: 'date', Amount: 'original_amount', Commission: 'bank_commission_amount' };
  const HEAD = ['Date', 'Amount', 'Commission'];

  it('gives the amount of each row with the commission taken out, in the number format of the file', () => {
    const { services } = setup();
    const step = {
      ...stepOf(
        [
          HEAD,
          ['2026-03-10', '-1 010,00', '10,00'],
          ['2026-03-11', '-3 000,25', '-0,25 UAH'],
          ['2026-03-12', '990,00', '10'],
          ['2026-03-13', '-1,10', '0,20'],
          ['2026-03-14', '-25,00', ''],
        ],
        'Card',
        COLUMNS,
      ),
      amount_includes_commission: true,
    };
    expect(services.transactions.statementAmounts(step)).toEqual([-1000, -3000, 1000, -0.9, -25]);
  });

  it('gives the amount without the commission the other side paid, and null where that commission is larger', () => {
    const { services } = setup();
    const day = '2026-03-10';
    const step = {
      ...stepOf(
        [HEAD, [day, '2010', '10'], [day, '-990', '-10'], [day, '5', '10'], [day, '10', '10']],
        'Cash',
        COLUMNS,
      ),
      amount_includes_commission: true,
      commission_paid_by: 'other-side' as const,
    };
    expect(services.transactions.statementAmounts(step)).toEqual([2000, -1000, null, 0]);
  });

  it('gives null for a row whose amount or commission does not read', () => {
    const { services } = setup();
    const step = {
      ...stepOf(
        [HEAD, ['2026-03-10', 'n/a', '10'], ['2026-03-11', '-20', 'n/a'], ['2026-03-12', '', '']],
        'Card',
        COLUMNS,
      ),
      amount_includes_commission: true,
    };
    expect(services.transactions.statementAmounts(step)).toEqual([null, null, null]);
  });

  it('gives the amount as read for a step without the flag, and writes nothing', () => {
    const { services } = setup();
    const step = stepOf([HEAD, ['2026-03-10', '-1010', '10']], 'Card', COLUMNS);
    expect(services.transactions.statementAmounts(step)).toEqual([-1010]);
    expect(services.transactions.list().total).toBe(0);
  });
});
