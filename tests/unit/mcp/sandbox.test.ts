import { describe, expect, it } from 'vitest';
import { createServices } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { unwrap } from '../helpers';
import { inCopy } from '../../../electron/mcp/sandbox';

function setup() {
  const db = memoryDb();
  const client = new FakeRatesClient();
  const services = createServices(db, client, () => NOW);
  const groceries = unwrap(services.categories.create({ name: 'Groceries' }));
  return { db, client, services, groceries };
}

const categoryNames = (services: ReturnType<typeof setup>['services']) =>
  services.categories.list({ size: 100 }).items.map((category) => category.name);

describe('inCopy', () => {
  it('works on a copy that has the stored data and leaves the open database as it was', () => {
    const { db, services } = setup();

    const seen = inCopy(
      db,
      () => NOW,
      (copy) => {
        unwrap(copy.categories.create({ name: 'Travel' }));
        return categoryNames(copy);
      },
    );

    expect(seen).toEqual(expect.arrayContaining(['Groceries', 'Travel']));
    expect(categoryNames(services)).not.toContain('Travel');
    expect(categoryNames(services)).toContain('Groceries');
  });

  it('writes that would download rates reach neither the network nor the rates client of the app', async () => {
    const { db, client, groceries } = setup();

    inCopy(
      db,
      () => NOW,
      (copy) => {
        unwrap(
          copy.expenses.create({
            date: '2026-03-01',
            original_amount: 10,
            original_currency: 'USD',
            category_id: groceries.id,
          }),
        );
      },
    );
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(client.calls).toEqual([]);
  });

  it('a failure inside the copy is thrown, closes the copy, and leaves the open database as it was', () => {
    const { db, services } = setup();

    expect(() =>
      inCopy(
        db,
        () => NOW,
        (copy) => {
          unwrap(copy.categories.create({ name: 'Travel' }));
          throw new Error('broken');
        },
      ),
    ).toThrow('broken');
    expect(categoryNames(services)).not.toContain('Travel');
  });
});
