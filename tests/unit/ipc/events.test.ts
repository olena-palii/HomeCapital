import { describe, expect, it } from 'vitest';
import { forwardEvents } from '@ipc/events';
import { unwrap } from '../helpers';
import { newServices } from './helpers';

/** Services on an in-memory DB whose events are collected in `sent`. */
function newEvents() {
  const services = newServices();
  const sent: string[] = [];
  forwardEvents(services, (channel) => sent.push(channel));
  return { services, sent };
}

describe('forwardEvents', () => {
  it('sends data-changed after rates are written', () => {
    const { services, sent } = newEvents();
    unwrap(services.rates.create({ date: '2026-03-01', from_currency: 'EUR', to_currency: 'USD', rate: 1.1 }));
    expect(sent).toEqual(['data-changed']);
  });

  it('sends sync-changed when a sync starts and when it ends', async () => {
    const { services, sent } = newEvents();
    await services.rates.syncAll();
    expect(sent.filter((c) => c === 'sync-changed')).toEqual(['sync-changed', 'sync-changed']);
  });

  it('when data-changed is sent, expenses already list the amounts converted with the new rates', () => {
    const services = newServices();
    const category = unwrap(services.categories.create({ name: 'Food' }));
    unwrap(
      services.expenses.create({
        date: '2026-03-01',
        original_amount: 10,
        original_currency: 'USD',
        category_id: category.id,
      }),
    );
    const seen: (number | null | undefined)[] = [];
    forwardEvents(services, () => seen.push(services.expenses.list({ currency: 'EUR' }).items[0].amount));
    unwrap(services.rates.create({ date: '2026-03-01', from_currency: 'USD', to_currency: 'EUR', rate: 0.9 }));
    expect(seen).toEqual([9]);
  });
});
