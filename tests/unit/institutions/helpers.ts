import { createServices } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';

/** Every service on one in-memory DB, without seeds; the fake rates client returns no rates. */
export function newServices() {
  return createServices(memoryDb(), new FakeRatesClient(() => undefined), () => NOW);
}
