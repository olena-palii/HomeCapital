import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type {
  Repository,
  SortSpec,
  StatementOperation,
  statementImports,
  statements,
  statementTransactions,
} from '@db';
import { DateField, ReadService, RecordIdField } from './core';
import type { FieldsOf } from './core';

export type StatementDto = InferSelectModel<typeof statements>;
export type StatementInsert = InferInsertModel<typeof statements>;
export type StatementImportTableDto = InferSelectModel<typeof statementImports>;
export type StatementImportTableInsert = InferInsertModel<typeof statementImports>;
export type StatementTransactionDto = InferSelectModel<typeof statementTransactions>;
export type StatementTransactionInsert = InferInsertModel<typeof statementTransactions>;
export type { StatementOperation };

/** A period of a statement: both days as `YYYY-MM-DD`. */
export type StatementPeriod = { from: string; to: string };

/** Each field an import wrote, with its value before and after: `{ bank_category: [null, '5411'] }`. */
export type StatementChanges = Record<string, [unknown, unknown]>;

/** What an import did to one transaction. */
export type StatementWrite = {
  transaction_id: number;
  operation: StatementOperation;
  /** None for `created`. */
  changes: StatementChanges | null;
  /** The number of the file row the transaction was read from; none for one stored before it was kept. */
  row?: number | null;
};

/** A statement import as the import of transactions records it. */
export type StatementImportRecord = {
  file_name: string;
  institution_id: number;
  statements: { account_id: number; period: StatementPeriod; writes: StatementWrite[] }[];
};

/** One import that wrote a transaction, with what it wrote. */
export type StatementHistoryEntry = {
  statement_import_id: number;
  file_name: string;
  imported_at: number;
  operation: StatementOperation;
  /** The number of the file row the transaction was read from; none for one stored before it was kept. */
  row?: number | null;
  /** Empty for `created`. */
  changes: { field: string; before: unknown; after: unknown }[];
};

/** A statement of an import with the counts of the transactions it created, updated, and changed. */
export type StatementWithCounts = {
  id: number;
  account_id: number;
  period_from: string;
  period_to: string;
  created: number;
  updated: number;
  changed: number;
};

const fields = (now: () => Date) =>
  ({
    import_id: new RecordIdField('import_id'),
    account_id: new RecordIdField('account_id'),
    period_from: new DateField('period_from', now),
    period_to: new DateField('period_to', now),
  }) as const satisfies FieldsOf<StatementDto>;

type Fields = ReturnType<typeof fields>;

/** Why a period ends before it starts. */
export const errorPeriodOrder = 'Statement To must not be before Statement From';

/**
 * Statements: the periods of the accounts of each statement import, with what the import did to each transaction.
 * Written only by the statement import of transactions.
 */
export class StatementService extends ReadService<StatementDto, StatementInsert, Fields> {
  protected fields: Fields;
  protected searchColumns: (keyof StatementDto)[] = [];
  protected defaultSort: SortSpec<StatementDto>[] = [{ column: 'id', order: 'asc' }];

  constructor(
    repository: Repository<StatementDto, StatementInsert>,
    private readonly imports: Repository<StatementImportTableDto, StatementImportTableInsert>,
    private readonly writes: Repository<StatementTransactionDto, StatementTransactionInsert>,
    private readonly now: () => Date = () => new Date(),
  ) {
    super(repository);
    this.fields = fields(this.now);
  }

  /**
   * Stores a statement import with a statement of each of its accounts and what it did to each transaction.
   * @param record - the file, its institution, and the statements with their writes.
   * @returns the id of the statement import.
   */
  record(record: StatementImportRecord): number {
    const [stored] = this.imports.insert([
      {
        file_name: record.file_name,
        institution_id: record.institution_id,
        created_at: Math.floor(this.now().getTime() / 1000),
        origin: 'imported',
      },
    ]).inserted;
    for (const statement of record.statements) {
      const [added] = this.repository.insert([
        {
          import_id: stored.id,
          account_id: statement.account_id,
          period_from: statement.period.from,
          period_to: statement.period.to,
          origin: 'imported',
        },
      ]).inserted;
      if (statement.writes.length > 0)
        this.writes.insert(
          statement.writes.map((write) => ({ ...write, statement_id: added.id, origin: 'imported' as const })),
        );
    }
    return stored.id;
  }

  /**
   * The imports that wrote a transaction, newest first, each with what it wrote.
   * @param transactionId - the transaction.
   */
  historyOf(transactionId: number): StatementHistoryEntry[] {
    return this.writes
      .find({ transaction_id: transactionId })
      .map((write) => {
        const [statement] = this.repository.find({ id: write.statement_id });
        const [stored] = this.imports.find({ id: statement.import_id });
        return {
          statement_import_id: stored.id,
          file_name: stored.file_name,
          imported_at: stored.created_at,
          operation: write.operation,
          row: write.row,
          changes: Object.entries(write.changes ?? {}).map(([field, [before, after]]) => ({ field, before, after })),
        };
      })
      .sort((a, b) => b.statement_import_id - a.statement_import_id);
  }

  /**
   * The file rows the statements read transactions from, one per statement that wrote a transaction, each with the
   * import of its statement: the statements of the accounts of one file share it.
   * @param transactionIds - only of these transactions; of all when not given.
   * @param importIds - only of the statements of these imports; of all when not given.
   */
  rowsOf(
    transactionIds?: number[],
    importIds?: number[],
  ): { transaction_id: number; statement_id: number; import_id: number; row: number | null }[] {
    const statements = this.repository.find({});
    const imports = new Map(statements.map((statement) => [statement.id, statement.import_id]));
    const wanted = importIds && new Set(importIds);
    const writes = this.writes.export({
      selection: {
        oneOf: [
          ...(transactionIds ? [{ column: 'transaction_id' as const, values: transactionIds }] : []),
          ...(wanted
            ? [
                {
                  column: 'statement_id' as const,
                  values: statements.flatMap(({ id, import_id }) => (wanted.has(import_id) ? [id] : [])),
                },
              ]
            : []),
        ],
      },
      sort: [],
    });
    if (writes.length === 0) return [];
    return writes.map(({ transaction_id, statement_id, row }) => ({
      transaction_id,
      statement_id,
      import_id: imports.get(statement_id) ?? -1,
      row,
    }));
  }

  /**
   * The imports that have a statement of any of the accounts, or that wrote any of the transactions.
   * @param by - account ids, transaction ids, or both; each list that is not empty narrows the answer.
   * @returns the ids of the imports.
   */
  importIdsOf(by: { accountIds?: number[]; transactionIds?: number[] }): number[] {
    let statements = this.repository.find({});
    if (by.accountIds?.length) {
      const accounts = new Set(by.accountIds);
      statements = statements.filter((statement) => accounts.has(statement.account_id));
    }
    if (by.transactionIds?.length) {
      const writes = this.writes.export({
        selection: { oneOf: [{ column: 'transaction_id', values: by.transactionIds }] },
        sort: [],
      });
      const ids = new Set(writes.map((write) => write.statement_id));
      statements = statements.filter((statement) => ids.has(statement.id));
    }
    return [...new Set(statements.map((statement) => statement.import_id))];
  }

  /**
   * The statements of an import, oldest first, each with the counts of what it wrote.
   * @param importId - the statement import.
   */
  statementsOf(importId: number): StatementWithCounts[] {
    return this.repository.find({ import_id: importId }).map((statement) => {
      const counts = { created: 0, updated: 0, changed: 0 };
      for (const write of this.writes.find({ statement_id: statement.id })) counts[write.operation] += 1;
      return {
        id: statement.id,
        account_id: statement.account_id,
        period_from: statement.period_from,
        period_to: statement.period_to,
        ...counts,
      };
    });
  }

  /**
   * The transactions the imports wrote.
   * @param importIds - the statement imports.
   * @param operations - only those written so; all when not given.
   * @returns the ids of the transactions.
   */
  transactionIdsOf(importIds: number[], operations?: StatementOperation[]): number[] {
    const statementIds = this.repository
      .export({ selection: { oneOf: [{ column: 'import_id', values: importIds }] }, sort: [] })
      .map((statement) => statement.id);
    if (statementIds.length === 0) return [];
    const writes = this.writes.export({
      selection: {
        oneOf: [
          { column: 'statement_id', values: statementIds },
          ...(operations?.length ? [{ column: 'operation' as const, values: operations }] : []),
        ],
      },
      sort: [],
    });
    return [...new Set(writes.map((write) => write.transaction_id))];
  }

  /**
   * The transactions a statement created.
   * @param statementId - the statement.
   * @returns their ids.
   */
  createdBy(statementId: number): number[] {
    return this.writes.find({ statement_id: statementId, operation: 'created' }).map((write) => write.transaction_id);
  }

  /**
   * Writes the period of a statement; checks nothing.
   * @param statementId - the statement.
   * @param period - its new period.
   */
  setPeriod(statementId: number, period: StatementPeriod): void {
    this.repository.update([statementId], { period_from: period.from, period_to: period.to });
  }

  /**
   * What an import wrote, through all its statements.
   * @param importId - the statement import.
   * @returns each transaction it created, updated, or changed, with the fields it wrote.
   */
  writesOf(importId: number): StatementWrite[] {
    const statementIds = this.repository.find({ import_id: importId }).map((statement) => statement.id);
    if (statementIds.length === 0) return [];
    return this.writes
      .export({ selection: { oneOf: [{ column: 'statement_id', values: statementIds }] }, sort: [] })
      .map(({ transaction_id, operation, changes }) => ({ transaction_id, operation, changes }));
  }
}
