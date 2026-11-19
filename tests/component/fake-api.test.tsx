import { describe, expect, it } from 'vitest';
import { installFakeApi } from './fake-api';

describe('fake window.api', () => {
  it('a stubbed method returns its stubbed result', async () => {
    installFakeApi({ expenseReports: { history: () => Promise.resolve({ ok: true, data: [] }) } });

    expect(await window.api.expenseReports.history({ from: 2025, to: 2026, currency: 'EUR' })).toEqual({
      ok: true,
      data: [],
    });
  });

  it('calling a method that is not stubbed throws an error that names it', () => {
    installFakeApi({ currencies: { defaultCodes: () => Promise.resolve(['UAH', 'USD']) } });

    expect(() => window.api.currencies.list()).toThrow('window.api.currencies.list is not stubbed');
    expect(() => window.api.years.list()).toThrow('window.api.years.list is not stubbed');
  });

  it('emitDataChanged and emitSyncChanged call the registered listeners, not the unsubscribed ones', () => {
    const api = installFakeApi({});
    const calls: string[] = [];
    window.api.onDataChanged(() => calls.push('data 1'));
    const unsubscribe = window.api.onDataChanged(() => calls.push('data 2'));
    window.api.onSyncChanged(() => calls.push('sync'));

    api.emitDataChanged();
    unsubscribe();
    api.emitDataChanged();
    api.emitSyncChanged();

    expect(calls).toEqual(['data 1', 'data 2', 'data 1', 'sync']);
  });
});
