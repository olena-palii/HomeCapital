import { createServices } from '@services';
import type { TaxService } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { unwrap } from '../helpers';

export function newTaxServices() {
  return createServices(memoryDb(), new FakeRatesClient(() => undefined), () => NOW);
}

export function addTax(taxes: TaxService, input: Record<string, unknown> = {}) {
  return unwrap(taxes.create({ date: '2026-03-10', original_amount: 10, original_currency: 'EUR', ...input }));
}
