import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { debtDirections, debtRecordKinds } from '@db';
import type { DebtDirection, debtRecords, ReadRepository, Repository, SortSpec } from '@db';
import {
  convertibleFields,
  descriptionField,
  EnumField,
  errorNotFound,
  errorRequired,
  inTransaction,
  PositiveNumberField,
  RecordIdField,
  transactionIdField,
} from './core';
import type {
  ConvertedColumns,
  ConvertedInsert,
  ConvertedRow,
  CreateInputOf,
  DeleteResult,
  FieldsOf,
  Issue,
  Result,
  Transact,
} from './core';
import { AccountRecordService, recordAccountField } from './record-accounts';
import type { AccountService } from './accounts';
import type { CurrencyService } from './currencies';
import { errorDebtClosed, errorNoOpening } from './debts';
import type { DebtService } from './debts';
import type { RateService } from './rates';

export type DebtRecordDto = InferSelectModel<typeof debtRecords>;
export type DebtRecordInsert = InferInsertModel<typeof debtRecords>;
export type DebtRecordListRow = DebtRecordDto & ConvertedColumns;

/** Why an opening of a debt is not of the sign of its direction. */
export const errorOpeningSign = (direction: DebtDirection) =>
  direction === 'lent' ? 'A lent debt opens with money out' : 'A borrowed debt opens with money in';

export const errorHasRepayments = 'Debt has repayments';

/** Why a repayment of a debt is not of the sign that repays it. */
export const errorRepaymentSign = (direction: DebtDirection) =>
  direction === 'lent' ? 'A lent debt is repaid with money in' : 'A borrowed debt is repaid with money out';

const fields = (currencyCodes: readonly string[], accounts: AccountService, now: () => Date) =>
  ({
    ...convertibleFields(currencyCodes, now),
    original_amount: new PositiveNumberField('original_amount'),
    debt_id: new RecordIdField('debt'),
    kind: new EnumField('kind', debtRecordKinds),
    transaction_id: transactionIdField(),
    account_id: recordAccountField(accounts),
    description: descriptionField(),
  }) as const satisfies FieldsOf<DebtRecordDto>;

type Fields = ReturnType<typeof fields>;

/** What a new debt of an opening takes besides the values of its transaction. */
export type OpeningValues = {
  name?: unknown;
  direction?: unknown;
  to_repay?: unknown;
  deadline?: unknown;
  /** Of a result Debt of a rule: the Deadline is the date of the transaction plus these days. */
  deadline_days?: unknown;
};

/** What `make` knows of the transaction of a new record. */
export type RecordTransactionValues = {
  /** Whether the money came in: the transaction is above zero. */
  moneyIn: boolean;
  /** The description the bank gave the transaction; null without one. */
  bankDescription: string | null;
};

/** A date `YYYY-MM-DD` some days later. */
function addDays(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

/**
 * The records of debts made of transactions: the opening of a debt, which opens it through `DebtService`, and its
 * repayments. Written only through `TransactionLinkService`.
 */
export class DebtRecordService extends AccountRecordService<DebtRecordDto, DebtRecordInsert, Fields> {
  protected readonly recordsName = 'Debt records';
  protected fields: Fields;
  protected duplicateKey = ['date', 'original_amount', 'original_currency', 'debt_id', 'kind'] as const;
  protected searchColumns: (keyof DebtRecordDto)[] = ['description'];
  protected defaultSort = [
    { column: 'date', order: 'asc' },
    { column: 'id', order: 'asc' },
  ] as SortSpec<DebtRecordDto>[];

  constructor(
    repository: Repository<DebtRecordDto, DebtRecordInsert>,
    readRepository: ReadRepository<DebtRecordListRow>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    private readonly debts: DebtService,
    protected readonly accounts: AccountService,
    rates: RateService,
    currencies: CurrencyService,
    private readonly transact: Transact,
    now?: () => Date,
  ) {
    super(repository, readRepository, convertedRepository, rates, currencies, now);
    // The records of a debt go with it.
    debts.onDeleting((ids) => {
      const records = this.repository.export({ selection: { oneOf: [{ column: 'debt_id', values: ids }] }, sort: [] });
      if (records.length > 0) this.batchDelete(records.map((record) => record.id));
    });
    this.fields = fields(
      currencies.list({ size: ALL }).items.map((c) => c.code),
      accounts,
      this.now,
    );
  }

  /**
   * Makes a record of a transaction: an opening opens its debt first, in the same database transaction. Not listed
   * in `methods`: `TransactionLinkService` calls it.
   * @param values - the values of the record, with those of its transaction, and of an opening those of its debt.
   * @param transaction - what the record takes from its transaction.
   * @returns the record, or why it was not made: nothing is written then.
   */
  make(values: Record<string, unknown> & OpeningValues, transaction: RecordTransactionValues): Result<DebtRecordDto> {
    if (values.kind !== 'opening') {
      const issues = this.repaymentIssues(values.debt_id, transaction.moneyIn);
      if (issues.length > 0) return { ok: false, issues };
      return this.create(values as CreateInputOf<Fields>);
    }
    return inTransaction(this.transact, () => {
      const direction = (values.direction ?? (transaction.moneyIn ? 'borrowed' : 'lent')) as DebtDirection;
      const issues = this.openingIssues(direction, transaction.moneyIn);
      if (issues.length > 0) return { ok: false, issues };
      const name =
        (typeof values.name === 'string' && values.name.trim()) ||
        transaction.bankDescription?.trim() ||
        `${direction === 'lent' ? 'Lent' : 'Borrowed'} ${String(values.date)}`;
      const debt = this.debts.create({
        name,
        direction,
        currency: values.original_currency,
        amount: values.original_amount,
        to_repay: values.to_repay ?? undefined,
        start: values.date,
        deadline:
          values.deadline ??
          (typeof values.deadline_days === 'number' ? addDays(String(values.date), values.deadline_days) : null),
      });
      if (!debt.ok) return debt;
      return this.create({ ...values, debt_id: debt.data.id });
    });
  }

  /** What is left of the debt changed: `DebtService` tells it. */
  protected override afterWrite(rows: DebtRecordDto[]): void {
    super.afterWrite(rows);
    this.debts.written();
  }

  protected override afterDelete(rows: DebtRecordDto[]): void {
    super.afterDelete(rows);
    this.debts.written();
  }

  /**
   * Deletes a debt record. The delete of an opening deletes its debt, and is refused while the debt has a repayment.
   * @param id - the record.
   * @returns how many were deleted, or why the opening stays.
   */
  override delete(id: number): Result<DeleteResult> {
    const record = this.get(id);
    if (record?.kind !== 'opening') return super.delete(id);
    if (this.repository.find({ debt_id: record.debt_id, kind: 'repayment' }).length > 0)
      return { ok: false, issues: [{ message: errorHasRepayments }] };
    return inTransaction(this.transact, () => {
      const done = super.delete(id);
      if (done.ok) this.debts.removeOpened(record.debt_id);
      return done;
    });
  }

  /**
   * What names a debt record in the records of its transaction: the name of its debt.
   * @param id - the record.
   */
  labelOf(id: number): string {
    const record = this.get(id);
    return (record && this.debts.get(record.debt_id)?.name) ?? '';
  }

  /**
   * Why a repayment of a debt is refused: an unknown debt, one without an opening, a closed one, or money of the
   * sign that does not repay it.
   */
  private repaymentIssues(debtId: unknown, moneyIn: boolean): Issue[] {
    const debt = typeof debtId === 'number' ? this.debts.get(debtId) : undefined;
    const issue = (message: string): Issue[] => [{ field: 'debt_id', message }];
    if (!debt) return issue(typeof debtId === 'number' ? errorNotFound(debtId) : errorRequired('debt'));
    if (debt.opening_transaction_id === null) return issue(errorNoOpening);
    if (debt.status === 'closed') return issue(errorDebtClosed);
    if ((debt.direction === 'lent') !== moneyIn) return issue(errorRepaymentSign(debt.direction));
    return [];
  }

  /** Why an opening of a direction is not of the sign of its transaction. */
  private openingIssues(direction: DebtDirection, moneyIn: boolean): Issue[] {
    if (!debtDirections.includes(direction)) return [{ field: 'direction', message: 'Direction is required' }];
    if ((direction === 'borrowed') === moneyIn) return [];
    return [{ field: 'direction', message: errorOpeningSign(direction) }];
  }
}
