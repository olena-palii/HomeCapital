import { unwrap } from '../helpers';
import { addAccount, addBank, addRate, newBalanceServices } from '../balances/helpers';
import type { TransferExportColumn } from '@services';
import type { BalanceServices } from '../balances/helpers';

export { addAccount, addBank, addRate, newBalanceServices as newServices };
export type Services = BalanceServices;

export function setup() {
  const services = newBalanceServices();
  const mono = addBank(services, 'Monobank');
  const black = addAccount(services, { institution_id: mono.id, name: 'Black' });
  const white = addAccount(services, { institution_id: mono.id, name: 'White' });
  const wallet = addAccount(services);
  const safe = addAccount(services, { name: 'Safe' });
  return { services, mono, black, white, wallet, safe };
}

export function sent(accountId: number, values: Record<string, unknown> = {}) {
  return { from_account_id: accountId, sent_date: '2026-03-10', sent_amount: 100, sent_currency: 'EUR', ...values };
}

export function received(accountId: number, values: Record<string, unknown> = {}) {
  return {
    to_account_id: accountId,
    received_date: '2026-03-10',
    received_amount: 100,
    received_currency: 'EUR',
    ...values,
  };
}

export function addTransfer(services: Services, input: Record<string, unknown>) {
  return unwrap(services.transfers.create(input));
}

export function issuesOf(result: { ok: boolean; issues?: { field?: string; message: string }[] }) {
  return result.ok ? 'ok' : (result.issues ?? []).map((issue) => [issue.field, issue.message]);
}

export function sidesOf(row: object | null) {
  const { type, from_account_id, sent_date, sent_amount, sent_currency, sent_description, ...rest } = row as Record<
    string,
    unknown
  >;
  const { to_account_id, received_date, received_amount, received_currency, received_description } = rest;
  return {
    type,
    ...{ from_account_id, sent_date, sent_amount, sent_currency, sent_description },
    ...{ to_account_id, received_date, received_amount, received_currency, received_description },
  };
}

export const NEUTRAL_COLUMNS = [
  'direction',
  'date',
  'amount',
  'amount_currency',
  'description',
  'institution',
  'account',
  'account_number',
];

export const SIDE_COLUMNS = [
  'type',
  'from_institution',
  'from_account',
  'from_account_number',
  'sent_date',
  'sent_amount',
  'sent_currency',
  'sent_description',
  'to_institution',
  'to_account',
  'to_account_number',
  'received_date',
  'received_amount',
  'received_currency',
  'received_description',
];

export const IMPORT_COLUMNS = ['type', ...NEUTRAL_COLUMNS, ...SIDE_COLUMNS.slice(1)];

export const COLUMNS = [...SIDE_COLUMNS, 'sent_converted', 'received_converted', 'currency'] as TransferExportColumn[];
