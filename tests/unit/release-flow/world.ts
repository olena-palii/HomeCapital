import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execIn, Stop, type Context, type Exec, type Result } from '../../../scripts/release-flow/context';

const PROJECT = path.resolve(__dirname, '../../..');

const NO_SETTINGS_HOOKS_OR_KEYS_OF_THE_TESTER = {
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_TERMINAL_PROMPT: '0',
};

const NO_SAMPLE_HOOKS_TO_COPY_FOR_EACH_TEST = { GIT_TEMPLATE_DIR: '' };

export const ENV = {
  ...NO_SETTINGS_HOOKS_OR_KEYS_OF_THE_TESTER,
  ...NO_SAMPLE_HOOKS_TO_COPY_FOR_EACH_TEST,
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
};

const LONGER_THAN_A_UNIT_TEST_AS_IT_WAITS_FOR_GIT_AND_DRIZZLE_KIT = 60_000;

export const SLOW = {
  concurrent: true,
  timeout: LONGER_THAN_A_UNIT_TEST_AS_IT_WAITS_FOR_GIT_AND_DRIZZLE_KIT,
};

type VersionsFrom0840 = readonly [ofTheBranch: string, ofMain: string, ofTheBranchAfterASync: string];

const ONLY_EQUAL_ONES_LEAVE_PACKAGE_JSON_WITHOUT_A_GIT_CONFLICT: VersionsFrom0840 = ['0.85.0', '0.85.0', '0.86.0'];

export const VERSIONS = [
  ONLY_EQUAL_ONES_LEAVE_PACKAGE_JSON_WITHOUT_A_GIT_CONFLICT,
  ['0.84.1', '0.85.0', '0.85.1'],
  ['0.85.0', '0.84.1', '0.85.0'],
] as const satisfies readonly VersionsFrom0840[];

export const TODAY = '2026-12-13';

const INTRO = '# Changelog\n\nAll notable changes.\n\n';

export const section = (version: string, name: string, notes = `### Added\n\n- ${name}.`): string =>
  `## [${version}] - 2026-12-11 - ${name}\n\n${notes}\n`;

const packageJson = (version: string) =>
  `{\n  "name": "app",\n  "version": "${version}",\n  "type": "module",\n  "dependencies": {\n    "a": "1.0.0"\n  }\n}\n`;
const packageLock = (version: string) =>
  `{\n  "name": "app",\n  "version": "${version}",\n  "lockfileVersion": 3,\n  "packages": {\n    "": {\n      "name": "app",\n      "version": "${version}",\n      "dependencies": {\n        "a": "1.0.0"\n      }\n    },\n    "node_modules/a": {\n      "version": "1.0.0"\n    }\n  }\n}\n`;

const SCHEMA = 'electron/db/schema/index.ts';
export const MIGRATIONS = 'electron/db/migrations';

const LINES_APART_SO_TWO_CHANGES_MERGE_IN_GIT = '\n\n\n  ';

export const view = (columns = 'id', filter = 'id is not null'): string =>
  `select ${columns}${LINES_APART_SO_TWO_CHANGES_MERGE_IN_GIT}from notes${LINES_APART_SO_TWO_CHANGES_MERGE_IN_GIT}where ${filter}`;

export function schema(options: { columns?: string; tables?: string; view?: string } = {}): string {
  return `import { sql } from 'drizzle-orm';
import { integer, sqliteTable, sqliteView, text } from 'drizzle-orm/sqlite-core';

export const notes = sqliteTable('notes', {
  id: integer().primaryKey(),
  name: text(),
  ${options.columns ?? ''}
});

export const notesList = sqliteView('notes_list', { id: integer() }).as(sql\`${options.view ?? view()}\`);

${options.tables ?? ''}
`;
}

export const table = (name: string): string =>
  `export const ${name} = sqliteTable('${name}', { id: integer().primaryKey() });`;

const foldersMadeByTheTestsOfAFile: string[] = [];

export function removeWorlds(): void {
  for (const folder of foldersMadeByTheTestsOfAFile.splice(0)) fs.rmSync(folder, { recursive: true, force: true });
}

export function temporaryFolder(): string {
  const folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'release-test-')));
  foldersMadeByTheTestsOfAFile.push(folder);
  return folder;
}

export class Checkout {
  constructor(
    readonly root: string,
    private readonly exec: Exec = execIn(root, ENV),
  ) {}

  async git(...args: string[]): Promise<string> {
    const { code, stdout, output } = await this.exec('git', args);
    if (code !== 0) throw new Error(`git ${args.join(' ')}: ${output}`);
    return stdout.trim();
  }

  read(file: string): string {
    return fs.readFileSync(path.join(this.root, file), 'utf-8');
  }

  write(file: string, text: string): void {
    fs.mkdirSync(path.dirname(path.join(this.root, file)), { recursive: true });
    fs.writeFileSync(path.join(this.root, file), text);
  }

  exists(file: string): boolean {
    return fs.existsSync(path.join(this.root, file));
  }

  async commit(message: string): Promise<string> {
    await this.git('add', '-A');
    await this.git('commit', '-qm', message);
    return this.git('rev-parse', 'HEAD');
  }

  setVersion(version: string): void {
    this.write('package.json', packageJson(version));
    this.write('package-lock.json', packageLock(version));
  }

  addSection(text: string): void {
    this.write('CHANGELOG.md', this.read('CHANGELOG.md').replace(INTRO, `${INTRO}${text}\n`));
  }

  async migrate(name: string, text: string, handEdits = ''): Promise<string> {
    this.write(SCHEMA, text);
    const before = new Set(this.migrationFiles());
    const { output } = await this.exec('node_modules/.bin/drizzle-kit', ['generate', '--name', name]);
    const file = this.migrationFiles().find((other) => !before.has(other));
    if (!file) throw new Error(`No migration was made: ${output}`);
    if (handEdits) fs.appendFileSync(path.join(this.root, MIGRATIONS, file), handEdits);
    return file;
  }

  migrationFiles(): string[] {
    const folder = path.join(this.root, MIGRATIONS);
    return fs.existsSync(folder) ? fs.readdirSync(folder).filter((name) => name.endsWith('.sql')) : [];
  }

  journal(): { idx: number; tag: string; when: number }[] {
    return (JSON.parse(this.read(`${MIGRATIONS}/meta/_journal.json`)) as { entries: [] }).entries;
  }

  releases(): string[] {
    return [...this.read('CHANGELOG.md').matchAll(/^## \[(.+?)\] - (.+)$/gm)].map(
      ([, version, rest]) => `${version} - ${rest}`,
    );
  }

  versions(): string[] {
    const lock = JSON.parse(this.read('package-lock.json')) as {
      version: string;
      packages: { '': { version: string } };
    };
    const { version } = JSON.parse(this.read('package.json')) as { version: string };
    return [version, lock.version, lock.packages[''].version];
  }

  private filesOf(folder: string): string[] {
    return fs
      .readdirSync(path.join(this.root, folder), { withFileTypes: true })
      .filter(({ name }) => name !== '.git' && name !== 'node_modules')
      .flatMap((file) => {
        const name = path.join(folder, file.name);
        return file.isDirectory() ? this.filesOf(name) : [name];
      });
  }

  async state(): Promise<string> {
    const files = this.filesOf('.').map((file) => `${file}\n${this.read(file)}`);
    const branch = [await this.git('branch', '--show-current'), await this.git('rev-parse', 'HEAD')];
    return [...branch, await this.git('status', '--porcelain'), ...files].join('\n');
  }
}

export type PullRequest = { number: number; title: string; body: string; isDraft: boolean; state: string };

type NotStarted = 'none';

export type Gate = 'SUCCESS' | 'FAILURE' | 'pending' | NotStarted;

type OldHeadGitHubStillReportsForSomeLooksAfterAPush = { sha: string; looks: number };

export class GitHub {
  pr: PullRequest | null = null;
  gate: (sha: string) => Gate = () => 'SUCCESS';
  late: OldHeadGitHubStillReportsForSomeLooksAfterAPush | null = null;
  merged: { subject: string; body: string; sha: string } | null = null;

  constructor(
    private readonly remote: Checkout,
    readonly branch: string,
  ) {}

  open(pr: Partial<PullRequest> = {}): void {
    const body = '### Added\n\n- My Release.';
    this.pr = { number: 7, title: 'My Release', body, isDraft: true, state: 'OPEN', ...pr };
  }

  private async view(): Promise<Record<string, unknown>> {
    const headRefOid =
      this.late && this.late.looks-- > 0
        ? this.late.sha
        : await this.remote.git('rev-parse', `refs/heads/${this.branch}`);
    const gate = this.gate(headRefOid);
    const workflow = { __typename: 'CheckRun', workflowName: 'Quality gate', detailsUrl: 'https://gate.example/1' };
    const job = (name: string) => ({ ...workflow, name, startedAt: '2026-12-13T10:00:00Z' });
    const skippedRunLeavesItsJobsOnTheCommit = {
      ...workflow,
      name: 'Quality gate',
      status: 'COMPLETED',
      conclusion: 'SKIPPED',
      startedAt: '2026-12-13T09:00:00Z',
    };
    const statusCheckRollup: object[] = [skippedRunLeavesItsJobsOnTheCommit];
    if (gate === 'pending') {
      const noLastJobYetWhileOneBeforeItRuns = [
        { ...job('Checks'), status: 'COMPLETED', conclusion: 'SUCCESS' },
        { ...job('E2E'), status: 'IN_PROGRESS', conclusion: '' },
      ];
      statusCheckRollup.push(...noLastJobYetWhileOneBeforeItRuns);
    } else if (gate !== 'none') {
      statusCheckRollup.push(
        { ...job('Checks'), status: 'COMPLETED', conclusion: gate },
        { ...job('E2E'), status: 'COMPLETED', conclusion: 'SUCCESS' },
        { ...job('Quality gate'), status: 'COMPLETED', conclusion: gate },
      );
    }
    return { ...this.pr, headRefOid, statusCheckRollup };
  }

  async run(args: string[], input = ''): Promise<Partial<Result>> {
    const flag = (name: string): string | undefined => {
      const at = args.indexOf(name);
      return at === -1 ? undefined : args[at + 1];
    };
    const [subject, command, number] = args;
    if (subject !== 'pr') throw new Error(`Unexpected gh ${args.join(' ')}`);
    if (command === 'list') {
      const open = this.pr?.state === 'OPEN' && flag('--head') === this.branch;
      return { stdout: JSON.stringify(open ? [await this.view()] : []) };
    }
    if (command === 'create') {
      if (this.pr?.state === 'OPEN') return { code: 1, stderr: 'a pull request for this branch already exists' };
      if (flag('--head') !== this.branch || flag('--base') !== 'main')
        throw new Error(`Unexpected gh ${args.join(' ')}`);
      const title = flag('--title')!;
      this.pr = { number: 7, title, body: input, isDraft: args.includes('--draft'), state: 'OPEN' };
      return { stdout: 'https://github.example/pull/7\n' };
    }
    if (!this.pr || number !== String(this.pr.number)) return { code: 1, stderr: 'no such pull request' };
    if (command === 'view') return { stdout: JSON.stringify(await this.view()) };
    if (command === 'edit') {
      this.pr.title = flag('--title') ?? this.pr.title;
      if (flag('--body-file') === '-') this.pr.body = input;
      return {};
    }
    if (command === 'ready') {
      this.pr.isDraft = false;
      return {};
    }
    if (command === 'merge') return this.merge(flag('--match-head-commit'), flag('--subject')!, input);
    throw new Error(`Unexpected gh ${args.join(' ')}`);
  }

  private async merge(head: string | undefined, subject: string, body: string): Promise<Partial<Result>> {
    const sha = await this.remote.git('rev-parse', `refs/heads/${this.branch}`);
    if (this.pr!.isDraft) return { code: 1, stderr: 'Pull Request is still a draft' };
    if (head !== sha) return { code: 1, stderr: 'Head branch was modified. Review and try the merge again.' };
    let tree: string;
    try {
      tree = await this.remote.git('merge-tree', '--write-tree', 'main', this.branch);
    } catch {
      return { code: 1, stderr: 'Pull request is not mergeable: the merge commit cannot be cleanly created.' };
    }
    const squash = await this.remote.git('commit-tree', tree, '-p', 'main', '-m', `${subject}\n\n${body}`);
    await this.remote.git('update-ref', 'refs/heads/main', squash);
    this.pr!.state = 'MERGED';
    this.merged = { subject, body, sha };
    return {};
  }
}

const GIT_FILES_WITH_THE_ABSOLUTE_PATH_OF_THE_WORLD = [
  'checkout/.git/config',
  'other/.git/config',
  'worktree/.git',
  'checkout/.git/worktrees/worktree/gitdir',
];

const linkPackages = (root: string) =>
  fs.symlinkSync(path.join(PROJECT, 'node_modules'), path.join(root, 'node_modules'));

let worldEveryTestOfAFileCopies: Promise<string> | null = null;

async function makeTemplate(): Promise<string> {
  const folder = temporaryFolder();
  const at = (name: string) => path.join(folder, name);
  const git = (...args: string[]) => new Checkout(folder).git(...args);
  fs.mkdirSync(at('home'));
  await git('init', '-q', '--bare', '-b', 'main', at('remote.git'));
  await git('clone', '-q', at('remote.git'), at('checkout'));
  const checkout = new Checkout(at('checkout'));
  linkPackages(checkout.root);
  checkout.write('.gitignore', 'node_modules\n.dev-data\n');
  checkout.write(
    'drizzle.config.ts',
    "import { defineConfig } from 'drizzle-kit';\n\nexport default defineConfig({\n  schema: './electron/db/schema/index.ts',\n  out: './electron/db/migrations',\n  dialect: 'sqlite',\n});\n",
  );
  checkout.setVersion('0.84.0');
  checkout.write('CHANGELOG.md', `${INTRO}${section('0.84.0', 'Built-in Rules')}\n${section('0.83.0', 'Bank Dates')}`);
  checkout.write('src/app.ts', 'one\ntwo\nthree\n');
  await checkout.migrate('first', schema());
  await checkout.commit('Built-in Rules (#1)');
  await checkout.git('push', '-q', 'origin', 'HEAD:main');
  await checkout.git('worktree', 'add', '-q', '-b', 'my-release', at('worktree'));
  await git('clone', '-q', at('remote.git'), at('other'));
  linkPackages(at('worktree'));
  linkPackages(at('other'));
  return folder;
}

type FailureOutputOfTheCommand = string;

export type Step = () => Promise<FailureOutputOfTheCommand | void> | FailureOutputOfTheCommand | void;

type PartOfTheCommandTheStepComesBefore = string;

export class World {
  readonly calls: string[] = [];
  readonly output: string[] = [];
  readonly before = new Map<PartOfTheCommandTheStepComesBefore, Step>();

  private constructor(
    readonly folder: string,
    readonly branch: Checkout,
    readonly checkout: Checkout,
    readonly other: Checkout,
    readonly remote: Checkout,
    readonly github: GitHub,
  ) {}

  static async create(): Promise<World> {
    const from = await (worldEveryTestOfAFileCopies ??= makeTemplate());
    const folder = temporaryFolder();
    const at = (name: string) => path.join(folder, name);
    fs.cpSync(from, folder, { recursive: true, verbatimSymlinks: true });
    for (const file of GIT_FILES_WITH_THE_ABSOLUTE_PATH_OF_THE_WORLD)
      fs.writeFileSync(at(file), fs.readFileSync(at(file), 'utf-8').split(from).join(folder));
    const [branch, checkout, other, remote] = ['worktree', 'checkout', 'other', 'remote.git'].map(
      (name) => new Checkout(at(name)),
    );
    return new World(folder, branch, checkout, other, remote, new GitHub(remote, 'my-release'));
  }

  async release(version = '0.84.1', name = 'My Release'): Promise<void> {
    this.branch.write('src/mine.ts', 'mine\n');
    this.branch.setVersion(version);
    this.branch.addSection(section(version, name));
    await this.branch.commit(name);
  }

  async openPr(pr: Partial<PullRequest> = {}): Promise<void> {
    await this.branch.git('push', '-q', 'origin', 'my-release');
    this.github.open(pr);
  }

  async land(version: string, change: (other: Checkout) => Promise<unknown> | void = () => {}): Promise<string> {
    await this.other.git('pull', '-q', 'origin', 'main');
    this.other.setVersion(version);
    this.other.addSection(section(version, `Release ${version}`));
    await change(this.other);
    const sha = await this.other.commit(`Release ${version} (#${version.replace(/\D/g, '')})`);
    await this.other.git('push', '-q', 'origin', 'main');
    return sha;
  }

  async shallowClone(depth: number): Promise<Checkout> {
    const clone = new Checkout(path.join(this.folder, 'shallow'));
    const from = ['--branch', this.github.branch, `file://${this.remote.root}`, clone.root];
    await this.checkout.git('clone', '-q', `--depth=${depth}`, ...from);
    linkPackages(clone.root);
    return clone;
  }

  async gateCheckout(): Promise<Checkout> {
    const treeThatThrowsOnAConflictAsGitHubThenMakesNoMergeAndRunsNoGate = await this.remote.git(
      'merge-tree',
      '--write-tree',
      'main',
      this.github.branch,
    );
    const parents = ['-p', 'main', '-p', this.github.branch];
    const mergeGitHubMakesItself = await this.remote.git(
      'commit-tree',
      treeThatThrowsOnAConflictAsGitHubThenMakesNoMergeAndRunsNoGate,
      ...parents,
      '-m',
      'Merge',
    );
    await this.remote.git('update-ref', 'refs/pull/7/merge', mergeGitHubMakesItself);
    const gate = new Checkout(path.join(this.folder, 'gate'));
    fs.mkdirSync(gate.root);
    await gate.git('init', '-q');
    await gate.git('remote', 'add', 'origin', `file://${this.remote.root}`);
    await gate.git('fetch', '-q', '--depth=1', 'origin', 'refs/pull/7/merge');
    await gate.git('checkout', '-q', '--detach', 'FETCH_HEAD');
    linkPackages(gate.root);
    return gate;
  }

  get checks(): string[] {
    return this.calls.filter((call) => call.startsWith('npm '));
  }

  private execFor(root: string): Exec {
    const real = execIn(root, { ...ENV, HOME: path.join(this.folder, 'home') });
    return async (command, args, options) => {
      const call = [path.basename(command), ...args].join(' ');
      this.calls.push(call);
      for (const [part, step] of this.before) {
        const failure = call.includes(part) ? await step() : undefined;
        if (failure !== undefined) return { code: 1, stdout: '', stderr: failure, output: failure };
      }
      const isFakeCommand = command === 'gh' || command === 'npm';
      if (!isFakeCommand) return real(command, args, options);
      const answer = command === 'gh' ? await this.github.run(args, options?.input) : {};
      const { stdout = '', stderr = '' } = answer;
      return { code: 0, stdout, stderr, output: stdout + stderr, ...answer };
    };
  }

  context(checkout: Checkout = this.branch): Context {
    return {
      root: checkout.root,
      exec: this.execFor(checkout.root),
      log: (line) => this.output.push(line),
      now: () => new Date(`${TODAY}T12:00:00`),
      sleep: () => Promise.resolve(),
    };
  }

  async stopOf(run: Promise<unknown>): Promise<string> {
    try {
      await run;
    } catch (err) {
      if (!(err instanceof Stop)) throw err;
      return err.message;
    }
    throw new Error('The command did not stop.');
  }

  onRemote(ref: string, file: string): Promise<string> {
    return this.remote.git('show', `${ref}:${file}`);
  }

  remoteHead(ref = 'my-release'): Promise<string> {
    return this.remote.git('rev-parse', `refs/heads/${ref}`);
  }
}

export const DATABASE_FILES = ['data.db', 'data.db-wal', 'data.db-shm'];

export function database(checkout: Checkout, folder = path.join(checkout.root, '.dev-data')): void {
  const run = temporaryFolder();
  const sqlite = new Database(path.join(run, 'data.db'));
  sqlite.pragma('journal_mode = WAL');
  migrate(drizzle(sqlite), { migrationsFolder: path.join(checkout.root, MIGRATIONS) });
  sqlite.prepare("INSERT INTO notes (name) VALUES ('imported')").run();
  fs.mkdirSync(folder, { recursive: true });
  const copyBeforeCloseAsAKilledAppLeavesTheWalWithItsLastWrites = () => {
    for (const file of DATABASE_FILES) fs.copyFileSync(path.join(run, file), path.join(folder, file));
  };
  copyBeforeCloseAsAKilledAppLeavesTheWalWithItsLastWrites();
  sqlite.close();
}
