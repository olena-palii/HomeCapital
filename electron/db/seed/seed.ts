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

export type SeedServices = {
  categories: CategoryService;
  institutions: InstitutionService;
  cryptoCurrencies: CryptoCurrencyService;
  rates: RateService;
  rules: RuleService;
};

type SeedResults = Partial<Record<Exclude<keyof SeedServices, 'rules'>, ImportResult>> & { rules?: RulesImport };

const CSV_SEEDS_IN_LOAD_ORDER = [
  { file: 'categories.csv', service: 'categories' },
  { file: 'institutions.csv', service: 'institutions' },
  { file: 'crypto-currencies.csv', service: 'cryptoCurrencies' },
  { file: 'rates.csv', service: 'rates' },
] as const;

export function loadSeeds(services: SeedServices, seedDir: string): SeedResults {
  const results: SeedResults = {};
  for (const { file, service } of CSV_SEEDS_IN_LOAD_ORDER) {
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
      log.error(`Seed ${file} failed`, err);
    }
  }
  loadRulesAfterTheCategoriesTheyName(services.rules, seedDir, results);
  return results;
}

const RULES_SEED = 'rules.json';

function loadRulesAfterTheCategoriesTheyName(rules: RuleService, seedDir: string, results: SeedResults): void {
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
