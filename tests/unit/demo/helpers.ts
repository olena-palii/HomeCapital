import path from 'node:path';
import { memoryDb } from '@db';
import { loadSeeds } from '@db/seed';
import { createServices } from '@services';
import type { DrizzleDB } from '@db';
import { generateDemo } from '../../../electron/demo/generate';
import { FakeRatesClient } from '../rates/helpers';

/** The day the demo tests generate on: the demo runs from 2023-01-01 to 2026-12-16. */
export const TODAY = '2026-12-17';

/** The folder of the seeds the app loads into a new database. */
export const SEED_DIR = path.join(process.cwd(), 'electron/db/seed');

/** The services of a database at noon of a day, with no rates or prices online. */
export function servicesOn(db: DrizzleDB, today: string = TODAY) {
  return createServices(db, new FakeRatesClient(() => undefined), () => new Date(`${today}T12:00:00`));
}

/** A new database with its seeds and the demo of the day, as Open Demo makes it. */
export function demoOf(today: string = TODAY) {
  const services = servicesOn(memoryDb(), today);
  loadSeeds(services, SEED_DIR);
  generateDemo(services, today);
  return services;
}
