import fs from 'node:fs/promises';
import path from 'node:path';
import { reasonOf, Stop, type Context } from './context';
import { writeFiles } from './git';
import { JOURNAL, MIGRATIONS_FOLDER, snapshotPath, type JournalEntry } from './migrations';
import { inTemporaryFolder } from './temporary';

export type Generated = { sql: string; snapshot: string; entry: JournalEntry };

const EVERYTHING_DRIZZLE_KIT_READS = ['electron/db', 'drizzle.config.ts', 'package.json', 'tsconfig.json'];

export function generateMigration(
  ctx: Context,
  tree: string,
  nameWithoutNumber: string,
  withoutSqlForHandWritten = false,
): Promise<Generated | null> {
  return inTemporaryFolder(async (folder) => {
    await writeFiles(ctx, tree, EVERYTHING_DRIZZLE_KIT_READS, folder);
    await fs.symlink(path.join(ctx.root, 'node_modules'), path.join(folder, 'node_modules'));
    const read = (file: string) => fs.readFile(path.join(folder, MIGRATIONS_FOLDER, file), 'utf-8');
    const entries = async () => (JSON.parse(await read(JOURNAL)) as { entries: JournalEntry[] }).entries;

    const before = (await entries()).length;
    const args = ['generate', ...(withoutSqlForHandWritten ? ['--custom'] : []), '--name', nameWithoutNumber];
    const program = path.join(ctx.root, 'node_modules/.bin/drizzle-kit');
    const { code, output } = await ctx.exec(program, args, { cwd: folder });
    const entry = (await entries())[before];
    if (entry) return { sql: await read(`${entry.tag}.sql`), snapshot: await read(snapshotPath(entry.idx)), entry };

    const migrationsAlreadyGiveTheSchema = code === 0 && output.includes('No schema changes');
    if (migrationsAlreadyGiveTheSchema) return null;
    const asksAboutRenameAndStillExitsWithZero = output.includes('Interactive prompts require a TTY');
    if (asksAboutRenameAndStillExitsWithZero) {
      throw new Stop(
        'drizzle-kit asks whether something in the schema is a rename, and a script cannot answer that: run ' +
          "'npm run db:generate' in a terminal.",
      );
    }
    throw new Error(`drizzle-kit failed: ${reasonOf({ code, output })}`);
  });
}
