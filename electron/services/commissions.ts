import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { commissionTypes } from '@db';
import type { CommissionType, InstitutionKind, commissions, ReadRepository, Repository, SortSpec } from '@db';
import {
  BooleanField,
  refundFields,
  transactionIdField,
  descriptionField,
  EnumField,
  TRANSACTION_DESCRIPTION,
} from './core';
import type {
  ConvertedColumns,
  ConvertedInsert,
  ConvertedRow,
  FieldsOf,
  Issue,
  RefundFilter,
  AmountRangeFilter,
  TransactionLinkFilter,
} from './core';
import { errorInstitutionKind, institutionIdField } from './institutions';
import type { InstitutionService } from './institutions';
import { accountCurrencyIssue, AccountRecordService, externalAccountField } from './record-accounts';
import type { AccountTypeFilter } from './record-accounts';
import type { AccountService } from './accounts';
import type { CurrencyService } from './currencies';
import { FEE_COLUMNS, FeeLinks, feeRecordFields, linkOf } from './fee-links';
import type { FeeRecord, FeeRecordTable, LinkedFilter } from './fee-links';
import type { RateService } from './rates';
import { WithheldFeeService } from './withheld-fees';

const fields = (
  currencyCodes: readonly string[],
  accounts: AccountService,
  institutions: InstitutionService,
  now: () => Date,
) =>
  ({
    // An amount below zero is a refund: money that came back.
    ...refundFields(currencyCodes, now),
    transaction_id: transactionIdField(),
    type: new EnumField('type', commissionTypes).default('unknown'),
    // Whether the commission was paid for investing; a `broker` commission always is. A blank value is false.
    investment: new BooleanField('investment').optional(),
    // A commission that does not say so was charged on a record: a fee for holding the account says it was not.
    withheld: new BooleanField('withheld').default(true),
    institution_id: institutionIdField('institution_id', institutions).nullable(),
    account_id: externalAccountField(accounts),
    // A commission that does not say so is not External.
    external: new BooleanField('external').optional(),
    description: descriptionField(),
    ...feeRecordFields(),
  }) as const satisfies FieldsOf<CommissionDto>;

/**
 * The fields and the `linked`, `refund`, and `amount_range` list filters, which are not fields of a commission: they
 * are only typed here, so the filter DTO of the list, export, and batch calls names them.
 */
type Fields = ReturnType<typeof fields> & { account_type: AccountTypeFilter } & {
  linked: LinkedFilter;
  refund: RefundFilter;
  amount_range: AmountRangeFilter;
  transaction: TransactionLinkFilter;
};

/** Columns `export` accepts; ids and system columns mean nothing outside this installation. */
const EXPORT_COLUMNS = [
  'date',
  'original_amount',
  'original_currency',
  'amount',
  'currency',
  'type',
  'investment',
  'withheld',
  'institution',
  'account_type',
  'account',
  'last_four',
  'external',
  'description',
] as const;

/** The kind of institution each type of commission takes; `unknown` takes none. */
const INSTITUTION_KIND: Partial<Record<CommissionType, InstitutionKind>> = {
  atm: 'bank',
  banking: 'bank',
  broker: 'broker',
};

/** Why a commission with an account takes no other institution. */
export const errorAccountInstitution = 'Institution must be the institution of the account';

/** Why a commission does not become a broker commission: its refund has its type, and is on another account. */
export const errorRefundAccount = 'A refund of the commission is on an account that is not of a broker';

/** Why a commission of type `unknown` has no institution. */
export const errorUnknownTypeInstitution = 'Institution is not allowed for an unknown type';

/** The records a commission is linked to that make it an investment. */
const INVESTMENT_LINKS = ['dividend_id', 'investment_id'] as const;

/**
 * Whether a commission is linked to a dividend or to an investment.
 * @param row - commission values.
 */
const linksInvestment = (row: Record<string, unknown>) =>
  INVESTMENT_LINKS.some((column) => typeof row[column] === 'number');

/**
 * Whether a commission is always an investment: a `broker` commission, and one linked to a dividend or to an
 * investment.
 * @param row - commission values.
 */
const isInvestment = (row: Record<string, unknown>) => row.type === 'broker' || linksInvestment(row);

/** Page size that lists every row of a small table. */
const ALL = Number.MAX_SAFE_INTEGER;

export type CommissionDto = InferSelectModel<typeof commissions>;
export type CommissionInsert = InferInsertModel<typeof commissions>;
export type CommissionField = keyof CommissionDto;
export type CommissionListRow = CommissionDto & ConvertedColumns;

type CommissionListOptions = Parameters<AccountRecordService<CommissionDto, CommissionInsert, Fields>['list']>[0];
type BaseList = ReturnType<AccountRecordService<CommissionDto, CommissionInsert, Fields>['list']>;
/** The institution of a listed commission; none without one. */
type CommissionInstitution = { institution_name?: string; institution_kind?: InstitutionKind };
/** The answer of `list`: a row with an institution has its name and kind, and every row the record it is charged on. */
type CommissionListResult = Omit<BaseList, 'items'> & {
  items: (BaseList['items'][number] & CommissionInstitution & { record: FeeRecord | null })[];
};

export class CommissionService extends WithheldFeeService<CommissionDto, CommissionInsert, Fields> {
  protected readonly recordsName = 'Commissions';
  /** A file names the account next to the institution of the record, by the name or the last four digits of the account. */
  protected override accountColumns = ['account_type', 'account', 'last_four'] as const;
  protected override accountNeedsName = true;
  // `linked` is only a filter, so the object does not hold it.
  protected fields: Fields;
  /** A refund is linked to the commission it gives back, and keeps these values equal to it. */
  protected override refunds = {
    noun: 'commission',
    name: 'refund',
    mirrored: ['type', 'investment', 'withheld', 'institution_id', ...FEE_COLUMNS],
  };
  // A fee that is not a refund has a link of its own: the record it was charged on.
  protected override linkedByOriginal = false;
  protected readonly links = new FeeLinks('commission');
  // A commission that does not say so was charged on a record.
  protected readonly withheldByDefault = true;
  /** Fields that make two commissions the same charge when importing. */
  protected duplicateKey = [
    'date',
    'original_amount',
    'original_currency',
    'type',
    'institution_id',
    'description',
  ] as const;
  protected searchColumns: CommissionField[] = ['date', 'original_amount', 'description'];
  protected get batchFields(): string[] {
    return [
      'date',
      'account_id',
      'external',
      'original_currency',
      'type',
      'investment',
      'withheld',
      'institution_id',
      'description',
    ];
  }
  protected exportColumns(): string[] {
    return [...EXPORT_COLUMNS, TRANSACTION_DESCRIPTION];
  }
  protected defaultSort: SortSpec<CommissionDto>[] = [
    { column: 'date', order: 'desc' },
    { column: 'id', order: 'desc' },
  ];

  constructor(
    repository: Repository<CommissionDto, CommissionInsert>,
    readRepository: ReadRepository<CommissionListRow>,
    convertedRepository: Repository<ConvertedRow, ConvertedInsert>,
    private readonly institutions: InstitutionService,
    protected readonly accounts: AccountService,
    rates: RateService,
    currencies: CurrencyService,
    now?: () => Date,
  ) {
    super(repository, readRepository, convertedRepository, rates, currencies, now);
    this.fields = fields(
      currencies.list({ size: ALL }).items.map((c) => c.code),
      accounts,
      institutions,
      this.now,
    ) as Fields;
  }

  /** Lists commissions; a row with an institution also has its name and kind, and every row its record. */
  override list(options: CommissionListOptions = {}): CommissionListResult {
    const result = super.list(options);
    const byId = new Map(this.institutions.choices().map((institution) => [institution.id, institution]));
    const items = this.links.withRecords(result.items).map((row) => {
      const institution = row.institution_id === null ? undefined : byId.get(row.institution_id);
      if (!institution) return row;
      return { ...row, institution_name: institution.name, institution_kind: institution.kind };
    });
    return { ...result, items };
  }

  /**
   * Distinct values of an option column over every commission; for `institution_id`, the ids of the institutions
   * the commissions point at, as text.
   * @param column - `institution_id`.
   * @returns the values, each once; empty for any other column.
   */
  override options(column: string): string[] {
    if (column !== 'institution_id') return super.options(column);
    return this.repository
      .distinct(['institution_id'])
      .filter((row) => row.institution_id !== null)
      .map((row) => String(row.institution_id));
  }

  /** Sorting by institution orders commissions by the name of the institution. */
  protected override toRepoSort(sortBy?: keyof CommissionDto, sortOrder?: 'asc' | 'desc'): SortSpec<CommissionDto>[] {
    return this.institutions.rankSort(super.toRepoSort(sortBy, sortOrder), 'institution_id', 'name');
  }

  /** The institution of a commission is of the kind its type needs. */
  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    return [...super.rowIssues(row), ...this.institutionIssues(row)];
  }

  /**
   * Checks the institution of a commission against its type.
   * @param row - parsed commission values; in import the institution is still its code or name.
   * @returns the issue when the institution is of another kind, or the type takes none.
   */
  private institutionIssues(row: Record<string, unknown>): Issue[] {
    const institution = this.institutions.find(row.institution_id);
    const type = (row.type ?? 'unknown') as CommissionType;
    const account = this.accountOf(row);
    if (account) {
      // The institution of a commission with an account is the one of the account, of any kind; only a broker
      // commission asks for an account of a broker.
      if (institution && institution.id !== account.institution_id)
        return [{ field: 'institution_id', message: errorAccountInstitution }];
      if (type !== 'broker' || this.institutions.find(account.institution_id)?.kind === 'broker') return [];
      // Under the account: a form sets the institution of a commission by its account only.
      return [{ field: 'account_id', message: errorInstitutionKind('Institution', 'broker') }];
    }
    if (!institution) return [];
    const kind = INSTITUTION_KIND[type];
    if (kind === undefined) return [{ field: 'institution_id', message: errorUnknownTypeInstitution }];
    if (institution.kind === kind) return [];
    return [{ field: 'institution_id', message: errorInstitutionKind('Institution', kind) }];
  }

  /**
   * Checks the refunds of commissions that become broker commissions: a linked refund has the type of its
   * commission, and a broker commission takes an account of a broker only.
   * @param ids - ids of the commissions that get the type.
   * @param accountOf - the account a refund is left with: its own, unless the same update changes it.
   * @returns the issue when a refund of one of them is on an account of another institution.
   */
  private refundAccountIssues(ids: number[], accountOf: (refund: CommissionDto) => unknown): Issue[] {
    const originals = new Set(ids);
    const wrong = this.repository
      .export({ selection: { notNull: ['refund_of_id'] }, sort: [] })
      .filter((refund) => originals.has(refund.refund_of_id as number))
      .some((refund) => {
        const account = this.accountOf({ account_id: accountOf(refund) });
        return account && this.institutions.find(account.institution_id)?.kind !== 'broker';
      });
    return wrong ? [{ field: 'type', message: errorRefundAccount }] : [];
  }

  /**
   * Whether any commission of these types points at an institution.
   * @param institutionId - id of the institution.
   * @param types - the commission types to look at.
   */
  hasInstitution(institutionId: number, types: CommissionType[]): boolean {
    return this.repository.find({ institution_id: institutionId }).some((row) => types.includes(row.type));
  }

  /**
   * A `broker` commission, and a commission linked to a dividend or to an investment, is always an investment.
   * @param row - parsed commission values.
   * @returns the row, with `investment` true for such a commission.
   */
  protected override completeRow(row: Record<string, unknown>): Record<string, unknown> {
    const account = this.accountOf(row);
    const withheld = super.completeRow(row);
    const complete = account ? { ...withheld, institution_id: account.institution_id } : withheld;
    return isInvestment(complete) ? { ...complete, investment: true } : complete;
  }

  /**
   * A link to a dividend or to an investment makes a commission an investment, in the same write as the link, so the
   * refunds that follow the link take the flag with it; unlinking leaves the flag as it is.
   * @param link - the table and the id of the record; null for no record.
   */
  protected override linkWrite(link: { table: FeeRecordTable; id: number } | null): Record<string, unknown> {
    const values = super.linkWrite(link);
    return linksInvestment(values) ? { ...values, investment: true } : values;
  }

  /**
   * The institution of a refund with an account is the one of its account, not the one of its original.
   */
  protected override mirroredFor(refund: Record<string, unknown>): readonly string[] {
    const mirrored = super.mirroredFor(refund);
    return refund.account_id == null || refund.account_id === ''
      ? mirrored
      : mirrored.filter((key) => key !== 'institution_id');
  }

  /**
   * The institution a change of the account gives a commission, when the change names none: the one of a new
   * account; none when the account is cleared and the type does not take the institution the commission is left with.
   * @param patch - partial commission values.
   * @param stored - the stored commission; none in a batch update, which clears a wrong institution after it.
   * @returns the patch, with the institution when the account decides it.
   */
  private withAccountInstitution<P extends Record<string, unknown>>(patch: P, stored?: CommissionDto | null): P {
    if (patch.institution_id !== undefined) return patch;
    if (typeof patch.account_id === 'number') {
      const account = this.accounts.get(patch.account_id);
      return account ? { ...patch, institution_id: account.institution_id } : patch;
    }
    const cleared = patch.account_id === null || patch.account_id === '';
    if (!cleared || !stored || stored.account_id === null) return patch;
    const type = typeof patch.type === 'string' ? patch.type.trim().toLowerCase() : stored.type;
    const institution = this.institutions.find(stored.institution_id);
    return institution && institution.kind !== INSTITUTION_KIND[type as CommissionType]
      ? { ...patch, institution_id: null }
      : patch;
  }

  /**
   * A commission without an institution may be sent with a `null` or blank one, as an edit sends it.
   * @param input - commission values.
   * @returns the stored commission, or the issues.
   */
  override create(input: Parameters<AccountRecordService<CommissionDto, CommissionInsert, Fields>['create']>[0]) {
    const { institution_id: institution, ...rest } = input;
    return super.create(institution === null || institution === '' ? rest : input);
  }

  /**
   * Keeps `investment` true when the commission is, or becomes, a broker commission, or is left linked to a dividend
   * or to an investment.
   * @param id - commission id.
   * @param patch - partial commission values.
   * @returns the updated commission, or the issues.
   */
  override update(
    id: number,
    patch: Parameters<AccountRecordService<CommissionDto, CommissionInsert, Fields>['update']>[1],
  ) {
    // Compared as the type field compares it: a type is taken with spaces around it.
    const stored = this.get(id);
    const broker = this.matchKey('type', patch.type ?? stored?.type) === this.matchKey('type', 'broker');
    const changes = this.withAccountInstitution(patch, stored);
    // Decided by the values the update writes: a key sent as undefined changes nothing.
    const parsed = this.parsePatch(patch);
    const values: Record<string, unknown> = parsed.ok ? parsed.data : {};
    // A patch that stops a commission being withheld and names no record unlinks it, unless it is External.
    const unlinks = values.withheld === false && linkOf(values) === null && !(values.external ?? stored?.external);
    const linked = stored !== null && linksInvestment({ ...stored, ...values }) && !unlinks;
    if (broker && stored && stored.type !== 'broker' && stored.refund_of_id === null) {
      const issues = this.refundAccountIssues([id], (refund) => refund.account_id);
      if (issues.length > 0) return { ok: false as const, issues };
    }
    return super.update(id, broker || linked ? { ...changes, investment: true } : changes);
  }

  /**
   * An institution set on many commissions is of the kind the type of each of them needs: the type of the patch, or
   * else its own.
   * @param selection - explicit id list, or filter DTO with optional `excludeIds`.
   * @param patch - partial commission values.
   * @returns the number of commissions updated, or the issues; nothing is changed when one commission cannot take
   * the institution. A linked refund without an account is not asked: its institution is the one of its original.
   */
  override batchUpdate(
    selection: Parameters<AccountRecordService<CommissionDto, CommissionInsert, Fields>['batchUpdate']>[0],
    patch: Parameters<AccountRecordService<CommissionDto, CommissionInsert, Fields>['batchUpdate']>[1],
  ) {
    const parsed = this.parsePatch(patch);
    const sent = parsed.ok ? parsed.data : {};
    if (sent.institution_id != null || sent.account_id !== undefined || sent.type !== undefined) {
      const selected = this.repository.export({ selection: this.toRepoSelection(selection), sort: [] });
      for (const row of selected) {
        const values = { type: row.type, account_id: row.account_id, ...sent };
        // A linked refund has the type of the commission it gives back, and without an account its institution:
        // only the account it is left with is checked.
        if (row.refund_of_id !== null && values.account_id == null) continue;
        const issues = this.institutionIssues(row.refund_of_id === null ? values : { ...values, type: row.type });
        if (issues.length > 0) return { ok: false as const, issues };
      }
    }
    if (sent.type === 'broker') {
      const selected = this.repository.export({ selection: this.toRepoSelection(selection), sort: [] });
      const ids = new Set(selected.map((row) => row.id));
      const issues = this.refundAccountIssues(
        selected.filter((row) => row.refund_of_id === null && row.type !== 'broker').map((row) => row.id),
        // A refund of the selection takes the account of the update, unless it is skipped for its currency.
        (refund) => {
          if (sent.account_id === undefined || !ids.has(refund.id)) return refund.account_id;
          const target = this.accountOf({ account_id: sent.account_id });
          const currency = (sent.original_currency as string | undefined) ?? refund.original_currency;
          return accountCurrencyIssue(target?.currency ?? null, currency) ? refund.account_id : sent.account_id;
        },
      );
      if (issues.length > 0) return { ok: false as const, issues };
    }
    return super.batchUpdate(selection, this.withAccountInstitution(patch));
  }

  /**
   * Sets `investment` back to true on the commissions a batch update left unchecked that are always an investment:
   * broker commissions, and those it leaves linked to a dividend or to an investment. One that stops being withheld
   * loses its record after this, and keeps its flag.
   * @param rows - the written rows.
   */
  protected override afterWrite(rows: CommissionDto[]): void {
    this.clearWrongInstitutions(rows);
    const unchecked = rows.filter(
      (row) => !row.investment && (row.type === 'broker' || (linksInvestment(row) && (row.withheld || row.external))),
    );
    if (unchecked.length > 0) {
      this.repository.update(
        unchecked.map((row) => row.id),
        { investment: true },
      );
    }
    super.afterWrite(rows);
  }

  /**
   * A batch update that changes the type leaves a commission with an institution of another kind: clears it.
   * @param rows - the written rows.
   */
  private clearWrongInstitutions(rows: CommissionDto[]): void {
    const wrong = rows.filter((row) => {
      // The institution of a commission with an account is the one of the account, of any kind.
      if (row.account_id !== null) return false;
      const institution = this.institutions.find(row.institution_id);
      return institution && institution.kind !== INSTITUTION_KIND[row.type];
    });
    if (wrong.length > 0) {
      this.repository.update(
        wrong.map((row) => row.id),
        { institution_id: null },
      );
    }
  }
}
