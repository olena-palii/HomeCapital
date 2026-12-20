import { createServices } from '@services';
import { memoryDb } from '@db';
import { FakeRatesClient, NOW } from '../rates/helpers';

export function newServices() {
  return createServices(memoryDb(), new FakeRatesClient(() => undefined), () => NOW);
}
