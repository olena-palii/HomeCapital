/**
 * Generates electron/db/seed/rates.csv: every directed pair of the seeded default currencies,
 * from SEED_START to --end (inclusive), fetched from Frankfurter with the app's own sync.
 *
 * Usage: npm run seed:rates -- --end 2025-12-31
 */
import fs from 'node:fs';
import Papa from 'papaparse';
import { memoryDb, DrizzleRepository, rates, rateSyncs, currencies } from '@db';
import { RateService } from '@services';
import { FrankfurterClient } from '@services/clients';

const OUT = 'electron/db/seed/rates.csv';
/** First day of the seeded rates. */
const SEED_START = '2021-01-01';

function argEnd(): string {
  const i = process.argv.indexOf('--end');
  const end = i >= 0 ? process.argv[i + 1] : undefined;
  if (!end || !/^\d{4}-\d{2}-\d{2}$/.test(end)) throw new Error('Pass --end YYYY-MM-DD');
  return end;
}

async function main() {
  const end = argEnd();
  const [y, m, d] = end.split('-').map(Number);
  const dayAfterEnd = new Date(y, m - 1, d + 1, 12, 0, 0);
  const db = memoryDb();
  const service = new RateService(
    new DrizzleRepository(db, rates),
    new DrizzleRepository(db, currencies),
    new DrizzleRepository(db, rateSyncs),
    new FrankfurterClient(),
    () => dayAfterEnd,
  );
  // The default pairs are synced from the year of the earliest record: one that starts on the seed start.
  service.addRecordsSource({ earliestDate: () => SEED_START, rateMatches: () => [], lackingRates: () => [] });
  const result = await service.syncAll();
  if (!result.ok || result.data.failed.length > 0) {
    throw new Error(`Sync failed: ${JSON.stringify(result)}`);
  }
  const exported = service.export({ sortBy: 'date', sortOrder: 'asc' }, [
    'date',
    'from_currency',
    'to_currency',
    'rate',
  ]);
  if (!exported.ok) throw new Error(`Export failed: ${JSON.stringify(exported.issues)}`);
  const table = exported.data;
  fs.writeFileSync(OUT, Papa.unparse(table, { newline: '\n' }) + '\n');
  console.log(`Wrote ${table.length - 1} rates to ${OUT}`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
