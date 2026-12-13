import fs from 'node:fs/promises';
import path from 'node:path';
import { reasonOf, Stop, type Context } from './context';
import { writeFiles } from './git';
import { JOURNAL, MIGRATIONS_FOLDER, snapshotPath, type JournalEntry } from './migrations';
import { inTemporaryFolder } from './temporary';

/** What drizzle-kit made: the SQL, the snapshot, and the entry in the journal. */
export type Generated = { sql: string; snapshot: string; entry: JournalEntry };

/** Everything drizzle-kit reads. The schema imports nothing of the app outside `electron/db`. */
const SOURCES = ['electron/db', 'drizzle.config.ts', 'package.json', 'tsconfig.json'];

/**
 * Makes the next migration of a tree in a folder of its own, so the files of the checkout stay as they are.
 * @param tree - the tree with the schema and the migrations before it.
 * @param name - the name of the migration, without its number.
 * @param custom - make one with no SQL, for a migration written by hand.
 * @returns null when the migrations already give the schema.
 */
export function generateMigration(ctx: Context, tree: string, name: string, custom = false): Promise<Generated | null> {
  return inTemporaryFolder(async (folder) => {
    await writeFiles(ctx, tree, SOURCES, folder);
    await fs.symlink(path.join(ctx.root, 'node_modules'), path.join(folder, 'node_modules'));
    const read = (file: string) => fs.readFile(path.join(folder, MIGRATIONS_FOLDER, file), 'utf-8');
    const entries = async () => (JSON.parse(await read(JOURNAL)) as { entries: JournalEntry[] }).entries;

    const before = (await entries()).length;
    const args = ['generate', ...(custom ? ['--custom'] : []), '--name', name];
    const program = path.join(ctx.root, 'node_modules/.bin/drizzle-kit');
    const { code, output } = await ctx.exec(program, args, { cwd: folder });
    const entry = (await entries())[before];
    if (entry) return { sql: await read(`${entry.tag}.sql`), snapshot: await read(snapshotPath(entry.idx)), entry };

    if (code === 0 && output.includes('No schema changes')) return null;
    // drizzle-kit ends with 0 after this error too, so only what it made and said can be trusted.
    if (output.includes('Interactive prompts require a TTY')) {
      throw new Stop(
        'drizzle-kit asks whether something in the schema is a rename, and a script cannot answer that: run ' +
          "'npm run db:generate' in a terminal.",
      );
    }
    throw new Error(`drizzle-kit failed: ${reasonOf({ code, output })}`);
  });
}
