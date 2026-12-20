import { describe, it, expect } from 'vitest';
import { ClientError } from '@services/clients/errors';
import { unwrap } from '../helpers';
import { newRateService, FakeRatesClient } from './helpers';

type Change = { date: string; from: string; to: string };

describe('RateService reasons', () => {
  it("a change to yesterday's rate is announced for today too: today converts with yesterday's rate", () => {
    const service = newRateService();
    const changes: Change[] = [];
    service.onRatesChanged((written) => changes.push(...written));
    unwrap(service.create({ date: '2026-03-14', from_currency: 'USD', to_currency: 'UAH', rate: 41.5 }));
    unwrap(service.create({ date: '2026-03-10', from_currency: 'USD', to_currency: 'UAH', rate: 41.2 }));
    expect(changes).toEqual([
      { date: '2026-03-14', from: 'USD', to: 'UAH' },
      { date: '2026-03-15', from: 'USD', to: 'UAH' },
      { date: '2026-03-10', from: 'USD', to: 'UAH' },
    ]);
  });

  it('ensure resolves when the source fails, and the next call asks again: the client queue applies the waits after a failure', async () => {
    const client = new FakeRatesClient();
    const service = newRateService(undefined, client);
    await service.syncAll();
    client.failFor = (base) => (base === 'PLN' ? new ClientError('server', 'down') : undefined);
    const need = { date: '2026-03-10', from: 'PLN', to: 'EUR' };
    const plnCalls = () => client.calls.filter((call) => call.base === 'PLN').length;

    await expect(service.ensure([need])).resolves.toBeUndefined();
    expect(plnCalls()).toBe(1);
    await expect(service.ensure([need])).resolves.toBeUndefined();
    expect(plnCalls()).toBe(2);
  });
});
