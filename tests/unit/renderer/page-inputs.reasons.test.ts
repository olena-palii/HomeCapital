import { describe, expect, it } from 'vitest';
import { startBalancesOf } from '../../../src/pages/accounts/start-balances';
import { transferInput } from '../../../src/pages/transfers/transfers';
import { priorityOf, resultOf } from '../../../src/pages/rules/rule-form';

describe('input that is not a number is sent as typed, so the backend names the field and never sees NaN', () => {
  it('a start balance amount that is not a number goes as typed', () => {
    expect(startBalancesOf([{ key: 0, date: '2025-01-01', amount: '.', currency: 'EUR' }], null)).toEqual([
      { date: '2025-01-01', amount: '.', currency: 'EUR' },
    ]);
    expect(startBalancesOf([{ key: 0, date: '2025-01-01', amount: '12.5', currency: '' }], 'CZK')).toEqual([
      { date: '2025-01-01', amount: 12.5, currency: 'CZK' },
    ]);
  });

  it('a transfer amount or account that is not a number goes as typed; an empty value is none', () => {
    expect(transferInput({ sent_amount: '-', from_account_id: '3', received_amount: '' })).toEqual({
      sent_amount: '-',
      from_account_id: 3,
      received_amount: null,
    });
  });

  it('a rule priority that is not a number, such as a lone minus, goes as typed; an empty box is the default 0', () => {
    expect(priorityOf('-')).toBe('-');
    expect(priorityOf(' ')).toBe(0);
    expect(priorityOf(' 7 ')).toBe(7);
  });

  it('a debt deadline that is not a number goes as typed; an empty box is none', () => {
    const debt = { kind: 'debts' as const, debtDirection: 'lent', taxType: '', taxBase: '', commissionType: '' };
    expect(resultOf({ ...debt, debtDeadlineDays: 'abc' }).debt_deadline_days).toBe('abc');
    expect(resultOf({ ...debt, debtDeadlineDays: '' }).debt_deadline_days).toBeNull();
    expect(resultOf({ ...debt, debtDeadlineDays: '30' }).debt_deadline_days).toBe(30);
  });
});
