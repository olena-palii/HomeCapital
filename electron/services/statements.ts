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

export type StatementPeriod = { from: string; to: string };

export type StatementChanges = Record<string, [unknown, unknown]>;

export type StatementWrite = {
  transaction_id: number;
  operation: StatementOperation;
  changes: StatementChanges | null;
  row?: number | null;
};

export type StatementImportRecord = {
  file_name: string;
  institution_id: number;
  fetched?: boolean;
  statements: { account_id: number; period: StatementPeriod; writes: StatementWrite[]; added?: boolean }[];
};

export type StatementHistoryEntry = {
  statement_import_id: number;
  file_name: string;
  imported_at: number;
  operation: StatementOperation;
  row?: number | null;
  changes: { field: string; before: unknown; after: unknown }[];
};

export type StatementWithCounts = {
  id: number;
  account_id: number;
  period_from: string;
  period_to: string;
  locked: boolean;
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

const ORIGIN_OF_ADDED = 'manual' as const;

export const errorPeriodOrder = 'Statement To must not be before Statement From';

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

  record(record: StatementImportRecord): number {
    const origin = record.fetched ? ('fetched' as const) : ('imported' as const);
    const [stored] = this.imports.insert([
      {
        file_name: record.file_name,
        institution_id: record.institution_id,
        created_at: Math.floor(this.now().getTime() / 1000),
        origin,
      },
    ]).inserted;
    for (const statement of record.statements) {
      const [added] = this.repository.insert([
        {
          import_id: stored.id,
          account_id: statement.account_id,
          period_from: statement.period.from,
          period_to: statement.period.to,
          origin: statement.added ? ORIGIN_OF_ADDED : origin,
        },
      ]).inserted;
      if (statement.writes.length > 0)
        this.writes.insert(
          statement.writes.map((write) => ({ ...write, statement_id: added.id, origin: 'imported' as const })),
        );
    }
    return stored.id;
  }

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

  statementsOf(importId: number): StatementWithCounts[] {
    return this.repository.find({ import_id: importId }).map((statement) => {
      const counts = { created: 0, updated: 0, changed: 0 };
      for (const write of this.writes.find({ statement_id: statement.id })) counts[write.operation] += 1;
      return {
        id: statement.id,
        account_id: statement.account_id,
        period_from: statement.period_from,
        period_to: statement.period_to,
        locked: statement.origin !== ORIGIN_OF_ADDED,
        ...counts,
      };
    });
  }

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

  writtenByFiles(transactionIds: number[]): Set<number> {
    if (transactionIds.length === 0) return new Set();
    const fileStatements = new Set(this.repository.find({ origin: 'imported' }).map((statement) => statement.id));
    const writes = this.writes.export({
      selection: { oneOf: [{ column: 'transaction_id', values: transactionIds }] },
      sort: [],
    });
    return new Set(
      writes.filter((write) => fileStatements.has(write.statement_id)).map((write) => write.transaction_id),
    );
  }

  createdBy(statementId: number): number[] {
    return this.writes.find({ statement_id: statementId, operation: 'created' }).map((write) => write.transaction_id);
  }

  addAccount(importId: number, accountId: number, period: StatementPeriod): void {
    this.repository.insert([
      {
        import_id: importId,
        account_id: accountId,
        period_from: period.from,
        period_to: period.to,
        origin: ORIGIN_OF_ADDED,
      },
    ]);
  }

  removeAccounts(statementIds: number[]): void {
    if (statementIds.length > 0) this.repository.delete(statementIds);
  }

  setPeriod(statementId: number, period: StatementPeriod): void {
    this.repository.update([statementId], { period_from: period.from, period_to: period.to });
  }

  writesOf(importId: number): StatementWrite[] {
    const statementIds = this.repository.find({ import_id: importId }).map((statement) => statement.id);
    if (statementIds.length === 0) return [];
    return this.writes
      .export({ selection: { oneOf: [{ column: 'statement_id', values: statementIds }] }, sort: [] })
      .map(({ transaction_id, operation, changes }) => ({ transaction_id, operation, changes }));
  }
}
