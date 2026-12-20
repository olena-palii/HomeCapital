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
import type { AccountService } from './accounts';
import type { CurrencyService } from './currencies';
import { FEE_COLUMNS, FeeLinks, feeRecordFields, linkOf } from './fee-links';
import type { FeeRecord, FeeRecordTable, LinkedFilter } from './fee-links';
import type { RateService } from './rates';
import { WithheldFeeService } from './withheld-fees';

const WITHHELD_BY_DEFAULT = true;

const fields = (
  currencyCodes: readonly string[],
  accounts: AccountService,
  institutions: InstitutionService,
  now: () => Date,
) =>
  ({
    ...refundFields(currencyCodes, now),
    transaction_id: transactionIdField(),
    type: new EnumField('type', commissionTypes).default('unknown'),
    investment: new BooleanField('investment').optional(),
    withheld: new BooleanField('withheld').default(WITHHELD_BY_DEFAULT),
    institution_id: institutionIdField('institution_id', institutions).nullable(),
    account_id: externalAccountField(accounts),
    external: new BooleanField('external').optional(),
    description: descriptionField(),
    ...feeRecordFields(),
  }) as const satisfies FieldsOf<CommissionDto>;

type ListOnlyFilters = {
  linked: LinkedFilter;
  refund: RefundFilter;
  amount_range: AmountRangeFilter;
  transaction: TransactionLinkFilter;
};

type Fields = ReturnType<typeof fields> & ListOnlyFilters;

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
  'account',
  'account_number',
  'external',
  'description',
] as const;

const INSTITUTION_KIND: Partial<Record<CommissionType, InstitutionKind>> = {
  atm: 'bank',
  banking: 'bank',
  broker: 'broker',
};

export const errorAccountInstitution = 'Institution must be the institution of the account';

export const errorRefundAccount = 'A refund of the commission is on an account that is not of a broker';

export const errorUnknownTypeInstitution = 'Institution is not allowed for an unknown type';

const FORM_SETS_INSTITUTION_BY = 'account_id';

const INVESTMENT_LINKS = ['dividend_id', 'investment_id'] as const;

const linksInvestment = (row: Record<string, unknown>) =>
  INVESTMENT_LINKS.some((column) => typeof row[column] === 'number');

const leftLinkedToInvestment = (row: CommissionDto) => linksInvestment(row) && (row.withheld || row.external);

const alwaysInvestment = (row: Record<string, unknown>) => row.type === 'broker' || linksInvestment(row);

const ALL_ROWS = Number.MAX_SAFE_INTEGER;

export type CommissionDto = InferSelectModel<typeof commissions>;
export type CommissionInsert = InferInsertModel<typeof commissions>;
export type CommissionField = keyof CommissionDto;
export type CommissionListRow = CommissionDto & ConvertedColumns;

type CommissionListOptions = Parameters<AccountRecordService<CommissionDto, CommissionInsert, Fields>['list']>[0];
type BaseList = ReturnType<AccountRecordService<CommissionDto, CommissionInsert, Fields>['list']>;
type CommissionInstitution = { institution_name?: string; institution_kind?: InstitutionKind };
type CommissionListResult = Omit<BaseList, 'items'> & {
  items: (BaseList['items'][number] & CommissionInstitution & { record: FeeRecord | null })[];
};

export class CommissionService extends WithheldFeeService<CommissionDto, CommissionInsert, Fields> {
  protected readonly recordsName = 'Commissions';
  protected override accountColumns = ['account', 'account_number'] as const;
  protected override accountNeedsName = true;
  protected fields: Fields;
  protected override refunds = {
    noun: 'commission',
    name: 'refund',
    mirrored: ['type', 'investment', 'withheld', 'institution_id', ...FEE_COLUMNS],
  };
  protected override linkedByOriginal = false;
  protected readonly links = new FeeLinks('commission');
  protected readonly withheldByDefault = WITHHELD_BY_DEFAULT;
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
  protected defaultSort = [
    { column: 'date', order: 'desc' },
    { column: 'transaction_sequence', order: 'desc' },
    { column: 'id', order: 'desc' },
  ] as SortSpec<CommissionDto>[];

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
      currencies.list({ size: ALL_ROWS }).items.map((c) => c.code),
      accounts,
      institutions,
      this.now,
    ) as Fields;
  }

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

  override options(column: string): string[] {
    if (column !== 'institution_id') return super.options(column);
    return this.repository
      .distinct(['institution_id'])
      .filter((row) => row.institution_id !== null)
      .map((row) => String(row.institution_id));
  }

  protected override toRepoSort(sortBy?: keyof CommissionDto, sortOrder?: 'asc' | 'desc'): SortSpec<CommissionDto>[] {
    return this.institutions.rankSort(super.toRepoSort(sortBy, sortOrder), 'institution_id', 'name');
  }

  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    return [...super.rowIssues(row), ...this.institutionIssues(row)];
  }

  private institutionIssues(row: Record<string, unknown>): Issue[] {
    const institution = this.institutions.find(row.institution_id);
    const type = (row.type ?? 'unknown') as CommissionType;
    const account = this.accountOf(row);
    if (account) {
      const otherThanAccountInstitution = institution && institution.id !== account.institution_id;
      if (otherThanAccountInstitution) return [{ field: 'institution_id', message: errorAccountInstitution }];
      const brokerOnNonBrokerAccount =
        type === 'broker' && this.institutions.find(account.institution_id)?.kind !== 'broker';
      if (!brokerOnNonBrokerAccount) return [];
      return [{ field: FORM_SETS_INSTITUTION_BY, message: errorInstitutionKind('Institution', 'broker') }];
    }
    if (!institution) return [];
    const kind = INSTITUTION_KIND[type];
    if (kind === undefined) return [{ field: 'institution_id', message: errorUnknownTypeInstitution }];
    if (institution.kind === kind) return [];
    return [{ field: 'institution_id', message: errorInstitutionKind('Institution', kind) }];
  }

  private refundAccountIssues(ids: number[], accountLeftWith: (refund: CommissionDto) => unknown): Issue[] {
    const originals = new Set(ids);
    const wrong = this.repository
      .export({ selection: { notNull: ['refund_of_id'] }, sort: [] })
      .filter((refund) => originals.has(refund.refund_of_id as number))
      .some((refund) => {
        const account = this.accountOf({ account_id: accountLeftWith(refund) });
        return account && this.institutions.find(account.institution_id)?.kind !== 'broker';
      });
    return wrong ? [{ field: 'type', message: errorRefundAccount }] : [];
  }

  hasInstitution(institutionId: number, types: CommissionType[]): boolean {
    return this.repository.find({ institution_id: institutionId }).some((row) => types.includes(row.type));
  }

  protected override completeRow(row: Record<string, unknown>): Record<string, unknown> {
    const account = this.accountOf(row);
    const withheld = super.completeRow(row);
    const complete = account ? { ...withheld, institution_id: account.institution_id } : withheld;
    return alwaysInvestment(complete) ? { ...complete, investment: true } : complete;
  }

  protected override linkWrite(link: { table: FeeRecordTable; id: number } | null): Record<string, unknown> {
    const values = super.linkWrite(link);
    return linksInvestment(values) ? { ...values, investment: true } : values;
  }

  protected override mirroredFor(refund: Record<string, unknown>): readonly string[] {
    const mirrored = super.mirroredFor(refund);
    const institutionOfOwnAccount = !(refund.account_id == null || refund.account_id === '');
    return institutionOfOwnAccount ? mirrored.filter((key) => key !== 'institution_id') : mirrored;
  }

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

  override create(input: Parameters<AccountRecordService<CommissionDto, CommissionInsert, Fields>['create']>[0]) {
    const { institution_id: institution, ...rest } = input;
    const sentWithoutInstitution = institution === null || institution === '';
    return super.create(sentWithoutInstitution ? rest : input);
  }

  override update(
    id: number,
    patch: Parameters<AccountRecordService<CommissionDto, CommissionInsert, Fields>['update']>[1],
  ) {
    const stored = this.get(id);
    const typeKeyTrimmed = (type: unknown) => this.matchKey('type', type);
    const broker = typeKeyTrimmed(patch.type ?? stored?.type) === typeKeyTrimmed('broker');
    const changes = this.withAccountInstitution(patch, stored);
    const parsed = this.parsePatch(patch);
    const writtenValues: Record<string, unknown> = parsed.ok ? parsed.data : {};
    const unlinksNotExternal =
      writtenValues.withheld === false &&
      linkOf(writtenValues) === null &&
      !(writtenValues.external ?? stored?.external);
    const linked = stored !== null && linksInvestment({ ...stored, ...writtenValues }) && !unlinksNotExternal;
    if (broker && stored && stored.type !== 'broker' && stored.refund_of_id === null) {
      const issues = this.refundAccountIssues([id], (refund) => refund.account_id);
      if (issues.length > 0) return { ok: false as const, issues };
    }
    return super.update(id, broker || linked ? { ...changes, investment: true } : changes);
  }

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
        const refundWithInstitutionOfOriginal = row.refund_of_id !== null && values.account_id == null;
        if (refundWithInstitutionOfOriginal) continue;
        const issues = this.institutionIssues(row.refund_of_id === null ? values : { ...values, type: row.type });
        if (issues.length > 0) return { ok: false as const, issues };
      }
    }
    if (sent.type === 'broker') {
      const selected = this.repository.export({ selection: this.toRepoSelection(selection), sort: [] });
      const ids = new Set(selected.map((row) => row.id));
      const accountLeftWith = (refund: CommissionDto) => {
        if (sent.account_id === undefined || !ids.has(refund.id)) return refund.account_id;
        const target = this.accountOf({ account_id: sent.account_id });
        const currency = (sent.original_currency as string | undefined) ?? refund.original_currency;
        const skippedForCurrency = accountCurrencyIssue(target?.currency ?? null, currency) !== undefined;
        return skippedForCurrency ? refund.account_id : sent.account_id;
      };
      const issues = this.refundAccountIssues(
        selected.filter((row) => row.refund_of_id === null && row.type !== 'broker').map((row) => row.id),
        accountLeftWith,
      );
      if (issues.length > 0) return { ok: false as const, issues };
    }
    return super.batchUpdate(selection, this.withAccountInstitution(patch));
  }

  protected override afterWrite(rows: CommissionDto[]): void {
    this.clearWrongInstitutions(rows);
    const unchecked = rows.filter((row) => !row.investment && (row.type === 'broker' || leftLinkedToInvestment(row)));
    if (unchecked.length > 0) {
      this.repository.update(
        unchecked.map((row) => row.id),
        { investment: true },
      );
    }
    super.afterWrite(rows);
  }

  private clearWrongInstitutions(rows: CommissionDto[]): void {
    const wrong = rows.filter((row) => {
      const keepsInstitutionOfAccount = row.account_id !== null;
      if (keepsInstitutionOfAccount) return false;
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
