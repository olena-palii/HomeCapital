import { createServices } from '@services';
import type { TaxService } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';
import { unwrap } from '../helpers';

/** The services on an in-memory DB; the fake rates client returns no rates unless told otherwise. */
export function newTaxServices() {
  return createServices(memoryDb(), new FakeRatesClient(() => undefined), () => NOW);
}

/** Creates a tax of 10 EUR on 2026-03-10 with these values on top. */
export function addTax(taxes: TaxService, input: Record<string, unknown> = {}) {
  return unwrap(taxes.create({ date: '2026-03-10', original_amount: 10, original_currency: 'EUR', ...input }));
}
