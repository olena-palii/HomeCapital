import { sql } from 'drizzle-orm';
import type { DrizzleDB } from './connection';
import type { Repository, Selection } from './repository';
import {
  baseCandidatesSql,
  baseOptionsSql,
  baseProposalsSql,
  linkedCandidatesSql,
  replacing,
  reviewedOptions,
} from './schema/proposalCandidates';
import type { countingCandidatesView } from './schema/proposalCandidates';

/** An option that counts, as the view `counting_candidates` gives it. */
export type ProposalOption = (typeof countingCandidatesView)['$inferSelect'];

/** The proposal the options that count of one transaction make, as the view `transaction_proposals` names it. */
export type ProposalSummary = {
  action: ProposalOption['action'] | null;
  table: ProposalOption['table'];
  label: string;
  level: 'sure' | 'suggestion' | 'choice' | 'conflict';
};

/**
 * The proposal of one transaction, by the rule of the view `transaction_proposals`: with one option its result,
 * Sure when a rule of one option is; with several a Choice while every rule gives them all, a Conflict otherwise.
 * @param options - the options that count of the transaction, at least one.
 * @returns the action, the table, the label, and the level.
 */
export function proposalOf(options: ProposalOption[]): ProposalSummary {
  const results = new Set(options.map((option) => option.key)).size;
  const fewest = Math.min(...options.map((option) => option.options));
  const sure = options.some((option) => option.options === 1 && option.level === 'sure');
  const least = <T extends string>(values: (T | null)[]) =>
    values.reduce<T | null>((low, value) => (value !== null && (low === null || value < low) ? value : low), null);
  const one = results === 1;
  return {
    action: one ? least(options.map((option) => option.action)) : null,
    table: one ? least(options.map((option) => option.table)) : null,
    label: one
      ? (least(options.map((option) => option.label)) ?? '')
      : results > fewest
        ? 'Several matches'
        : `${results} options`,
    level: results > fewest ? 'conflict' : results > 1 ? 'choice' : sure ? 'sure' : 'suggestion',
  };
}

/**
 * The candidates the options of the transactions of `scope_ids` depend on: those of the transactions and of their
 * targets, and those that have a target of any of these as their own, which may contest it.
 */
const CANDIDATES = `insert into temp.scope_candidates select * from proposal_candidates where transaction_id in (select id from temp.scope_x) union select * from proposal_candidates where target_transaction_id in (select pc.target_transaction_id from proposal_candidates pc where pc.transaction_id in (select id from temp.scope_x) and pc.target_transaction_id is not null)`;

/** The selects of the views, over the candidates of the scope alone. */
const OPTIONS = [
  `with bc as (${baseCandidatesSql('temp.scope_candidates')})`,
  `bo as (${baseOptionsSql('bc', 'temp.scope_candidates')})`,
  `bp as (${baseProposalsSql('bo')})`,
  `lc as (${linkedCandidatesSql('bc', 'bp', 'temp.scope_candidates')})`,
  replacing(reviewedOptions('lc', 'temp.scope_candidates', '(select id from temp.scope_ids)'), /^with /, ''),
].join(', ');

/** The columns of an option, as the table stores them. */
const COLUMNS = `candidate_id, transaction_id, rule_id, with_rule_id, position, key, action, "table", kind, label, level, target_id, target_debt_id, priority, options`;

/** The columns of an option, as the views and the readers name them. */
const READ = COLUMNS.replace('candidate_id', 'candidate_id as id');

/** The columns of the totals of the records of a transaction, and how `transaction_records` gives them. */
const TOTALS = `insert into transaction_record_totals (transaction_id, records, "table", record_id, linked) select transaction_id, count(*), min("table"), min(record_id), sum(adds) from transaction_records`;

/** Past this many transactions a write touched, every option is worked out again in one pass instead. */
const MOST = 2000;

/** The transactions a write touched, or every one. */
type Touched = number[] | 'all';

/** A row as a repository writes and answers it. */
type Row = Record<string, unknown>;

/**
 * What the options read from a table: which transactions a write of its rows touches.
 * - `records`: an income, a tax, a commission, a dividend, an investment, or a crypto investment: its transaction.
 * - `expenses`: its transaction, and that of the expense it refunds.
 * - `transfer_sides`: its transaction, and those of the other sides of its transfer.
 * - `transfers`: the transactions of its sides, which go with it.
 * - `transactions`: itself, and the transactions it is the target of when it is deleted.
 * - `candidates`: its transaction and its target.
 * - `rules` and `rule_results`: the transactions of the candidates of the rule, and their targets.
 * - `reviews`: its transaction.
 * - `names`: a category, an income category, or an institution, whose name the labels show: every transaction.
 * - `accounts`: as `names`, and when it moves to another institution.
 */
export type OptionSource =
  | 'records'
  | 'expenses'
  | 'transfer_sides'
  | 'transfers'
  | 'transactions'
  | 'candidates'
  | 'reviews'
  | 'rules'
  | 'rule_results'
  | 'names'
  | 'accounts';

/** The columns of a row that say its transactions: an update of one reads the rows as they were too. */
const MOVES: Record<OptionSource, string[]> = {
  records: ['transaction_id'],
  expenses: ['transaction_id', 'refund_of_id'],
  transfer_sides: ['transaction_id', 'transfer_id'],
  transfers: [],
  transactions: [],
  candidates: ['transaction_id', 'target_transaction_id'],
  reviews: ['transaction_id'],
  rules: [],
  rule_results: ['rule_id'],
  names: [],
  accounts: [],
};

/** The columns of a row of names the labels read. */
const NAMED: Partial<Record<OptionSource, string[]>> = { names: ['name'], accounts: ['name', 'institution_id'] };

/** The sources whose delete takes rows of other tables with it: their transactions are read before it. */
const EARLY: OptionSource[] = ['transfers', 'transactions', 'rules'];

/** The numbers of a column of rows, without the empty ones. */
const numbers = (rows: Row[], column: string): number[] =>
  rows.flatMap((row) => (typeof row[column] === 'number' ? [row[column]] : []));

/**
 * The options that count, stored in `proposal_options`, and the one writer of that table and of
 * `transaction_record_totals`, the totals of the records of each transaction, which the options read. The selects of the views
 * work the options out; this keeps their rows, so a read of a proposal, of the kinds of its matches, or of the
 * counts of the rules works nothing out.
 *
 * The rows are those of the view `counting_candidates` after every write: a write of a table the views read is a
 * part of `changing`, which works the options of the transactions it touched out again at its end, in the same
 * database transaction, and of every transaction joined to them by a candidate. `keeping` makes every write of a
 * repository such a part, and says which transactions its rows touch. The scope of a part is kept in temporary
 * tables of the connection, as a select that names it in common table expressions is nested too deep for SQLite.
 */
export class ProposalOptions {
  /** How many `changing` calls are running, one inside another. */
  protected depth = 0;
  /** The transactions the running write touched whose options are not worked out again yet. */
  private pending = new Set<number>();
  /** The running write touched every transaction, or more than `MOST`. */
  private all = false;

  /**
   * @param db - the connection. Its temporary tables are made here, outside every write: made inside a write that
   * is undone, they would be undone with it.
   */
  constructor(private readonly db: DrizzleDB) {
    this.db.run(sql`create temp table if not exists scope_ids (id integer primary key)`);
    this.db.run(sql`create temp table if not exists scope_x (id integer primary key)`);
    this.db.run(sql`create temp table if not exists scope_candidates as select * from proposal_candidates where 0`);
  }

  /**
   * The options that count of transactions.
   * @param ids - the transactions.
   * @returns the rows `counting_candidates` has of them.
   */
  of(ids: number[]): ProposalOption[] {
    if (ids.length === 0) return [];
    this.settle();
    return this.db.all<ProposalOption>(
      sql`select ${sql.raw(READ)} from proposal_options where transaction_id in (select value from json_each(${JSON.stringify(ids)}))`,
    );
  }

  /**
   * Runs a write as one database transaction, or as part of the one that runs, and then works the options of the
   * transactions it touched out again, once for the outermost call. A part that fails undoes its writes, and the
   * options worked out inside it with them: what was touched before it is worked out again later.
   * @param work - the write.
   * @returns what `work` returns.
   */
  changing<T>(work: () => T): T {
    const before = { ids: [...this.pending], all: this.all };
    return this.db.transaction(() => {
      this.depth += 1;
      try {
        const out = work();
        if (this.depth === 1) this.settle();
        return out;
      } catch (err) {
        for (const id of before.ids) this.pending.add(id);
        this.all ||= before.all;
        throw err;
      } finally {
        this.depth -= 1;
        if (this.depth === 0) {
          this.pending.clear();
          this.all = false;
        }
      }
    });
  }

  /**
   * Works out again the options of what the running write touched so far: before a read inside a write, and at its
   * end. Outside a write nothing is touched and nothing is worked out.
   */
  settle(): void {
    if (this.all) {
      this.all = false;
      this.pending.clear();
      this.rebuild();
    } else if (this.pending.size > 0) {
      const seeds = [...this.pending];
      this.pending.clear();
      this.recount(seeds);
      this.refresh(seeds);
    }
  }

  /**
   * A repository of a table the options read, every write of which keeps the options: it runs in `changing` and
   * says which transactions its rows touch.
   * @param repository - the repository of the table.
   * @param source - what the options read from the table.
   */
  keeping<TRow, TInsert>(repository: Repository<TRow, TInsert>, source: OptionSource): Repository<TRow, TInsert> {
    const say = (rows: unknown) => this.touch(this.touchedBy(source, rows as Row[]));
    const moved = (patch: object) => MOVES[source].some((key) => (patch as Row)[key] !== undefined);
    const named = (patch: object) => (NAMED[source] ?? []).some((key) => (patch as Row)[key] !== undefined);
    const stored = (selection: Selection<TRow>) => repository.export({ selection, sort: [] });
    const writes: Partial<Repository<TRow, TInsert>> = {
      insert: (rows) =>
        this.changing(() => {
          const out = repository.insert(rows);
          say(out.inserted);
          return out;
        }),
      insertNew: (rows) =>
        this.changing(() => {
          const out = repository.insertNew(rows);
          say(out);
          return out;
        }),
      upsert: (rows) =>
        this.changing(() => {
          const out = repository.upsert(rows);
          // What an overwritten row was is not known.
          if (out.updated.length > 0) this.touch('all');
          else say(out.inserted);
          return out;
        }),
      replace: (rows) =>
        this.changing(() => {
          repository.replace(rows);
          if (rows.length > 0) this.touch('all');
        }),
      update: (selection, patch) =>
        this.changing(() => {
          if (moved(patch)) say(stored(selection));
          const out = repository.update(selection, patch);
          if (NAMED[source]) {
            if (out.updated.length > 0 && named(patch)) this.touch('all');
          } else say(out.updated);
          return out;
        }),
      delete: (selection) =>
        this.changing(() => {
          if (EARLY.includes(source)) say(stored(selection));
          const out = repository.delete(selection);
          if (!EARLY.includes(source)) say(out.deleted);
          return out;
        }),
    };
    return new Proxy(repository, {
      get: (target, key, receiver) =>
        (writes as Record<PropertyKey, unknown>)[key] ?? (Reflect.get(target, key, receiver) as unknown),
    });
  }

  /** Works every option out again, and the totals of the records of every transaction they read. */
  rebuild(): void {
    this.db.transaction(() => {
      this.db.run(sql`delete from transaction_record_totals`);
      this.db.run(sql.raw(`${TOTALS} group by transaction_id`));
      this.db.run(sql`delete from proposal_options`);
      this.db.run(
        sql.raw(
          `insert into proposal_options (${COLUMNS}) select ${COLUMNS.replace('candidate_id', 'id')} from counting_candidates`,
        ),
      );
    });
  }

  /** Notes what the running write touched. */
  private touch(touched: Touched): void {
    if (touched === 'all') this.all = true;
    else if (!this.all) for (const id of touched) this.pending.add(id);
    if (this.pending.size > MOST) this.all = true;
  }

  /**
   * The transactions a write of rows of a source touches, read as the database is now.
   * @param source - what the options read from the table of the rows.
   * @param rows - the rows, as they were or as they are.
   */
  private touchedBy(source: OptionSource, rows: Row[]): Touched {
    if (rows.length === 0) return [];
    if (rows.length > MOST) return 'all';
    const own = numbers(rows, 'transaction_id');
    const transactions = (select: (list: string) => ReturnType<typeof sql>, ids: number[]): number[] =>
      ids.length === 0
        ? []
        : this.db
            .all<{ a: number | null; b: number | null }>(select(JSON.stringify(ids)))
            .flatMap((row) => [row.a, row.b].filter((id): id is number => id !== null));
    const ofRules = (ids: number[]) =>
      transactions(
        (list) =>
          sql`select transaction_id as a, target_transaction_id as b from proposal_candidates where rule_id in (select value from json_each(${list}))`,
        ids,
      );
    switch (source) {
      case 'records':
      case 'reviews':
        return own;
      case 'expenses':
        return [
          ...own,
          ...transactions(
            (list) =>
              sql`select transaction_id as a, null as b from expenses where id in (select value from json_each(${list}))`,
            numbers(rows, 'refund_of_id'),
          ),
        ];
      case 'transfer_sides':
        return [
          ...own,
          ...transactions(
            (list) =>
              sql`select transaction_id as a, null as b from transfer_sides where transfer_id in (select value from json_each(${list}))`,
            numbers(rows, 'transfer_id'),
          ),
        ];
      case 'transfers':
        return transactions(
          (list) =>
            sql`select transaction_id as a, null as b from transfer_sides where transfer_id in (select value from json_each(${list}))`,
          numbers(rows, 'id'),
        );
      case 'transactions': {
        const ids = numbers(rows, 'id');
        return [
          ...ids,
          ...transactions(
            (list) =>
              sql`select transaction_id as a, null as b from proposal_candidates where target_transaction_id in (select value from json_each(${list}))`,
            ids,
          ),
        ];
      }
      case 'candidates':
        return [...own, ...numbers(rows, 'target_transaction_id')];
      case 'rules':
        return ofRules(numbers(rows, 'id'));
      case 'rule_results':
        return ofRules(numbers(rows, 'rule_id'));
      default:
        // A new or a deleted name is the label of nothing.
        return [];
    }
  }

  /**
   * Works the totals of the records of the touched transactions out again: a write changes the records only of the
   * transactions it touches, and the options read the totals.
   * @param seeds - the transactions a write touched.
   */
  private recount(seeds: number[]): void {
    const list = JSON.stringify(seeds);
    this.db.run(
      sql`delete from transaction_record_totals where transaction_id in (select value from json_each(${list}))`,
    );
    this.db.run(
      sql`${sql.raw(TOTALS)} where transaction_id in (select value from json_each(${list})) group by transaction_id`,
    );
  }

  /**
   * Works the options of the touched transactions out again, and of every transaction joined to them by a
   * candidate, as its transaction or as its target: the options of no other transaction read anything of theirs.
   * @param seeds - the transactions a write touched.
   */
  private refresh(seeds: number[]): void {
    const ids = this.joined(seeds);
    if (ids === null) return this.rebuild();
    if (ids.length === 0) return;
    this.db.transaction(() => {
      const list = JSON.stringify(ids);
      this.db.run(sql`delete from proposal_options where transaction_id in (select value from json_each(${list}))`);
      this.db.run(sql`delete from temp.scope_ids`);
      this.db.run(sql`delete from temp.scope_x`);
      this.db.run(sql`delete from temp.scope_candidates`);
      this.db.run(sql`insert or ignore into temp.scope_ids select value from json_each(${list})`);
      this.db.run(
        sql`insert or ignore into temp.scope_x select id from temp.scope_ids union select pc.target_transaction_id from proposal_candidates pc join temp.scope_ids i on i.id = pc.transaction_id where pc.target_transaction_id is not null`,
      );
      this.db.run(sql.raw(CANDIDATES));
      this.db.run(sql.raw(`insert into proposal_options (${COLUMNS}) ${OPTIONS}`));
    });
  }

  /**
   * The transactions joined to the given ones by candidates, themselves included; none when they are more than
   * `MOST`.
   */
  private joined(seeds: number[]): number[] | null {
    const all = new Set(seeds);
    let last = seeds;
    while (last.length > 0) {
      if (all.size > MOST) return null;
      const list = JSON.stringify(last);
      const rows = this.db.all<{ id: number }>(
        sql`select target_transaction_id as id from proposal_candidates where target_transaction_id is not null and transaction_id in (select value from json_each(${list})) union select transaction_id from proposal_candidates where target_transaction_id in (select value from json_each(${list}))`,
      );
      last = rows.map((row) => row.id).filter((id) => !all.has(id));
      for (const id of last) all.add(id);
    }
    return all.size > MOST ? null : [...all];
  }
}

/**
 * A repository of a view that reads the stored options: a read inside a write has the options of what the write
 * touched so far worked out again first.
 * @param repository - the repository of the view.
 * @param options - the stored options.
 */
export function overOptions<T extends object>(repository: T, options: ProposalOptions): T {
  return new Proxy(repository, {
    get(target, key, receiver) {
      const value: unknown = Reflect.get(target, key, receiver);
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) => {
        options.settle();
        return (value as (...all: unknown[]) => unknown).apply(target, args);
      };
    },
  });
}
