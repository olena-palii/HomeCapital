import { createServices } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';

/** All services on one in-memory DB; the fake rates client returns no rates. */
export function newCommissionServices(now: () => Date = () => NOW) {
  return createServices(memoryDb(), new FakeRatesClient(() => undefined), now);
}

export type CommissionServices = ReturnType<typeof newCommissionServices>;

/** Creates a commission; date, amount, and currency have defaults. */
export function addCommission(services: CommissionServices, input: Record<string, unknown> = {}) {
  const res = services.commissions.create({
    date: '2026-03-10',
    original_amount: 10,
    original_currency: 'EUR',
    ...input,
  });
  if (!res.ok) throw new Error(res.issues.map((i) => i.message).join('; '));
  return res.data;
}
