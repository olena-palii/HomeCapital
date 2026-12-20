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

export type ProposalOption = (typeof countingCandidatesView)['$inferSelect'];

export type ProposalSummary = {
  action: ProposalOption['action'] | null;
  table: ProposalOption['table'];
  label: string;
  level: 'sure' | 'suggestion' | 'choice' | 'conflict';
};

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

const INSERT_SCOPE_CANDIDATES_AND_THOSE_CONTESTING_THEIR_TARGETS = `insert into temp.scope_candidates select * from proposal_candidates where transaction_id in (select id from temp.scope_x) union select * from proposal_candidates where target_transaction_id in (select pc.target_transaction_id from proposal_candidates pc where pc.transaction_id in (select id from temp.scope_x) and pc.target_transaction_id is not null)`;

const VIEW_SELECTS_OVER_SCOPE_CANDIDATES_ALONE = [
  `with bc as (${baseCandidatesSql('temp.scope_candidates')})`,
  `bo as (${baseOptionsSql('bc', 'temp.scope_candidates')})`,
  `bp as (${baseProposalsSql('bo')})`,
  `lc as (${linkedCandidatesSql('bc', 'bp', 'temp.scope_candidates')})`,
  replacing(reviewedOptions('lc', 'temp.scope_candidates', '(select id from temp.scope_ids)'), /^with /, ''),
].join(', ');

const STORED_OPTION_COLUMNS = `candidate_id, transaction_id, rule_id, with_rule_id, position, key, action, "table", kind, label, level, target_id, target_debt_id, priority, options`;

const OPTION_COLUMNS_AS_READ = STORED_OPTION_COLUMNS.replace('candidate_id', 'candidate_id as id');

const INSERT_RECORD_TOTALS_FROM_TRANSACTION_RECORDS = `insert into transaction_record_totals (transaction_id, records, "table", record_id, linked) select transaction_id, count(*), min("table"), min(record_id), sum(adds) from transaction_records`;

const MAX_TOUCHED_FOR_PARTIAL_REFRESH = 2000;

type Touched = number[] | 'all';

type Row = Record<string, unknown>;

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

const TRANSACTION_LINK_COLUMNS_READ_AS_THEY_WERE_BEFORE_UPDATE: Record<OptionSource, string[]> = {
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

const LABEL_COLUMNS: Partial<Record<OptionSource, string[]>> = {
  names: ['name'],
  accounts: ['name', 'institution_id'],
};

const CASCADING_SOURCES_READ_BEFORE_DELETE: OptionSource[] = ['transfers', 'transactions', 'rules'];

const numbersWithoutEmpty = (rows: Row[], column: string): number[] =>
  rows.flatMap((row) => (typeof row[column] === 'number' ? [row[column]] : []));

export class ProposalOptions {
  protected depth = 0;
  private touchedNotWorkedOutYet = new Set<number>();
  private touchedAll = false;

  constructor(private readonly db: DrizzleDB) {
    this.createTempTablesOutsideEveryWriteSoAnUndoneWriteKeepsThem();
  }

  private createTempTablesOutsideEveryWriteSoAnUndoneWriteKeepsThem(): void {
    this.db.run(sql`create temp table if not exists scope_ids (id integer primary key)`);
    this.db.run(sql`create temp table if not exists scope_x (id integer primary key)`);
    this.db.run(sql`create temp table if not exists scope_candidates as select * from proposal_candidates where 0`);
  }

  of(ids: number[]): ProposalOption[] {
    if (ids.length === 0) return [];
    this.settle();
    return this.db.all<ProposalOption>(
      sql`select ${sql.raw(OPTION_COLUMNS_AS_READ)} from proposal_options where transaction_id in (select value from json_each(${JSON.stringify(ids)}))`,
    );
  }

  changing<T>(work: () => T): T {
    const touchedBeforeThisPart = { ids: [...this.touchedNotWorkedOutYet], all: this.touchedAll };
    return this.db.transaction(() => {
      this.depth += 1;
      try {
        const out = work();
        const isOutermost = this.depth === 1;
        if (isOutermost) this.settle();
        return out;
      } catch (err) {
        for (const id of touchedBeforeThisPart.ids) this.touchedNotWorkedOutYet.add(id);
        this.touchedAll ||= touchedBeforeThisPart.all;
        throw err;
      } finally {
        this.depth -= 1;
        if (this.depth === 0) {
          this.touchedNotWorkedOutYet.clear();
          this.touchedAll = false;
        }
      }
    });
  }

  settle(): void {
    if (this.touchedAll) {
      this.touchedAll = false;
      this.touchedNotWorkedOutYet.clear();
      this.rebuild();
    } else if (this.touchedNotWorkedOutYet.size > 0) {
      const seeds = [...this.touchedNotWorkedOutYet];
      this.touchedNotWorkedOutYet.clear();
      this.recountRecordTotals(seeds);
      this.refreshOptionsOfJoined(seeds);
    }
  }

  keeping<TRow, TInsert>(repository: Repository<TRow, TInsert>, source: OptionSource): Repository<TRow, TInsert> {
    const say = (rows: unknown) => this.touch(this.touchedBy(source, rows as Row[]));
    const moved = (patch: object) =>
      TRANSACTION_LINK_COLUMNS_READ_AS_THEY_WERE_BEFORE_UPDATE[source].some((key) => (patch as Row)[key] !== undefined);
    const named = (patch: object) => (LABEL_COLUMNS[source] ?? []).some((key) => (patch as Row)[key] !== undefined);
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
          const overwrittenRowsAreUnknown = out.updated.length > 0;
          if (overwrittenRowsAreUnknown) this.touch('all');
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
          if (LABEL_COLUMNS[source]) {
            if (out.updated.length > 0 && named(patch)) this.touch('all');
          } else say(out.updated);
          return out;
        }),
      delete: (selection) =>
        this.changing(() => {
          if (CASCADING_SOURCES_READ_BEFORE_DELETE.includes(source)) say(stored(selection));
          const out = repository.delete(selection);
          if (!CASCADING_SOURCES_READ_BEFORE_DELETE.includes(source)) say(out.deleted);
          return out;
        }),
    };
    return new Proxy(repository, {
      get: (target, key, receiver) =>
        (writes as Record<PropertyKey, unknown>)[key] ?? (Reflect.get(target, key, receiver) as unknown),
    });
  }

  rebuild(): void {
    this.db.transaction(() => {
      this.db.run(sql`delete from transaction_record_totals`);
      this.db.run(sql.raw(`${INSERT_RECORD_TOTALS_FROM_TRANSACTION_RECORDS} group by transaction_id`));
      this.db.run(sql`delete from proposal_options`);
      this.db.run(
        sql.raw(
          `insert into proposal_options (${STORED_OPTION_COLUMNS}) select ${STORED_OPTION_COLUMNS.replace('candidate_id', 'id')} from counting_candidates`,
        ),
      );
    });
  }

  private touch(touched: Touched): void {
    if (touched === 'all') this.touchedAll = true;
    else if (!this.touchedAll) for (const id of touched) this.touchedNotWorkedOutYet.add(id);
    if (this.touchedNotWorkedOutYet.size > MAX_TOUCHED_FOR_PARTIAL_REFRESH) this.touchedAll = true;
  }

  private touchedBy(source: OptionSource, rows: Row[]): Touched {
    if (rows.length === 0) return [];
    if (rows.length > MAX_TOUCHED_FOR_PARTIAL_REFRESH) return 'all';
    const own = numbersWithoutEmpty(rows, 'transaction_id');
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
            numbersWithoutEmpty(rows, 'refund_of_id'),
          ),
        ];
      case 'transfer_sides':
        return [
          ...own,
          ...transactions(
            (list) =>
              sql`select transaction_id as a, null as b from transfer_sides where transfer_id in (select value from json_each(${list}))`,
            numbersWithoutEmpty(rows, 'transfer_id'),
          ),
        ];
      case 'transfers':
        return transactions(
          (list) =>
            sql`select transaction_id as a, null as b from transfer_sides where transfer_id in (select value from json_each(${list}))`,
          numbersWithoutEmpty(rows, 'id'),
        );
      case 'transactions': {
        const ids = numbersWithoutEmpty(rows, 'id');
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
        return [...own, ...numbersWithoutEmpty(rows, 'target_transaction_id')];
      case 'rules':
        return ofRules(numbersWithoutEmpty(rows, 'id'));
      case 'rule_results':
        return ofRules(numbersWithoutEmpty(rows, 'rule_id'));
      default: {
        const newOrDeletedNameIsLabelOfNothing: Touched = [];
        return newOrDeletedNameIsLabelOfNothing;
      }
    }
  }

  private recountRecordTotals(seeds: number[]): void {
    const list = JSON.stringify(seeds);
    this.db.run(
      sql`delete from transaction_record_totals where transaction_id in (select value from json_each(${list}))`,
    );
    this.db.run(
      sql`${sql.raw(INSERT_RECORD_TOTALS_FROM_TRANSACTION_RECORDS)} where transaction_id in (select value from json_each(${list})) group by transaction_id`,
    );
  }

  private refreshOptionsOfJoined(seeds: number[]): void {
    const ids = this.joinedOrNullWhenTooMany(seeds);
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
      this.db.run(sql.raw(INSERT_SCOPE_CANDIDATES_AND_THOSE_CONTESTING_THEIR_TARGETS));
      this.db.run(
        sql.raw(`insert into proposal_options (${STORED_OPTION_COLUMNS}) ${VIEW_SELECTS_OVER_SCOPE_CANDIDATES_ALONE}`),
      );
    });
  }

  private joinedOrNullWhenTooMany(seeds: number[]): number[] | null {
    const all = new Set(seeds);
    let last = seeds;
    while (last.length > 0) {
      if (all.size > MAX_TOUCHED_FOR_PARTIAL_REFRESH) return null;
      const list = JSON.stringify(last);
      const rows = this.db.all<{ id: number }>(
        sql`select target_transaction_id as id from proposal_candidates where target_transaction_id is not null and transaction_id in (select value from json_each(${list})) union select transaction_id from proposal_candidates where target_transaction_id in (select value from json_each(${list}))`,
      );
      last = rows.map((row) => row.id).filter((id) => !all.has(id));
      for (const id of last) all.add(id);
    }
    return all.size > MAX_TOUCHED_FOR_PARTIAL_REFRESH ? null : [...all];
  }
}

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
