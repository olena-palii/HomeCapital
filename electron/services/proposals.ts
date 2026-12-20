import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type {
  ApprovalSource,
  ProposalLevel,
  ReadRepository,
  Repository,
  RuleAction,
  RuleTable,
  StoredRuleResult,
  TransactionStatus,
  openReviewsView,
  proposalCandidates,
  transactionProposalKindsView,
  transactionReviews,
  vacationFitsView,
} from '@db';
import { KEEP_KEY, proposalOf } from '@db';
import type { LinkTable, ProposalOption, ProposalOptions } from '@db';
import { addDays, errorNotFound, inTransaction } from './core';
import type { RateChange, Result, Transact } from './core';
import { numberKey } from './accounts';
import type { AccountService } from './accounts';
import type { ApprovalService, ApprovedMatches, UndoneAnswer } from './approvals';
import {
  dayNumber,
  debtsOf,
  equalKey,
  exactReach,
  isTrade,
  neighborGroup,
  ofTransfers,
  reaches,
  rowLine,
  seeks,
  targetsOf,
  touches,
  transferFinder,
} from './built-in-rules';
import type { BuiltInKind, BuiltInRule, BuiltInTransaction, LinkedKind, OwnAccounts, RateOf } from './built-in-rules';
import type { CurrencyService } from './currencies';
import type { DebtService } from './debts';
import type { ExpenseService } from './expenses';
import type { RateService } from './rates';
import { fits, reasonOf } from './rule-conditions';
import type { RuleTransaction } from './rule-conditions';
import type { RuleRecord, RuleRow, RuleService } from './rules';
import type { StatementService } from './statements';
import { errorApproveFirst, errorNotFit, errorNotFree } from './transaction-links';
import type { RecordMatch, TransactionLinkService } from './transaction-links';
import type { AutoApproval, TransactionDto, TransactionService } from './transactions';

type CandidateRow = InferSelectModel<typeof proposalCandidates>;
type CandidateInsert = InferInsertModel<typeof proposalCandidates>;
type KindRow = (typeof transactionProposalKindsView)['$inferSelect'];
type CountingOption = ProposalOption;

type ReviewRow = InferSelectModel<typeof transactionReviews>;

type BankBefore = { asked: number[]; open: Set<number>; keys: Map<number, string> };
type OpenReview = (typeof openReviewsView)['$inferSelect'];
type VacationReview = OpenReview & {
  rule_id: number;
  expense_id: number;
  category_id: number;
  result_category_id: number;
};

export type ReviewRepositories = {
  rows: Repository<ReviewRow, InferInsertModel<typeof transactionReviews>>;
  open: ReadRepository<OpenReview>;
  fits: ReadRepository<(typeof vacationFitsView)['$inferSelect']>;
};

export type MatchValues = Pick<
  StoredRuleResult,
  | 'category_id'
  | 'income_category_id'
  | 'tax_type'
  | 'tax_base'
  | 'commission_type'
  | 'transfer_type'
  | 'debt_direction'
  | 'debt_deadline_days'
>;

export type MatchTarget = {
  id: number;
  date: string;
  original_amount: number;
  original_currency: string;
  account_id: number;
  account: string;
  bank_description: string | null;
  status: TransactionStatus;
  record: { table: string; id: number } | null;
};

export type ProposalMatch = {
  key: string;
  action: RuleAction;
  table: RuleTable | null;
  label: string;
  level: 'sure' | 'suggestion' | 'choice';
  record: Record<string, unknown>;
  review?: 'result' | 'current';
  rules: { id: number; name: string; lines: string[] }[];
  linked?: LinkedKind;
  target?: MatchTarget;
};

export type BankChange = { at: number; changes: { field: string; before: unknown; after: unknown }[] };

export type Proposal = { label: string | null; level: ProposalLevel; matches: ProposalMatch[]; bank?: BankChange };

export type ProposalSelection = Parameters<TransactionService['ignore']>[0];

export type SharedProposal = { key: string; label: string };

export type BatchApproveResult = {
  approved: number;
  ignored: number;
  left: number;
  failed: number;
  approval_id: number | null;
};

export type RuleSave =
  | {
      saved: false;
      approves: number;
      ignores: number;
      reviews: number;
    }
  | {
      saved: true;
      rule: RuleRow;
      reviews: number;
      auto_approved: AutoApproval | null;
    };

export const errorChooseMatch = 'Choose one of the matches';

const LEFT_FOR_REVIEW = [errorNotFree, errorApproveFirst, errorNotFit];
export const errorNoProposal = 'The transaction has no proposal';

const RECORD_VALUES: Record<RuleTable, (values: MatchValues) => Record<string, unknown>> = {
  expenses: (values) => ({ category_id: values.category_id }),
  incomes: (values) => ({ category_id: values.income_category_id }),
  taxes: (values) => ({ type: values.tax_type, base: values.tax_base }),
  commissions: (values) => ({ type: values.commission_type }),
  dividends: () => ({}),
  transfers: (values) => ({ type: values.transfer_type }),
  investments: () => ({}),
  crypto_investments: () => ({}),
  debts: (values) => ({ kind: 'opening', direction: values.debt_direction, deadline_days: values.debt_deadline_days }),
};

const linkTableOf = (table: RuleTable): LinkTable => (table === 'debts' ? 'debt_records' : table);

const BUILT_IN_KEY_PREFIX = 'builtin|';
const RECORD_KEY_PART_COUNT = 8;

const recordKeyOf = (optionKey: string) => optionKey.split('|').slice(0, RECORD_KEY_PART_COUNT).join('|');

const currentKey = ({ table, values }: RecordMatch) =>
  [
    'create',
    table,
    values.category_id,
    values.income_category_id,
    values.tax_type,
    values.tax_base,
    values.commission_type,
    values.transfer_type,
  ]
    .map((value) => value ?? '')
    .join('|');

const debtLine = (option: CountingOption) =>
  option.level === 'sure' ? 'The rest of the debt' : 'A part of the rest of the debt, or close to it';

const rulesOf = (match: ProposalMatch) => match.rules.map(({ id, name }) => ({ id, name }));

const linksToTarget = (match: ProposalMatch) => match.linked !== undefined && match.linked !== 'transfer';

const operationsOf = (known: Map<number, ProposalMatch[]>) =>
  new Set([
    ...known.keys(),
    ...[...known.values()].flatMap(([match]) =>
      match.linked === 'transfer' && match.target?.status === 'pending' ? [match.target.id] : [],
    ),
  ]);

function countsOf(known: Map<number, ProposalMatch[]>): { approves: number; ignores: number } {
  const ignores = [...known.values()].filter(([match]) => match.action === 'ignore').length;
  return { approves: operationsOf(known).size - ignores, ignores };
}

const byMoment = (a: TransactionDto, b: TransactionDto) =>
  a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.id - b.id;

const makesTrades = (rule: RuleRecord) =>
  rule.results.some(({ table }) => table === 'investments' || table === 'crypto_investments');

const opensOfSign = (rule: RuleRecord, amount: number) =>
  rule.results.every(
    ({ table, debt_direction: direction }) => table !== 'debts' || (direction === 'borrowed' ? amount > 0 : amount < 0),
  );

const pairKey = (option: CountingOption) =>
  `${option.transaction_id}|${option.with_rule_id ?? option.rule_id}|${option.target_id}`;

const poolDays = (rule: RuleRecord) =>
  Math.max(rule.exact_days ?? 0, rule.close_days ?? 0) + (isTransferRule(rule) ? 1 : 0);

const findsTargets = (rule: RuleRecord): rule is RuleRecord & { kind: BuiltInKind } =>
  rule.kind !== 'custom' && rule.kind !== 'vacation' && rule.kind !== 'debt';

const isTransferRule = (rule: RuleRecord) => findsTargets(rule) && ofTransfers(rule.kind);

const TWO_PAIR_STEPS_A_TIME_PAIR_REACHES = 3;

const chainDays = (rule: RuleRecord) =>
  isTransferRule(rule) ? TWO_PAIR_STEPS_A_TIME_PAIR_REACHES * exactReach(rule) : 0;

const SIGN_SLOTS = 3;

const daySignKey = (day: number, sign: number) => day * SIGN_SLOTS + sign;

const TARGETED_ROWS_MAX = 2000;

const MATCH_GROUP = { rule: 0, vacationResult: 1, keep: 2 } as const;

class TransactionIndex {
  readonly byId = new Map<number, BuiltInTransaction>();
  private readonly byDateSign = new Map<number, BuiltInTransaction[]>();
  private readonly byDate = new Map<number, BuiltInTransaction[]>();
  private readonly byEqual = new Map<string, BuiltInTransaction[]>();
  private readonly byAccountDate = new Map<number, Map<number, BuiltInTransaction[]>>();
  private readonly byRow = new Map<string, BuiltInTransaction[]>();
  private readonly byFileRow = new Map<string, BuiltInTransaction[]>();

  constructor(rows: BuiltInTransaction[]) {
    const add = <K>(map: Map<K, BuiltInTransaction[]>, key: K, row: BuiltInTransaction) => {
      const list = map.get(key);
      if (list) list.push(row);
      else map.set(key, [row]);
    };
    for (const row of rows) {
      this.byId.set(row.id, row);
      const day = dayNumber(row.date);
      add(this.byDateSign, daySignKey(day, Math.sign(row.original_amount)), row);
      add(this.byDate, day, row);
      add(this.byEqual, equalKey(row), row);
      const own = this.byAccountDate.get(row.account_id) ?? new Map<number, BuiltInTransaction[]>();
      this.byAccountDate.set(row.account_id, own);
      add(own, day, row);
      for (const { statement_id, import_id, row: at } of row.rows)
        if (at !== null) {
          add(this.byRow, `${statement_id}|${at}`, row);
          add(this.byFileRow, `${import_id}|${at}`, row);
        }
    }
  }

  poolOf(rule: RuleRecord, transaction: BuiltInTransaction): BuiltInTransaction[] {
    const days = poolDays(rule);
    const out = new Set<BuiltInTransaction>(isTransferRule(rule) ? this.equalOf(transaction) : []);
    const other = -Math.sign(transaction.original_amount);
    const date = dayNumber(transaction.date);
    const ofTransfer = isTransferRule(rule);
    const account = this.byAccountDate.get(transaction.account_id);
    for (let day = date - days; day <= date + days; day++) {
      const found = ofTransfer ? this.byDateSign.get(daySignKey(day, other)) : account?.get(day);
      for (const row of found ?? []) out.add(row);
    }
    for (const row of this.rowsOf(rule, transaction)) out.add(row);
    return [...out];
  }

  rowsOf(rule: RuleRecord, transaction: BuiltInTransaction): BuiltInTransaction[] {
    if (isTransferRule(rule) || rule.kind === 'tax')
      return transaction.rows.flatMap(({ import_id, row }) => this.byFileRow.get(`${import_id}|${row}`) ?? []);
    if (rule.kind === 'commission')
      return transaction.rows.flatMap(({ statement_id, row }) => this.byRow.get(`${statement_id}|${row}`) ?? []);
    return [];
  }

  equalOf(transaction: BuiltInTransaction): BuiltInTransaction[] {
    return this.byEqual.get(equalKey(transaction)) ?? [];
  }

  rowOf(transaction: BuiltInTransaction): BuiltInTransaction[] {
    const out = new Set<BuiltInTransaction>();
    for (const { import_id, row } of transaction.rows)
      for (const each of this.byFileRow.get(`${import_id}|${row}`) ?? [])
        if (each.id !== transaction.id && Math.round(each.original_amount * 100) !== 0) out.add(each);
    return [...out];
  }

  around(date: string, days: number): BuiltInTransaction[] {
    const out: BuiltInTransaction[] = [];
    const at = dayNumber(date);
    for (let day = at - days; day <= at + days; day++) out.push(...(this.byDate.get(day) ?? []));
    return out;
  }
}

export class ProposalService {
  constructor(
    private readonly candidates: Repository<CandidateRow, CandidateInsert>,
    private readonly kinds: ReadRepository<KindRow>,
    private readonly options: ProposalOptions,
    private readonly transactionRows: ReadRepository<TransactionDto>,
    private readonly rules: RuleService,
    private readonly transactions: TransactionService,
    private readonly links: TransactionLinkService,
    private readonly statements: StatementService,
    private readonly rates: RateService,
    private readonly accounts: AccountService,
    private readonly currencies: CurrencyService,
    private readonly approvals: ApprovalService,
    private readonly reviews: ReviewRepositories,
    private readonly expenses: ExpenseService,
    private readonly debts: DebtService,
    private readonly transact: Transact,
  ) {
    transactions.onWritten((ids) =>
      transact(() => {
        const before = this.bankBefore(ids);
        this.refreshTransactions(ids);
        this.reviewBank(ids, before);
      }),
    );
    transactions.onDeleting((ids) => transact(() => this.refreshDeleting(ids)));
    transactions.onChanged((changes) => {
      for (const { before, after } of changes)
        if (before.original_amount !== after.original_amount)
          this.amountChangesOfImport.set(after.id, { before: before.original_amount, after: after.original_amount });
    });
    rules.onWritten((ids, before) => transact(() => this.refreshReviewing(ids, before)));
    rates.onRatesChanged((changes) => transact(() => this.refreshRates(changes)));
    links.onCreated((id) => this.endReviewsAsUserChoseRecord(id));
    approvals.setReopening((answers, bank) => this.reopen(answers, bank));
    accounts.onWritten(() => transact(() => this.refreshAccounts()));
    debts.onWritten(() => transact(() => this.refreshDebtRests()));
    transactions.setProposalKinds((kinds) => this.withKinds(kinds));
    transactions.setImportApprover((created) => this.approveImported(created));
    transactions.setReviewCounter(() => {
      const opened = this.bankReviewsOpenedSinceCounted;
      this.bankReviewsOpenedSinceCounted = 0;
      return opened;
    });
  }

  private endReviewsAsUserChoseRecord(transactionId: number): void {
    this.reviews.rows.delete({ filter: { transaction_id: transactionId } });
  }

  private refreshDebtRests(): void {
    this.refreshRules([this.rules.builtIn('debt').id]);
  }

  private withKinds(kinds: string[]): number[] {
    const rows = this.kinds.export({ selection: { oneOf: [{ column: 'kind', values: kinds }] }, sort: [] });
    return [...new Set(rows.map((row) => row.transaction_id))];
  }

  of(transactionId: number): Result<Proposal | null> {
    if (this.transactionRows.find({ id: transactionId }).length === 0)
      return { ok: false, issues: [{ message: errorNotFound(transactionId) }] };
    if (!this.hasProposal(transactionId)) return { ok: true, data: null };
    const options = this.optionsOf([transactionId]);
    const bank = this.bankChangeOf(transactionId);
    const own = bank ? { bank } : {};
    if (options.length === 0) return { ok: true, data: { label: null, level: 'unmatched', matches: [], ...own } };
    const matches = this.matchesFrom(options).get(transactionId) ?? [];
    const { label, level } = proposalOf(options);
    return { ok: true, data: { label, level, matches, ...own } };
  }

  private bankChangeOf(transactionId: number): BankChange | undefined {
    if (!this.openReviewsOf([transactionId]).some((review) => review.reason === 'bank')) return undefined;
    const [last] = this.transactions.history(transactionId);
    return last ? { at: last.imported_at, changes: last.changes } : undefined;
  }

  private hasProposal(transactionId: number): boolean {
    const status = this.transactions.statusOf(transactionId);
    return (status?.status === 'pending' && status.records === 0) || this.isReviewed(transactionId);
  }

  private isReviewed(transactionId: number): boolean {
    return this.reviews.open.find({ transaction_id: transactionId }).length > 0;
  }

  approve(
    transactionId: number,
    key?: string,
  ): Result<{ status: TransactionStatus; approved: number; approval_id: number | null }> {
    if (this.transactionRows.find({ id: transactionId }).length === 0)
      return { ok: false, issues: [{ message: errorNotFound(transactionId) }] };
    const matches = this.hasProposal(transactionId) ? (this.matchesOf([transactionId]).get(transactionId) ?? []) : [];
    if (matches.length === 0) return { ok: false, issues: [{ message: errorNoProposal }] };
    const chosen =
      key === undefined ? (matches.length === 1 ? matches[0] : undefined) : matches.find((match) => match.key === key);
    if (!chosen) return { ok: false, issues: [{ message: errorChooseMatch }] };
    const approved: ApprovedMatches = new Map();
    let approvalId: number | null = null;
    const done = inTransaction(this.transact, () => {
      const applied = this.applyMatch(transactionId, chosen, approved, new Map());
      const wasIgnored = !approved.has(transactionId);
      if (applied.ok)
        approvalId = this.approvals.record(
          wasIgnored ? new Map([...approved, [transactionId, { rules: rulesOf(chosen) }]]) : approved,
          'manual',
        );
      return applied;
    });
    if (!done.ok) return done;
    return {
      ok: true,
      data: {
        status: this.transactions.statusOf(transactionId)?.status ?? 'pending',
        approved: approved.size,
        approval_id: approvalId,
      },
    };
  }

  shared(selection: ProposalSelection): SharedProposal[] {
    const ids = [...new Set(this.transactions.selectedIds(selection))];
    const byKey = new Map<string, { label: string; transactions: Set<number> }>();
    for (const { key, label, target_id, transaction_id } of this.optionsOf(ids)) {
      const ownToOneTransaction = target_id !== null || key.startsWith(KEEP_KEY);
      if (ownToOneTransaction) continue;
      const same = byKey.get(key);
      if (same) same.transactions.add(transaction_id);
      else byKey.set(key, { label, transactions: new Set([transaction_id]) });
    }
    const shared = [...byKey]
      .filter(([, { transactions }]) => transactions.size === ids.length)
      .map(([key, { label }]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
    const everyHasProposal = (): boolean => {
      const reviewed = new Set(this.openReviewsOf(ids).map((review) => review.transaction_id));
      return this.transactions
        .statusesOf(ids)
        .every(({ id, status, records }) => (status === 'pending' && records === 0) || reviewed.has(id));
    };
    return shared.length > 0 && everyHasProposal() ? shared : [];
  }

  batchApprove(selection: ProposalSelection, key?: string): Result<BatchApproveResult> {
    return this.transact(() => this.approveSelected(selection, key));
  }

  private approveSelected(selection: ProposalSelection, key?: string): Result<BatchApproveResult> {
    const ids = this.transactions.selectedIds(selection);
    const [currency] = this.currencies.defaultCodes();
    const rows = ids.length > 0 ? this.transactions.list({ id: ids, currency, size: ids.length }).items : [];
    const approvable = rows.filter((row) =>
      key === undefined ? row.proposal?.level === 'sure' : row.proposal !== null,
    );
    const approvableIds = approvable.map((row) => row.id);
    const known =
      key === undefined ? this.matchesOf(approvableIds) : this.matchesFrom(this.keyedOptions(approvableIds, key));
    const chosen = approvable.filter((row) => key === undefined || known.has(row.id)).sort(byMoment);
    const targets = this.pendingTargets(known);
    const targetRows =
      targets.length > 0 ? this.transactions.list({ id: targets, currency, size: targets.length }).items : [];
    const sureTargets = targetRows.filter((row) => row.proposal?.level === 'sure').map((row) => row.id);
    for (const [id, matches] of this.matchesOf(sureTargets)) known.set(id, matches);
    const counts = this.approveEach(
      chosen.map((row) => row.id),
      known,
      'manual',
    );
    return { ok: true, data: { ...counts, left: ids.length - chosen.length + counts.left } };
  }

  private approveImported(created: number[]): AutoApproval | null {
    const permitted = this.permittedRules();
    return permitted.size === 0 ? null : this.approveAllowed(this.withWaiting(this.allowedMatches(created, permitted)));
  }

  saveRule(
    id: number | null,
    values: Parameters<RuleService['update']>[1],
    { confirmed = false }: { confirmed?: boolean } = {},
  ): Result<RuleSave> {
    let unconfirmedCounts: RuleSave | null = null;
    const rollBackUnconfirmedSave: Result<RuleSave> = { ok: false, issues: [] };
    const done = inTransaction(this.transact, (): Result<RuleSave> => {
      this.reviewsOpenedByRuleWrite = 0;
      const stored = id === null ? this.rules.create(values) : this.rules.update(id, values);
      if (!stored.ok) return stored;
      const rule = stored.data;
      const reviews = this.reviewsOpenedByRuleWrite;
      const allowed = this.allowedOf(rule);
      if (!confirmed && (allowed.size > 0 || reviews > 0)) {
        unconfirmedCounts = { saved: false, ...countsOf(allowed), reviews };
        return rollBackUnconfirmedSave;
      }
      if (allowed.size === 0) return { ok: true, data: { saved: true, rule, reviews, auto_approved: null } };
      const approved = this.approveAllowed(allowed);
      return {
        ok: true,
        data: { saved: true, rule: this.rules.get(rule.id) ?? rule, reviews, auto_approved: approved },
      };
    });
    return unconfirmedCounts ? { ok: true, data: unconfirmedCounts } : done;
  }

  private permittedRules(): Set<number> {
    return new Set(
      this.rules
        .all()
        .filter((rule) => rule.enabled && rule.auto_approve)
        .map((rule) => rule.id),
    );
  }

  private allowedOf(rule: RuleRow): Map<number, ProposalMatch[]> {
    if (!rule.enabled || !rule.auto_approve) return new Map();
    const ids = this.candidates
      .export({ selection: { oneOf: [{ column: 'rule_id', values: [rule.id] }] }, sort: [] })
      .map((row) => row.transaction_id);
    const pendingWithoutRecords = this.transactions
      .statusesOf([...new Set(ids)])
      .filter(({ status, records }) => status === 'pending' && records === 0)
      .map((row) => row.id);
    const own = this.allowedMatches(pendingWithoutRecords, new Set([rule.id]));
    const left = new Set(this.pendingTargets(own).filter((id) => !operationsOf(own).has(id)));
    return this.withWaiting(
      new Map([...own].filter(([, [match]]) => !linksToTarget(match) || !left.has(match.target?.id ?? 0))),
    );
  }

  private approveAllowed(known: Map<number, ProposalMatch[]>): AutoApproval | null {
    if (known.size === 0) return null;
    const chosen = this.transactionRows.export({ selection: [...known.keys()], sort: [] }).sort(byMoment);
    const links = new Set([...known].filter(([, [match]]) => linksToTarget(match)).map(([id]) => id));
    const read = new Map([...known, ...this.pendingTargets(known).map((id): [number, ProposalMatch[]] => [id, []])]);
    const linkingToTargetLast = [
      ...chosen.filter((row) => !links.has(row.id)),
      ...chosen.filter((row) => links.has(row.id)),
    ].map((row) => row.id);
    const { approved, ignored, failed, approval_id } = this.approveEach(linkingToTargetLast, read, 'auto');
    return approved + ignored + failed > 0 ? { approved, ignored, failed, approval_id } : null;
  }

  private allowedMatches(ids: number[], permitted: Set<number>): Map<number, ProposalMatch[]> {
    const byTransaction = new Map<number, CountingOption[]>();
    for (const option of this.optionsOf(ids)) {
      const own = byTransaction.get(option.transaction_id);
      if (own) own.push(option);
      else byTransaction.set(option.transaction_id, [option]);
    }
    const allowed = [...byTransaction.values()].filter(
      (own) =>
        proposalOf(own).level === 'sure' &&
        own.some((option) => option.options === 1 && option.level === 'sure' && permitted.has(option.rule_id)),
    );
    return this.matchesFrom(allowed.flat());
  }

  private withWaiting(known: Map<number, ProposalMatch[]>): Map<number, ProposalMatch[]> {
    if (known.size === 0) return known;
    const operations = operationsOf(known);
    const waiting = this.candidates
      .export({ selection: { oneOf: [{ column: 'target_transaction_id', values: [...operations] }] }, sort: [] })
      .map((row) => row.transaction_id)
      .filter((id) => !operations.has(id));
    const allowed = this.allowedMatches([...new Set(waiting)], this.permittedRules());
    return new Map([
      ...known,
      ...[...allowed].filter(([, [match]]) => linksToTarget(match) && match.target && operations.has(match.target.id)),
    ]);
  }

  private pendingTargets(known: Map<number, ProposalMatch[]>): number[] {
    return [...known.values()].flatMap((matches) =>
      matches.flatMap((match) =>
        match.target && linksToTarget(match) && match.target.status === 'pending' && !known.has(match.target.id)
          ? [match.target.id]
          : [],
      ),
    );
  }

  private approveEach(
    chosen: number[],
    known: Map<number, ProposalMatch[]>,
    source: ApprovalSource,
  ): BatchApproveResult {
    const counts: BatchApproveResult = { approved: 0, ignored: 0, left: 0, failed: 0, approval_id: null };
    const approved: ApprovedMatches = new Map();
    const ignored: ApprovedMatches = new Map();
    for (const id of chosen) {
      const approvedAsSideOrTargetOfAnother = approved.has(id);
      if (approvedAsSideOrTargetOfAnother) continue;
      const [match] = known.get(id) ?? [];
      if (!match) {
        counts.failed += 1;
        continue;
      }
      const own: ApprovedMatches = new Map();
      const done = inTransaction(this.transact, () => this.applyMatch(id, match, own, known, approved));
      if (done.ok) {
        if (match.action === 'ignore') {
          const answeredBankReviewWithWhatItReplaced = own.get(id);
          ignored.set(id, answeredBankReviewWithWhatItReplaced ?? { rules: rulesOf(match) });
          own.delete(id);
        }
        for (const [each, done] of own) approved.set(each, done);
      } else if (done.issues.some((issue) => LEFT_FOR_REVIEW.includes(issue.message))) counts.left += 1;
      else counts.failed += 1;
    }
    counts.approved = approved.size;
    counts.ignored = ignored.size;
    counts.approval_id = this.approvals.record(new Map([...approved, ...ignored]), source);
    return counts;
  }

  private applyMatch(
    transactionId: number,
    match: ProposalMatch,
    approved: ApprovedMatches,
    known: Map<number, ProposalMatch[]>,
    earlier: ApprovedMatches = new Map(),
  ): Result<unknown> {
    if (match.review) return this.answer(transactionId, match, approved);
    if (this.bankRowsOf([transactionId]).length > 0)
      return this.replace(transactionId, match, approved, known, earlier);
    const target = match.target;
    if (!target || !match.linked) {
      const done = this.apply(transactionId, match);
      if (done.ok && match.action !== 'ignore') approved.set(transactionId, { rules: rulesOf(match) });
      return done;
    }
    const pending = target.status === 'pending' && !earlier.has(target.id) && !approved.has(target.id);
    if (match.linked !== 'transfer' && pending) {
      const own = known.get(target.id) ?? this.sureMatchesOf(target.id);
      if (own.length !== 1 || own[0].level !== 'sure') return { ok: false, issues: [{ message: errorApproveFirst }] };
      const first = this.applyMatch(target.id, own[0], approved, known, earlier);
      if (!first.ok) return first;
    }
    const values = match.linked === 'transfer' ? {} : match.record;
    const { linked } = match;
    const link = () => this.links.createLinked(transactionId, linked, target.id, values);
    const completesApprovedTransfer = linked === 'transfer' && !pending;
    const done = completesApprovedTransfer ? this.approvals.keeping([target.id], link) : link();
    if (!done.ok) return done;
    approved.set(transactionId, { rules: rulesOf(match) });
    if (match.linked === 'transfer' && pending) approved.set(target.id, { rules: rulesOf(match) });
    return done;
  }

  private replace(
    transactionId: number,
    match: ProposalMatch,
    approved: ApprovedMatches,
    known: Map<number, ProposalMatch[]>,
    earlier: ApprovedMatches,
  ): Result<unknown> {
    const replaced = this.approvals.takeBack(transactionId);
    this.reviews.rows.delete({ filter: { transaction_id: transactionId } });
    const done = this.applyMatch(transactionId, match, approved, known, earlier);
    if (done.ok) approved.set(transactionId, { rules: rulesOf(match), replaced });
    return done;
  }

  private answer(transactionId: number, match: ProposalMatch, approved: ApprovedMatches): Result<unknown> {
    if (match.key.startsWith(KEEP_KEY)) {
      this.reviews.rows.delete({ filter: { transaction_id: transactionId } });
      approved.set(transactionId, { rules: [], kept: true });
      return { ok: true, data: null };
    }
    const [review] = this.vacationReviewsOf([transactionId]);
    if (!review) return { ok: false, issues: [{ message: errorNoProposal }] };
    const category = match.record.category_id as number;
    if (category !== review.category_id) {
      const done = this.approvals.keeping([transactionId], () =>
        this.expenses.update(review.expense_id, { category_id: category }),
      );
      if (!done.ok) return done;
    }
    this.reviews.rows.delete({ filter: { transaction_id: transactionId } });
    approved.set(transactionId, { rules: rulesOf(match), previous_category_id: review.category_id });
    return { ok: true, data: null };
  }

  private reopen(answers: UndoneAnswer[], bank: number[]): void {
    for (const { expense_id, category_id } of answers)
      if (this.expenses.get(expense_id)?.category_id !== category_id)
        this.unwrapOrThrow(this.expenses.update(expense_id, { category_id }));
    this.reviews.rows.insert(answers.map(({ transaction_id }) => ({ transaction_id })));
    this.reviews.rows.insertNew(bank.map((transaction_id) => ({ transaction_id, reason: 'bank' as const })));
  }

  private sureMatchesOf(transactionId: number): ProposalMatch[] {
    const proposal = this.of(transactionId);
    return proposal.ok && proposal.data?.level === 'sure' ? proposal.data.matches : [];
  }

  private matchesOf(ids: number[]): Map<number, ProposalMatch[]> {
    return this.matchesFrom(this.optionsOf(ids));
  }

  private optionsOf(ids: number[]): CountingOption[] {
    if (ids.length === 0) return [];
    return this.options.of(ids);
  }

  private keyedOptions(ids: number[], key: string): CountingOption[] {
    return this.optionsOf(ids).filter((option) => option.key === key && option.target_id === null);
  }

  private matchesFrom(options: CountingOption[]): Map<number, ProposalMatch[]> {
    const out = new Map<number, ProposalMatch[]>();
    if (options.length === 0) return out;
    const ruleIds = [...new Set(options.flatMap((option) => [option.rule_id, option.with_rule_id ?? []].flat()))];
    const rules = new Map(this.rules.all(ruleIds).map((rule) => [rule.id, rule]));
    const names = this.rules.names();
    const targets = this.targetsOf(options);
    const candidates = this.rowCandidates(options);
    const reasons = this.reasonLines(options, rules, candidates);
    const ownOptionOfVacationsInReview = (option: CountingOption) => rules.get(option.rule_id)?.kind === 'vacation';
    const reviewOf = (option: CountingOption): ProposalMatch['review'] =>
      option.key.startsWith(KEEP_KEY)
        ? 'current'
        : ownOptionOfVacationsInReview(option)
          ? option.position < 0
            ? 'result'
            : 'current'
          : undefined;
    const groupOf = (option: CountingOption) =>
      option.key.startsWith(KEEP_KEY)
        ? MATCH_GROUP.keep
        : ownOptionOfVacationsInReview(option)
          ? MATCH_GROUP.vacationResult
          : MATCH_GROUP.rule;
    const reviewed = options.filter((option) => reviewOf(option)).map((option) => option.transaction_id);
    const reviews = new Map(this.vacationReviewsOf(reviewed).map((review) => [review.transaction_id, review]));
    const byTransaction = new Map<number, CountingOption[]>();
    for (const option of options) {
      const own = byTransaction.get(option.transaction_id);
      if (own) own.push(option);
      else byTransaction.set(option.transaction_id, [option]);
    }
    for (const [id, own] of byTransaction) {
      const nameOf = (option: CountingOption) => rules.get(option.rule_id)?.name ?? '';
      const writtenOrderOf = (option: CountingOption) => candidates.get(pairKey(option));
      const byTarget = (a: CountingOption, b: CountingOption) => {
        const [one, two] = [writtenOrderOf(a), writtenOrderOf(b)];
        return one !== undefined && two !== undefined ? one - two : (a.target_id ?? 0) - (b.target_id ?? 0);
      };
      const keysGivenByRules = new Set(
        own.filter((option) => groupOf(option) === MATCH_GROUP.rule).map((option) => option.key),
      );
      const sorted = own
        .filter((option) => groupOf(option) !== MATCH_GROUP.vacationResult || !keysGivenByRules.has(option.key))
        .sort(
          (a, b) =>
            groupOf(a) - groupOf(b) || nameOf(a).localeCompare(nameOf(b)) || a.position - b.position || byTarget(a, b),
        );
      const byKey = new Map<string, CountingOption[]>();
      for (const option of sorted) {
        const same = byKey.get(option.key);
        if (same) same.push(option);
        else byKey.set(option.key, [option]);
      }
      const matches = [...byKey.values()].map((same): ProposalMatch => {
        const [first] = same;
        const single = same.filter((option) => option.options === 1);
        const custom = rules.get(first.rule_id);
        const builtIn = rules.get(first.with_rule_id ?? first.rule_id);
        const result =
          builtIn?.kind === 'vacation'
            ? builtIn.results[0]
            : custom?.kind === 'custom'
              ? custom.results[first.position]
              : undefined;
        const kind = builtIn && findsTargets(builtIn) && first.target_id !== null ? builtIn.kind : undefined;
        const cashLinksAsTransfer = kind === 'cash';
        const linked = cashLinksAsTransfer ? 'transfer' : kind;
        const review = reviewOf(first);
        const keep = first.key.startsWith(KEEP_KEY);
        const asked = reviews.get(id);
        const category = review === 'current' ? asked?.category_id : asked?.result_category_id;
        return {
          key: first.key,
          action: first.action,
          table: first.table,
          label: first.label,
          level: single.some((option) => option.level === 'sure')
            ? 'sure'
            : single.length > 0
              ? 'suggestion'
              : 'choice',
          record: keep
            ? {}
            : review
              ? { category_id: category }
              : first.target_debt_id !== null
                ? { kind: 'repayment', debt_id: first.target_debt_id }
                : result
                  ? this.recordOf(result)
                  : {},
          ...(review ? { review } : {}),
          rules: same.flatMap((option) => {
            const rule = rules.get(option.rule_id);
            if (!rule || review === 'current') return [];
            const lines = rule.conditions.map((condition) => reasonOf(condition, names));
            const reason = option.target_debt_id !== null ? debtLine(option) : (reasons.get(pairKey(option)) ?? '');
            if (rule.kind !== 'custom')
              return [{ id: rule.id, name: `Built-in: ${rule.name}`, lines: review ? lines : [reason, ...lines] }];
            const own = { id: rule.id, name: rule.name, lines };
            const taken = option.with_rule_id === null ? undefined : rules.get(option.with_rule_id);
            if (!taken) return [own];
            const takenLines = taken.conditions.map((condition) => reasonOf(condition, names));
            const vacationsHasNoTargetToSay = taken.kind === 'vacation';
            const said = vacationsHasNoTargetToSay ? takenLines : [reason, ...takenLines];
            return [own, { id: taken.id, name: `Built-in: ${taken.name}`, lines: said }];
          }),
          ...(linked ? { linked } : {}),
          ...(first.target_id !== null && targets.has(first.target_id) ? { target: targets.get(first.target_id) } : {}),
        };
      });
      out.set(id, matches);
    }
    return out;
  }

  private vacationReviewsOf(transactionIds: number[]): VacationReview[] {
    return this.openReviewsOf(transactionIds).filter(
      (review): review is VacationReview => review.reason === 'vacation',
    );
  }

  private openReviewsOf(transactionIds: number[]): OpenReview[] {
    if (transactionIds.length === 0) return [];
    return this.reviews.open.export({
      selection: { oneOf: [{ column: 'transaction_id', values: [...new Set(transactionIds)] }] },
      sort: [],
    });
  }

  private targetsOf(options: CountingOption[]): Map<number, MatchTarget> {
    const ids = [...new Set(options.flatMap((option) => (option.target_id === null ? [] : [option.target_id])))];
    if (ids.length === 0) return new Map();
    const accounts = new Map(this.accounts.choices().map((account) => [account.id, account.label]));
    const records = this.links.oneRecords(ids);
    return new Map(
      this.transactionRows.export({ selection: ids, sort: [] }).map((row): [number, MatchTarget] => {
        const { status = 'pending' as const, record = null } = records.get(row.id) ?? {};
        return [
          row.id,
          {
            id: row.id,
            date: row.date,
            original_amount: row.original_amount,
            original_currency: row.original_currency,
            account_id: row.account_id,
            account: accounts.get(row.account_id) ?? '',
            bank_description: row.bank_description,
            status,
            record,
          },
        ];
      }),
    );
  }

  private rowCandidates(options: CountingOption[]): Map<string, number> {
    const withTarget = options.filter((option) => option.target_id !== null);
    if (withTarget.length === 0) return new Map();
    const rows = this.candidates.export({
      selection: {
        oneOf: [
          { column: 'transaction_id', values: [...new Set(withTarget.map((option) => option.transaction_id))] },
          {
            column: 'rule_id',
            values: [...new Set(withTarget.map((option) => option.with_rule_id ?? option.rule_id))],
          },
        ],
      },
      sort: [],
    });
    return new Map(
      rows.flatMap((row): [string, number][] =>
        row.same_row ? [[`${row.transaction_id}|${row.rule_id}|${row.target_transaction_id}`, row.id]] : [],
      ),
    );
  }

  private reasonLines(
    options: CountingOption[],
    rules: Map<number, RuleRecord>,
    byRow: Map<string, number>,
  ): Map<string, string> {
    const withTarget = options.filter((option) => option.target_id !== null);
    if (withTarget.length === 0) return new Map();
    const ids = [...new Set(withTarget.flatMap((option) => [option.transaction_id, option.target_id as number]))];
    const rows = new Map(
      this.builtInRows(this.transactionRows.export({ selection: ids, sort: [] })).map((row) => [row.id, row]),
    );
    const rate = this.cachedRateOf();
    const accounts = this.ownAccounts();
    const out = new Map<string, string>();
    const withoutRows = (row: BuiltInTransaction): BuiltInTransaction => ({ ...row, rows: [] });
    const allTargetsByTransactionRule = new Map<string, BuiltInTransaction[]>();
    for (const option of withTarget) {
      const key = `${option.transaction_id}|${option.with_rule_id ?? option.rule_id}`;
      const target = rows.get(option.target_id as number);
      if (target) allTargetsByTransactionRule.set(key, [...(allTargetsByTransactionRule.get(key) ?? []), target]);
    }
    for (const option of withTarget) {
      const rule = rules.get(option.with_rule_id ?? option.rule_id);
      const [transaction, target] = [rows.get(option.transaction_id), rows.get(option.target_id as number)];
      if (!rule || !findsTargets(rule) || !transaction || !target) continue;
      const key = pairKey(option);
      const sideOfFileRowReadAlone = isTransferRule(rule) && byRow.has(key);
      if (sideOfFileRowReadAlone) {
        out.set(key, rowLine(transaction, target, rate));
        continue;
      }
      const all = [
        transaction,
        ...(allTargetsByTransactionRule.get(`${option.transaction_id}|${rule.id}`) ?? [target]),
      ];
      const [subject, ...others] = isTransferRule(rule) ? all.map(withoutRows) : all;
      const found = targetsOf(this.builtInRule(rule), subject, [subject, ...others], rate, accounts).find(
        (each) => each.target === target.id,
      );
      out.set(key, found?.line ?? '');
    }
    return out;
  }

  private apply(transactionId: number, match: ProposalMatch): Result<unknown> {
    if (match.action === 'ignore' || match.table === null) {
      const { ignored } = this.unwrapOrThrow(this.transactions.ignore([transactionId]));
      return ignored > 0 ? { ok: true, data: null } : { ok: false, issues: [{ message: errorNoProposal }] };
    }
    const table = linkTableOf(match.table);
    const defaults = this.links.defaults(transactionId, table);
    if (!defaults.ok) return defaults;
    return this.links.create(transactionId, table, { ...defaults.data, ...match.record });
  }

  private recordOf(result: StoredRuleResult): Record<string, unknown> {
    return result.action === 'ignore' || result.table === null ? {} : RECORD_VALUES[result.table](result);
  }

  private unwrapOrThrow<T>(result: Result<T>): T {
    if (!result.ok) throw new Error(result.issues.map((issue) => issue.message).join('; '));
    return result.data;
  }

  private subjects(rows: TransactionDto[]): (RuleTransaction & { id: number })[] {
    const institutions = new Map(this.accounts.choices().map((account) => [account.id, account.institution_id]));
    return rows.map((row) => ({ ...row, institution_id: institutions.get(row.account_id) ?? -1 }));
  }

  private pairs(rows: TransactionDto[], rules: RuleRecord[]): CandidateInsert[] {
    const enabledWithoutTarget = rules.filter((rule) => rule.enabled && !findsTargets(rule));
    if (enabledWithoutTarget.length === 0 || rows.length === 0) return [];
    const dated = (rule: RuleRecord, date: string) =>
      rule.kind !== 'vacation' || rule.periods.some((period) => period.date_from <= date && date <= period.date_to);
    const trading = new Set(enabledWithoutTarget.filter(makesTrades));
    const debtRule = enabledWithoutTarget.find((rule) => rule.kind === 'debt');
    const openDebts = debtRule ? this.debts.openRests() : [];
    const rate = openDebts.length > 0 ? this.cachedRateOf() : null;
    return this.subjects(rows).flatMap((transaction) =>
      enabledWithoutTarget
        .filter(
          (rule) =>
            (!trading.has(rule) || isTrade(transaction)) &&
            opensOfSign(rule, transaction.original_amount) &&
            dated(rule, transaction.date) &&
            (rule.kind !== 'debt' || rate !== null) &&
            rule.conditions.every((condition) => fits(condition, transaction)),
        )
        .flatMap((rule): CandidateInsert[] =>
          rule.kind === 'debt'
            ? debtsOf(rule.close_percent, transaction, openDebts, rate as RateOf).map((found) => ({
                transaction_id: transaction.id,
                rule_id: rule.id,
                target_debt_id: found.debt,
                level: found.level,
              }))
            : [{ transaction_id: transaction.id, rule_id: rule.id }],
        ),
    );
  }

  private builtInRule(rule: RuleRecord): BuiltInRule {
    return {
      kind: rule.kind as BuiltInKind,
      exact_days: rule.exact_days,
      close_days: rule.close_days,
      close_percent: rule.close_percent,
      conditioned: rule.conditions.length > 0,
    };
  }

  private builtInRows(
    rows: TransactionDto[],
    read: ReturnType<StatementService['rowsOf']> = this.statements.rowsOf(
      rows.length > TARGETED_ROWS_MAX ? undefined : rows.map((each) => each.id),
    ),
  ): BuiltInTransaction[] {
    const statementRows = new Map<number, BuiltInTransaction['rows']>();
    for (const { transaction_id, statement_id, import_id, row } of read) {
      const own = statementRows.get(transaction_id);
      if (own) own.push({ statement_id, import_id, row });
      else statementRows.set(transaction_id, [{ statement_id, import_id, row }]);
    }
    return rows.map((row) => ({ ...row, rows: statementRows.get(row.id) ?? [] }));
  }

  private cachedRateOf(): RateOf {
    const lookup = this.rates.storedRates(true);
    return (from, to, date) => lookup.rate(from, to, date)?.rate ?? null;
  }

  private ownAccounts(): OwnAccounts {
    const byKey = new Map<string, Set<number>>();
    const cash = new Set<number>();
    const institutions = new Map<number, number>();
    for (const account of this.accounts.choices()) {
      institutions.set(account.id, account.institution_id);
      if (account.institution_kind === 'cash') cash.add(account.id);
      for (const number of [account.account_number, account.iban]) {
        const key = number ? numberKey(number) : '';
        if (key) byKey.set(key, (byKey.get(key) ?? new Set<number>()).add(account.id));
      }
    }
    const known = new Map<string | null, ReadonlySet<number> | null>();
    return {
      named: (number) => {
        if (!known.has(number)) known.set(number, byKey.get(number ? numberKey(number) : '') ?? null);
        return known.get(number) ?? null;
      },
      cash: (accountId) => cash.has(accountId),
      institution: (accountId) => institutions.get(accountId),
    };
  }

  private builtInRules(ids?: number[]): RuleRecord[] {
    return this.rules.all(ids).filter((rule) => findsTargets(rule) && rule.enabled);
  }

  private writeBuiltIn(
    subjects: BuiltInTransaction[],
    rules: RuleRecord[],
    index: TransactionIndex,
    deleted = false,
  ): void {
    const ruleIds = rules.map((rule) => rule.id);
    if (subjects.length === 0 || ruleIds.length === 0) return;
    if (!deleted)
      this.candidates.delete({
        oneOf: [
          { column: 'transaction_id', values: subjects.map((row) => row.id) },
          { column: 'rule_id', values: ruleIds },
        ],
      });
    const enabled = rules.filter((rule) => rule.enabled);
    if (enabled.length === 0) return;
    const rate = this.cachedRateOf();
    const institutions = new Map(this.accounts.choices().map((account) => [account.id, account.institution_id]));
    const accounts = this.ownAccounts();
    const feePercentOfCommissionEvenIfDisabled = enabled.some(isTransferRule)
      ? (this.rules.builtIn('commission').close_percent ?? 0)
      : 0;
    const fitsOf = (rule: RuleRecord) => {
      const fit = new Map<number, boolean>();
      return (row: BuiltInTransaction): boolean => {
        const known = fit.get(row.id);
        if (known !== undefined) return known;
        const read = { ...(row as unknown as TransactionDto), institution_id: institutions.get(row.account_id) ?? -1 };
        const cashWrittenByNoBank = rule.kind === 'cash' && accounts.cash(row.account_id);
        const answer = cashWrittenByNoBank || rule.conditions.every((condition) => fits(condition, read));
        fit.set(row.id, answer);
        return answer;
      };
    };
    const written: CandidateInsert[] = [];
    for (const rule of enabled) {
      const own = this.builtInRule(rule);
      const within = fitsOf(rule);
      const poolNarrowedByConditions = isTransferRule(rule) && rule.conditions.length > 0;
      const poolOf = (row: BuiltInTransaction) => {
        if (!seeks(own, row) || !within(row)) return [];
        const pool = index.poolOf(rule, row);
        return poolNarrowedByConditions ? pool.filter(within) : pool;
      };
      const equalOf = (row: BuiltInTransaction) => {
        const equal = index.equalOf(row);
        return poolNarrowedByConditions ? equal.filter(within) : equal;
      };
      const other = isTransferRule(rule) && enabled.find((each) => isTransferRule(each) && each.id !== rule.id);
      const rows = {
        rowOf: (row: BuiltInTransaction) => index.rowOf(row),
        fits: within,
        fee_percent: feePercentOfCommissionEvenIfDisabled,
        ...(other ? { other: { rule: this.builtInRule(other), fits: fitsOf(other) } } : {}),
      };
      const find = isTransferRule(rule)
        ? transferFinder(own, poolOf, equalOf, rows, rate, accounts)
        : (subject: BuiltInTransaction) => targetsOf(own, subject, poolOf(subject), rate, accounts);
      for (const subject of subjects) {
        if (!seeks(own, subject) || !within(subject)) continue;
        for (const found of find(subject))
          written.push({
            transaction_id: subject.id,
            rule_id: rule.id,
            target_transaction_id: found.target,
            level: found.level,
            same_row: found.same_row,
          });
      }
    }
    this.candidates.insertNew(written);
  }

  private indexAround(ids: number[], rules: RuleRecord[]): TransactionIndex {
    const dates = this.transactionRows
      .export({ selection: ids, sort: [] })
      .map((row) => row.date)
      .sort();
    if (dates.length === 0) return new TransactionIndex([]);
    const ruleReach = Math.max(...rules.map((rule) => Math.max(poolDays(rule), chainDays(rule))));
    const reach = 2 * ruleReach;
    const around = this.transactionRows.export({
      selection: {
        ranges: [{ column: 'date', gte: addDays(dates[0], -reach), lte: addDays(dates[dates.length - 1], reach) }],
      },
      sort: [],
    });
    const fewEnoughToReadOwnRows = around.length <= TARGETED_ROWS_MAX;
    const own = fewEnoughToReadOwnRows ? this.statements.rowsOf(around.map((row) => row.id)) : [];
    const statementRows = fewEnoughToReadOwnRows
      ? this.statements.rowsOf(undefined, [...new Set(own.map((each) => each.import_id))])
      : this.statements.rowsOf();
    const known = new Set(around.map((row) => row.id));
    const rowKeys = new Set(
      statementRows.flatMap((each) =>
        known.has(each.transaction_id) && each.row !== null ? [`${each.import_id}|${each.row}`] : [],
      ),
    );
    const sameRow = [
      ...new Set(
        statementRows.flatMap((each) =>
          !known.has(each.transaction_id) && rowKeys.has(`${each.import_id}|${each.row}`) ? [each.transaction_id] : [],
        ),
      ),
    ];
    const others = sameRow.length > 0 ? this.transactionRows.export({ selection: sameRow, sort: [] }) : [];
    return new TransactionIndex(this.builtInRows([...around, ...others], statementRows));
  }

  private indexOfAll(): TransactionIndex {
    return new TransactionIndex(this.builtInRows(this.transactionRows.export({ selection: {}, sort: [] })));
  }

  private neighbors(
    ids: number[],
    rules: RuleRecord[],
    index: TransactionIndex,
    of: BuiltInTransaction[],
  ): BuiltInTransaction[] {
    const out = new Map<number, BuiltInTransaction>();
    const own = new Set(ids);
    const all = [...index.byId.values()];
    const rulesSomeTransactionSeeksBy = rules
      .map((rule) => ({ rule, own: this.builtInRule(rule) }))
      .filter(({ own: kind }) => all.some((row) => seeks(kind, row)));
    const groupsWithPoolRead = new Set<string>();
    for (const row of of) if (own.has(row.id) && index.byId.has(row.id)) out.set(row.id, row);
    const withRowMates = rules.some(isTransferRule) ? new Set(of.flatMap((row) => [row, ...index.rowOf(row)])) : of;
    for (const row of withRowMates) {
      for (const { rule, own: kind } of rulesSomeTransactionSeeksBy) {
        if (!reaches(kind, row)) continue;
        const group = `${rule.id}|${neighborGroup(kind, row)}`;
        const groupPoolAlreadyRead = groupsWithPoolRead.has(group);
        groupsWithPoolRead.add(group);
        for (const each of groupPoolAlreadyRead ? index.rowsOf(rule, row) : index.poolOf(rule, row))
          if (!out.has(each.id) && touches(kind, each, row)) out.set(each.id, each);
        if (groupPoolAlreadyRead || !isTransferRule(rule)) continue;
        for (const each of index.around(row.date, chainDays(rule)))
          if (!out.has(each.id) && seeks(kind, each)) out.set(each.id, each);
      }
    }
    return [...out.values()];
  }

  private refreshTransactions(ids: number[]): void {
    if (ids.length === 0) return;
    const rules = this.rules.all();
    const pointingAtWritten = this.candidates
      .export({ selection: { oneOf: [{ column: 'target_transaction_id', values: ids }] }, sort: [] })
      .map((candidate) => candidate.transaction_id);
    this.candidates.delete({ oneOf: [{ column: 'transaction_id', values: ids }] });
    const rows = this.transactionRows.export({ selection: ids, sort: [] });
    this.candidates.insertNew(this.pairs(rows, rules));
    const builtIn = rules.filter((rule) => findsTargets(rule) && rule.enabled);
    if (builtIn.length === 0) return;
    const touched = [...new Set([...ids, ...pointingAtWritten])];
    const index = this.indexAround(touched, builtIn);
    const written = touched.flatMap((id) => index.byId.get(id) ?? []);
    this.writeBuiltIn(this.neighbors(touched, builtIn, index, written), builtIn, index);
  }

  private bankBefore(ids: number[]): BankBefore {
    const asked = this.transactions
      .statusesOf(ids)
      .filter(({ status, records }) => status === 'ignored' || records === 1)
      .map((row) => row.id);
    if (asked.length === 0) return { asked, open: new Set(), keys: new Map() };
    const open = new Set(this.bankRowsOf(asked).map((row) => row.transaction_id));
    this.reviews.rows.insertNew(
      asked.filter((id) => !open.has(id)).map((id) => ({ transaction_id: id, reason: 'bank' as const })),
    );
    return { asked, open, keys: this.ruleKeys(asked) };
  }

  private reviewBank(ids: number[], before: BankBefore): void {
    const statuses = this.transactions.statusesOf(ids);
    this.reviewParts(statuses.filter(({ status, records }) => status !== 'ignored' && records > 1));
    this.amountChangesOfImport.clear();
    const { asked, open, keys } = before;
    if (asked.length === 0) return;
    const after = this.ruleKeys(asked);
    const differ = this.differing(asked);
    const asks = (id: number) => differ.has(id) && (open.has(id) || after.get(id) !== keys.get(id));
    const ending = asked.filter((id) => !asks(id));
    if (ending.length > 0)
      this.reviews.rows.delete({ filter: { reason: 'bank' }, oneOf: [{ column: 'transaction_id', values: ending }] });
    this.bankReviewsOpenedSinceCounted += asked.filter((id) => !open.has(id) && asks(id)).length;
  }

  private ruleKeys(ids: number[]): Map<number, string> {
    const keys = new Map<number, Set<string>>();
    for (const option of this.ruleOptionsOf(ids))
      keys.set(option.transaction_id, (keys.get(option.transaction_id) ?? new Set<string>()).add(option.key));
    return new Map([...keys].map(([id, own]) => [id, [...own].sort().join('\n')]));
  }

  private ruleOptionsOf(ids: number[]): CountingOption[] {
    const vacation = this.rules.builtIn('vacation').id;
    return this.optionsOf(ids).filter(
      (option) => !option.key.startsWith(KEEP_KEY) && !(option.rule_id === vacation && option.with_rule_id === null),
    );
  }

  private bankReviewsOpenedSinceCounted = 0;

  private readonly amountChangesOfImport = new Map<number, { before: number; after: number }>();

  private reviewParts(rows: { id: number; original_amount: number; linked_amount: number }[]): void {
    const cents = (amount: number) => Math.round(amount * 100);
    const adding = rows.filter((row) => cents(row.linked_amount) === cents(row.original_amount)).map((row) => row.id);
    if (adding.length > 0)
      this.reviews.rows.delete({ filter: { reason: 'bank' }, oneOf: [{ column: 'transaction_id', values: adding }] });
    const broken = rows.filter((row) => {
      const change = this.amountChangesOfImport.get(row.id);
      if (change === undefined) return false;
      const changeOfUndoToldLateStillApplies = cents(change.after) === cents(row.original_amount);
      return (
        changeOfUndoToldLateStillApplies &&
        cents(row.linked_amount) === cents(change.before) &&
        cents(row.linked_amount) !== cents(row.original_amount)
      );
    });
    this.bankReviewsOpenedSinceCounted += this.reviews.rows.insertNew(
      broken.map((row) => ({ transaction_id: row.id, reason: 'bank' as const })),
    ).length;
  }

  private bankRowsOf(ids: number[]): ReviewRow[] {
    if (ids.length === 0) return [];
    return this.reviews.rows.export({
      selection: { filter: { reason: 'bank' }, oneOf: [{ column: 'transaction_id', values: ids }] },
      sort: [],
    });
  }

  private differing(ids: number[]): Set<number> {
    const byTransaction = new Map<number, CountingOption[]>();
    for (const option of this.ruleOptionsOf(ids))
      byTransaction.set(option.transaction_id, [...(byTransaction.get(option.transaction_id) ?? []), option]);
    const records = this.links.recordMatches(ids);
    const out = new Set<number>();
    for (const [id, options] of byTransaction) {
      const record = records.get(id);
      const current = record && currentKey(record);
      const same = (option: CountingOption) =>
        record === undefined
          ? option.action === 'ignore'
          : option.action === 'create' &&
            option.table === record.table &&
            (option.key.startsWith(BUILT_IN_KEY_PREFIX) || recordKeyOf(option.key) === current) &&
            (option.target_id === null || record.targets.includes(option.target_id));
      if (!options.some(same)) out.add(id);
    }
    return out;
  }

  private refreshDeleting(ids: number[]): void {
    const builtIn = this.builtInRules();
    if (ids.length === 0 || builtIn.length === 0) return;
    const gone = new Set(ids);
    const all = this.indexAround(ids, builtIn);
    const deleted = ids.flatMap((id) => all.byId.get(id) ?? []);
    const index = new TransactionIndex([...all.byId.values()].filter((row) => !gone.has(row.id)));
    const subjects = this.neighbors([], builtIn, all, deleted).filter((row) => !gone.has(row.id));
    this.writeBuiltIn(
      subjects.flatMap((row) => index.byId.get(row.id) ?? []),
      builtIn,
      index,
    );
  }

  private refreshRates(changes: RateChange[]): void {
    const transfer = this.builtInRules().filter(isTransferRule);
    if (changes.length === 0 || transfer.length === 0) return;
    const currencies = new Set(changes.flatMap((change) => [change.from, change.to]));
    const index = this.indexOfAll();
    const touched = [...index.byId.values()].filter((row) => currencies.has(row.original_currency));
    if (touched.length === 0) return;
    const ids = touched.map((row) => row.id);
    this.writeBuiltIn(this.neighbors(ids, transfer, index, touched), transfer, index);
  }

  private refreshAccounts(): void {
    const transfer = this.builtInRules().filter(isTransferRule);
    if (transfer.length === 0) return;
    const index = this.indexOfAll();
    const touched = [...index.byId.values()].filter((row) => row.bank_counterparty_account !== null);
    if (touched.length === 0) return;
    const ids = touched.map((row) => row.id);
    this.writeBuiltIn(this.neighbors(ids, transfer, index, touched), transfer, index);
  }

  private reviewsOpenedByRuleWrite = 0;

  private refreshReviewing(ids: number[], before?: RuleRecord): void {
    if (!before) return this.refreshRules(ids);
    const candidates = this.candidates.export({
      selection: { oneOf: [{ column: 'rule_id', values: [before.id] }] },
      sort: [],
    });
    const fitted = new Set(candidates.map((row) => row.transaction_id));
    const [result] = before.results;
    const fittedBefore = (transactionId: number, category: number) =>
      fitted.has(transactionId) &&
      result !== undefined &&
      result.category_id !== category &&
      before.vacation_category_ids.includes(category);
    this.refreshRules(ids);
    const asked = this.reviews.fits
      .export({ selection: {}, sort: [] })
      .filter((row) => !fittedBefore(row.transaction_id, row.category_id));
    this.reviews.rows.insert(asked.map((row) => ({ transaction_id: row.transaction_id })));
    this.reviewsOpenedByRuleWrite = asked.length;
  }

  private refreshRules(ids: number[]): void {
    if (ids.length === 0) return;
    const written = this.rules.all(ids);
    const custom = written.filter((rule) => !findsTargets(rule));
    const changed = written.filter(findsTargets);
    const builtIn = changed.some((rule) => isTransferRule(rule) || rule.kind === 'commission')
      ? [...changed.filter((rule) => !isTransferRule(rule)), this.rules.builtIn('transfer'), this.rules.builtIn('cash')]
      : changed;
    if (custom.length > 0) {
      this.candidates.delete({ oneOf: [{ column: 'rule_id', values: custom.map((rule) => rule.id) }] });
      if (custom.some((rule) => rule.enabled)) {
        const rows = this.transactionRows.export({ selection: {}, sort: [] });
        this.candidates.insertNew(this.pairs(rows, custom));
      }
    }
    if (builtIn.length > 0) {
      this.candidates.delete({ oneOf: [{ column: 'rule_id', values: builtIn.map((rule) => rule.id) }] });
      if (!builtIn.some((rule) => rule.enabled)) return;
      const index = this.indexOfAll();
      this.writeBuiltIn([...index.byId.values()], builtIn, index, true);
    }
  }
}
