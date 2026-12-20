import path from 'node:path';
import { memoryDb } from '@db';
import { loadSeeds } from '@db/seed';
import { createServices } from '@services';
import type { DrizzleDB } from '@db';
import { generateDemo } from '../../../electron/demo/generate';
import { FakeRatesClient } from '../rates/helpers';

export const TODAY = '2026-12-17';

export const SEED_DIR = path.join(process.cwd(), 'electron/db/seed');

export function servicesOn(db: DrizzleDB, today: string = TODAY) {
  return createServices(db, new FakeRatesClient(() => undefined), () => new Date(`${today}T12:00:00`));
}

export function demoOf(today: string = TODAY) {
  const services = servicesOn(memoryDb(), today);
  loadSeeds(services, SEED_DIR);
  generateDemo(services, today);
  return services;
}
