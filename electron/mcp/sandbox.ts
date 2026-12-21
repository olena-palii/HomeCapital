import { openDb } from '@db';
import type { DrizzleDB } from '@db';
import { createServices, stopServices } from '@services';
import type { Services } from '@services';
import { ClientError } from '@services/clients';
import type { RatesClient } from '@services/clients';

const NO_NETWORK_IN_A_COPY: RatesClient = {
  fetchRates: () => Promise.reject(new ClientError('offline', 'A preview downloads no rates')),
};

export function inCopy<T>(db: DrizzleDB, now: () => Date, work: (services: Services) => T): T {
  const copy = openDb(db.$client.serialize());
  const services = createServices(copy, NO_NETWORK_IN_A_COPY, now);
  try {
    return work(services);
  } finally {
    stopServices(services);
    copy.close();
  }
}
