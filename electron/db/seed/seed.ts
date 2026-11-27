import fs from 'node:fs';
import path from 'node:path';
import Papa from 'papaparse';
import type { CategoryService, CryptoCurrencyService, ImportResult, InstitutionService, RateService } from '@services';
import { log } from '@logger';

// The only db module that uses services: seeds go through the services' import validation.
// It is deliberately not exported from the db barrel, so `@db` -> `@services` -> `@db` never forms a cycle.

/** Services that receive first-launch default data. */
export type SeedServices = {
  categories: CategoryService;
  institutions: InstitutionService;
  cryptoCurrencies: CryptoCurrencyService;
  rates: RateService;
};

/** Seed files in load order; each is plain CSV in the service's import format. */
const SEEDS = [
  { file: 'categories.csv', service: 'categories' },
  { file: 'institutions.csv', service: 'institutions' },
  { file: 'crypto-currencies.csv', service: 'cryptoCurrencies' },
  { file: 'rates.csv', service: 'rates' },
] as const;

/**
 * Loads the seed files through the given services. Each seed is independent:
 * a failing one is skipped and does not stop the others.
 * @param services - services that own the seeded tables.
 * @param seedDir - folder holding the seed CSV files.
 * @returns import counts per seeded service; a failed seed has no entry.
 */
export function loadSeeds(services: SeedServices, seedDir: string): Partial<Record<keyof SeedServices, ImportResult>> {
  const results: Partial<Record<keyof SeedServices, ImportResult>> = {};
  for (const { file, service } of SEEDS) {
    try {
      const csv = fs.readFileSync(path.join(seedDir, file), 'utf8');
      const { data } = Papa.parse<string[]>(csv.trim());
      const result = services[service].seed(data);
      results[service] = result;
      log.info(
        `Seed ${file} loaded: ${result.imported} imported, ${result.duplicates} duplicates, ${result.failed} failed`,
      );
      if (result.failed > 0) log.warn(`Seed ${file}: ${result.failed} rows rejected by validation`);
    } catch (err) {
      // A broken seed file must not block app startup or the other seeds.
      log.error(`Seed ${file} failed`, err);
    }
  }
  return results;
}
