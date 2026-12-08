import fs from 'node:fs';
import path from 'node:path';
import Papa from 'papaparse';
import type {
  CategoryService,
  CryptoCurrencyService,
  ImportResult,
  InstitutionService,
  RateService,
  RuleService,
  RulesImport,
} from '@services';
import { log } from '@logger';

// The only db module that uses services: seeds go through the services' import validation.
// It is deliberately not exported from the db barrel, so `@db` -> `@services` -> `@db` never forms a cycle.

/** Services that receive first-launch default data. */
export type SeedServices = {
  categories: CategoryService;
  institutions: InstitutionService;
  cryptoCurrencies: CryptoCurrencyService;
  rates: RateService;
  rules: RuleService;
};

/** What a seed loaded: the counts of a CSV seed, or of the rules file. */
type SeedResults = Partial<Record<Exclude<keyof SeedServices, 'rules'>, ImportResult>> & { rules?: RulesImport };

/** CSV seed files in load order; each is plain CSV in the service's import format. */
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
export function loadSeeds(services: SeedServices, seedDir: string): SeedResults {
  const results: SeedResults = {};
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
  loadRules(services.rules, seedDir, results);
  return results;
}

/** The seed of the rules: a rules file, after the categories it may name; a stored name is kept. */
const RULES_SEED = 'rules.json';

/**
 * Loads the rules seed through the rules file import; a failure is logged and stops nothing.
 * @param rules - the rules service.
 * @param seedDir - folder holding the seed files.
 * @param results - what the seeds loaded; gets the counts of the rules.
 */
function loadRules(rules: RuleService, seedDir: string, results: SeedResults): void {
  try {
    const result = rules.importNew(fs.readFileSync(path.join(seedDir, RULES_SEED), 'utf8'), 'preloaded');
    if (!result.ok) {
      log.error(`Seed ${RULES_SEED} failed: ${result.issues.map((issue) => issue.message).join('; ')}`);
      return;
    }
    results.rules = result.data;
    log.info(`Seed ${RULES_SEED} loaded: ${result.data.imported} imported, ${result.data.failed.length} failed`);
  } catch (err) {
    log.error(`Seed ${RULES_SEED} failed`, err);
  }
}
