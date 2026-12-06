import { describe, expect, it, vi } from 'vitest';
import { createServices } from '@services';
import { memoryDb } from '@db';
import { unwrap } from '../helpers';
import { HeldClient, NOW } from './helpers';

describe('RateService after its database is closed', () => {
  it('a background download of the rates a write lacks, answered after the database closed, ends without an error', async () => {
    const client = new HeldClient();
    const db = memoryDb();
    const services = createServices(db, client, () => NOW);
    const category_id = unwrap(services.categories.create({ name: 'Food' })).id;
    const errors: unknown[] = [];
    const onRejection = (reason: unknown) => errors.push(reason);
    process.on('unhandledRejection', onRejection);
    try {
      // The expense lacks the rates of PLN: the write starts their download in the background.
      unwrap(
        services.expenses.create({ date: '2026-03-10', original_amount: 1, original_currency: 'PLN', category_id }),
      );
      await vi.waitFor(() => expect(services.rates.isSyncing()).toBe(true));

      db.close();
      await client.release();
      await new Promise((resolve) => setTimeout(resolve, 10));

      expect(errors).toEqual([]);
    } finally {
      process.off('unhandledRejection', onRejection);
    }
  });
});
