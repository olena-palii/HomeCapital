import { describe, it, expect } from 'vitest';
import { statementStepOf } from '@services/bank-sync';
import type { FetchedBankOperation } from '@services/clients/banks/client';

const operation = (over: Partial<FetchedBankOperation> = {}): FetchedBankOperation => ({
  id: 'op-1',
  time: Date.parse('2026-12-31T22:30:05Z') / 1000,
  amount: -1234.5,
  currency: null,
  description: 'Silpo',
  pending: false,
  status: null,
  direction: null,
  type: null,
  comment: 'For dinner',
  mcc: 5411,
  purchase: { amount: -30, currency: 'USD' },
  commission: 1.5,
  balance_after: 5000,
  counterparty: 'Ivan',
  counterparty_account: 'UA213223130000026007233566001',
  ...over,
});

const ACCOUNT = { id: 7, currency: 'UAH' };
const MONOBANK = { title: 'Monobank', timeZone: 'Europe/Kyiv' };

const rowOf = (step: ReturnType<typeof statementStepOf>, row = 1) =>
  Object.fromEntries(step.rows[0].map((header, i) => [step.columns[header], step.rows[row][i]]));

describe('statementStepOf', () => {
  it('statementStepOf writes an operation as a row with the date and time of Kyiv, the account, and every value', () => {
    const step = statementStepOf([operation()], ACCOUNT, MONOBANK);
    expect(step.name).toBe('Monobank');
    expect(step.rows[0]).toEqual([
      'account',
      'date',
      'time',
      'amount',
      'currency',
      'description',
      'id',
      'status',
      'comment',
      'mcc',
      'purchase_amount',
      'purchase_currency',
      'commission',
      'balance',
      'counterparty',
      'counterparty_account',
      'direction',
      'type',
    ]);
    expect(rowOf(step)).toEqual({
      account_id: '7',
      date: '2027-01-01',
      time: '00:30:05',
      original_amount: '-1234.5',
      original_currency: 'UAH',
      bank_description: 'Silpo',
      bank_transaction_id: 'op-1',
      bank_status: 'booked',
      bank_reference: 'For dinner',
      bank_category: '5411',
      bank_original_amount: '-30',
      bank_original_currency: 'USD',
      bank_commission_amount: '1.5',
      bank_balance_after: '5000',
      bank_counterparty: 'Ivan',
      bank_counterparty_account: 'UA213223130000026007233566001',
      bank_direction: '',
      bank_transaction_type: '',
    });
  });

  it('statementStepOf writes an empty value as an empty cell, and a pending operation with the status pending', () => {
    const empty = {
      comment: null,
      mcc: null,
      purchase: null,
      commission: null,
      balance_after: null,
      counterparty: null,
      counterparty_account: null,
    };
    const step = statementStepOf([operation({ ...empty, pending: true })], ACCOUNT, MONOBANK);
    expect(rowOf(step)).toMatchObject({
      bank_status: 'pending',
      bank_reference: '',
      bank_category: '',
      bank_original_amount: '',
      bank_original_currency: '',
      bank_commission_amount: '',
      bank_balance_after: '',
      bank_counterparty: '',
      bank_counterparty_account: '',
    });
  });

  it('statementStepOf writes the currency of the operation when it has one, and the currency of the account when it has none', () => {
    const own = statementStepOf([operation({ currency: 'USD' })], ACCOUNT, MONOBANK);
    expect(rowOf(own).original_currency).toBe('USD');
    const none = statementStepOf([operation({ currency: null })], ACCOUNT, MONOBANK);
    expect(rowOf(none).original_currency).toBe('UAH');
  });

  it('statementStepOf writes the status, the direction, and the type of an operation, and pending or booked when the status is none', () => {
    const given = statementStepOf(
      [operation({ status: 'COMPLETED', direction: 'OUT', type: 'CARD_PAYMENT', pending: true })],
      ACCOUNT,
      MONOBANK,
    );
    expect(rowOf(given)).toMatchObject({
      bank_status: 'COMPLETED',
      bank_direction: 'OUT',
      bank_transaction_type: 'CARD_PAYMENT',
    });
    const none = statementStepOf([operation({ pending: true })], ACCOUNT, MONOBANK);
    expect(rowOf(none)).toMatchObject({ bank_status: 'pending', bank_direction: '', bank_transaction_type: '' });
    expect(rowOf(statementStepOf([operation()], ACCOUNT, MONOBANK)).bank_status).toBe('booked');
  });
});
