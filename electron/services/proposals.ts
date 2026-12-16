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
/** An option that counts, as `counting_candidates` gives it. */
type OptionRow = ProposalOption;

type ReviewRow = InferSelectModel<typeof transactionReviews>;

/** What `bankBefore` read: the transactions asked about, those with an open review, and the keys of their options. */
type BankBefore = { asked: number[]; open: Set<number>; keys: Map<number, string> };
type OpenReview = (typeof openReviewsView)['$inferSelect'];
/** An open review of a vacation, with the columns of Vacations. */
type VacationReview = OpenReview & {
  rule_id: number;
  expense_id: number;
  category_id: number;
  result_category_id: number;
};

/** The reviews of approved transactions, and what they are worked out of. */
export type ReviewRepositories = {
  rows: Repository<ReviewRow, InferInsertModel<typeof transactionReviews>>;
  /** The reviews that are open. */
  open: ReadRepository<OpenReview>;
  /** The approved transactions Vacations fits. */
  fits: ReadRepository<(typeof vacationFitsView)['$inferSelect']>;
};

/** The values of a result of a rule that a record of its table takes. */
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

/** The other transaction of a match of a built-in rule, and the record it links to when it has one. */
export type MatchTarget = {
  id: number;
  date: string;
  original_amount: number;
  original_currency: string;
  account_id: number;
  /** The account as the tables name it. */
  account: string;
  bank_description: string | null;
  status: TransactionStatus;
  /** Its one record; none while it is pending. */
  record: { table: string; id: number } | null;
};

/** One result the candidates of a transaction give, an option to approve, with every rule it comes from. */
export type ProposalMatch = {
  /** The same for the same result whatever rule gives it: what `approve` takes to choose it. */
  key: string;
  action: RuleAction;
  table: RuleTable | null;
  /** `Expense · Groceries`, `Ignore`, `Transfer to Privat Card`. */
  label: string;
  /**
   * Sure when any of its rules of one option is Sure, Suggestion when any of its rules has one option, Choice when
   * every rule of it offers several.
   */
  level: 'sure' | 'suggestion' | 'choice';
  /** The values of the rule as a record of its table takes them; none for Ignore and for a built-in rule. */
  record: Record<string, unknown>;
  /** Of an open review: the result category of Vacations, or the category the expense has, which no rule gives. */
  review?: 'result' | 'current';
  /** Each rule with the lines of its reason: a built-in rule with the line of the match first. */
  rules: { id: number; name: string; lines: string[] }[];
  /** What the match links its target as: the kind of the linked record Approve makes. */
  linked?: LinkedKind;
  /** The other transaction of a match of a built-in rule. */
  target?: MatchTarget;
};

/** The last import that wrote a transaction: its time and each field it wrote, before and after. */
export type BankChange = { at: number; changes: { field: string; before: unknown; after: unknown }[] };

/**
 * The proposal of a transaction: its label and level, and its matches; none without a candidate. With an open review
 * of the bank, `bank` is the last import that wrote it.
 */
export type Proposal = { label: string | null; level: ProposalLevel; matches: ProposalMatch[]; bank?: BankChange };

/** Transactions picked on a page: ids, or the filters of `TransactionService.list` with the rows left out. */
export type ProposalSelection = Parameters<TransactionService['ignore']>[0];

/** A match every selected transaction has. */
export type SharedProposal = { key: string; label: string };

/** What `batchApprove` did with the selection. */
export type BatchApproveResult = {
  /** Transactions that got a record of a Sure proposal or of the match of the key, or whose review the key answered. */
  approved: number;
  /** Transactions ignored by Sure proposals of Ignore, or by the match of the key. */
  ignored: number;
  /** Transactions with a Suggestion, a Conflict, or no proposal; with a key, those without its match. */
  left: number;
  /** Sure proposals, or matches of the key, a table refused. */
  failed: number;
  /** The approval it made, for its undo; none when it approved and ignored nothing. */
  approval_id: number | null;
};

/**
 * What `saveRule` did: stored the rule, or stored nothing as the user must confirm first what it would approve, or
 * which approved transactions it would put back on Pending.
 */
export type RuleSave =
  | {
      saved: false;
      /** Transactions on Pending that would get a record, the other sides of transfers too. */
      approves: number;
      /** Transactions on Pending that would be ignored. */
      ignores: number;
      /** Approved transactions Vacations would put back on Pending to ask about them. */
      reviews: number;
    }
  | {
      saved: true;
      rule: RuleRow;
      /** How many approved transactions it put back on Pending to ask about them; 0 for every rule but Vacations. */
      reviews: number;
      /** What it did with the transactions on Pending; null when it approved, ignored, and was refused nothing. */
      auto_approved: AutoApproval | null;
    };

export const errorChooseMatch = 'Choose one of the matches';

/** Why a match with a target is left for review by `batchApprove`, not counted as refused. */
const LEFT_FOR_REVIEW = [errorNotFree, errorApproveFirst, errorNotFit];
export const errorNoProposal = 'The transaction has no proposal';

/** The fields of a record of each table that take the values of a rule. */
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

/** The table of the records a result of a rule table makes: a result Debt makes the opening of a debt. */
const linkTableOf = (table: RuleTable): LinkTable => (table === 'debts' ? 'debt_records' : table);

/** The key a result of a rule of the values of a record has, as `rule_result_labels` makes it. */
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

/** The line of the reason of a match of Debt repayment: what it repays, Sure for the exact rest. */
const debtLine = (option: OptionRow) =>
  option.level === 'sure' ? 'The rest of the debt' : 'A part of the rest of the debt, or close to it';

/** The rules of a match, as an approval remembers them. */
const rulesOf = (match: ProposalMatch) => match.rules.map(({ id, name }) => ({ id, name }));

/** Whether a match is a refund, a commission, or a tax of its target, which needs a record first. */
const linksToTarget = (match: ProposalMatch) => match.linked !== undefined && match.linked !== 'transfer';

/** The transactions allowed matches approve: their own, and the other sides of their transfers. */
const operationsOf = (known: Map<number, ProposalMatch[]>) =>
  new Set([
    ...known.keys(),
    ...[...known.values()].flatMap(([match]) =>
      match.linked === 'transfer' && match.target?.status === 'pending' ? [match.target.id] : [],
    ),
  ]);

/** How many transactions allowed matches give a record and ignore. */
function countsOf(known: Map<number, ProposalMatch[]>): { approves: number; ignores: number } {
  const ignores = [...known.values()].filter(([match]) => match.action === 'ignore').length;
  return { approves: operationsOf(known).size - ignores, ignores };
}

/** The order transactions are approved in: by the date, the bank time, and the id. */
const byMoment = (a: TransactionDto, b: TransactionDto) =>
  a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.id - b.id;

/** Whether a rule makes trades: one with a result Investment or Crypto Investment, which fits only a trade. */
const makesTrades = (rule: RuleRecord) =>
  rule.results.some(({ table }) => table === 'investments' || table === 'crypto_investments');

/**
 * Whether a rule fits a transaction by the sign of the debts it opens: a result Debt fits only money in for Borrowed
 * and money out for Lent, so a rule with one fits no other transaction.
 */
const opensOfSign = (rule: RuleRecord, amount: number) =>
  rule.results.every(
    ({ table, debt_direction: direction }) => table !== 'debts' || (direction === 'borrowed' ? amount > 0 : amount < 0),
  );

/** What an option with a target is known by: the transaction, the built-in rule, and the target. */
const pairKey = (option: OptionRow) =>
  `${option.transaction_id}|${option.with_rule_id ?? option.rule_id}|${option.target_id}`;

/** The days a pool of a built-in rule reaches before and after a transaction. */
const poolDays = (rule: RuleRecord) => Math.max(rule.exact_days ?? 0, rule.close_days ?? 0) + (transfers(rule) ? 1 : 0);

/** Whether a rule is a built-in rule that finds another transaction: every built-in rule but Vacations. */
const finds = (rule: RuleRecord): rule is RuleRecord & { kind: BuiltInKind } =>
  rule.kind !== 'custom' && rule.kind !== 'vacation' && rule.kind !== 'debt';

/** Whether a rule is one of the two built-in rules of transfers. */
const transfers = (rule: RuleRecord) => finds(rule) && ofTransfers(rule.kind);

/**
 * The days around a transaction within which a rule of transfers may change the targets of another one: a pair the
 * time makes or breaks takes its two sides from, or gives them back to, their other exact targets, which changes
 * what is the only possible pair of the targets of those, six exact pairs away at most. Two pairs in a row, from
 * money out to money in and back to money out, are the exact days and 1 apart at most. 0 for another rule.
 */
const chainDays = (rule: RuleRecord) => (transfers(rule) ? 3 * exactReach(rule) : 0);

/** One number for a day and a sign, -1, 0, or 1. */
const signedDay = (day: number, sign: number) => day * 3 + sign;

/** The transactions of a refresh with what the built-in rules read of them, found by date, account, and row. */
class Universe {
  readonly byId = new Map<number, BuiltInTransaction>();
  /** By `signedDay`: a transfer looks only at money of the other sign. */
  private readonly byDateSign = new Map<number, BuiltInTransaction[]>();
  /** By the number of the day. */
  private readonly byDate = new Map<number, BuiltInTransaction[]>();
  /** Equal transfers: one account, one date, one amount, and one currency. */
  private readonly byEqual = new Map<string, BuiltInTransaction[]>();
  /** By the account, then the number of the day. */
  private readonly byAccountDate = new Map<number, Map<number, BuiltInTransaction[]>>();
  private readonly byRow = new Map<string, BuiltInTransaction[]>();
  /** By the row of a file, whatever its statements: a transfer and a tax read what else their row gave. */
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
      add(this.byDateSign, signedDay(day, Math.sign(row.original_amount)), row);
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

  /**
   * The transactions a built-in rule looks among for a transaction, and that may look at it: within the days of the
   * rule around its date, of the other sign on any account and its equal transfers for a transfer, on its account
   * otherwise, and those of its rows: of the rows of its file for a transfer and a tax, of its statement for a
   * commission.
   */
  poolOf(rule: RuleRecord, transaction: BuiltInTransaction): BuiltInTransaction[] {
    const days = poolDays(rule);
    const out = new Set<BuiltInTransaction>(transfers(rule) ? this.equalOf(transaction) : []);
    const other = -Math.sign(transaction.original_amount);
    const date = dayNumber(transaction.date);
    const ofTransfer = transfers(rule);
    const account = this.byAccountDate.get(transaction.account_id);
    for (let day = date - days; day <= date + days; day++) {
      const found = ofTransfer ? this.byDateSign.get(signedDay(day, other)) : account?.get(day);
      for (const row of found ?? []) out.add(row);
    }
    for (const row of this.rowsOf(rule, transaction)) out.add(row);
    return [...out];
  }

  /**
   * The transactions of the rows of a transaction that a built-in rule looks among, itself included: of the rows of its
   * file for a transfer and a tax, of its statement for a commission, none for a refund.
   */
  rowsOf(rule: RuleRecord, transaction: BuiltInTransaction): BuiltInTransaction[] {
    if (transfers(rule) || rule.kind === 'tax')
      return transaction.rows.flatMap(({ import_id, row }) => this.byFileRow.get(`${import_id}|${row}`) ?? []);
    if (rule.kind === 'commission')
      return transaction.rows.flatMap(({ statement_id, row }) => this.byRow.get(`${statement_id}|${row}`) ?? []);
    return [];
  }

  /** The equal transfers of a transaction, itself included. */
  equalOf(transaction: BuiltInTransaction): BuiltInTransaction[] {
    return this.byEqual.get(equalKey(transaction)) ?? [];
  }

  /** The other transactions the rows of a transaction gave, whatever their statements; none of amount 0. */
  rowOf(transaction: BuiltInTransaction): BuiltInTransaction[] {
    const out = new Set<BuiltInTransaction>();
    for (const { import_id, row } of transaction.rows)
      for (const each of this.byFileRow.get(`${import_id}|${row}`) ?? [])
        if (each.id !== transaction.id && Math.round(each.original_amount * 100) !== 0) out.add(each);
    return [...out];
  }

  /** The transactions of any sign dated within the days around a date. */
  around(date: string, days: number): BuiltInTransaction[] {
    const out: BuiltInTransaction[] = [];
    const at = dayNumber(date);
    for (let day = at - days; day <= at + days; day++) out.push(...(this.byDate.get(day) ?? []));
    return out;
  }
}

/**
 * The candidates of the rules and the proposals they give. Candidates are written only here: for the transactions
 * an import writes and their neighbors, for every transaction when rules are written, for the transfers in two
 * currencies when rates are stored, and for the transfers with a counterparty account when accounts are written. The proposal, its level, and its matches are worked out in the views; a rule
 * never writes a record.
 */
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
    // The candidates a write changes are deleted and written as one database transaction.
    transactions.onWritten((ids) =>
      transact(() => {
        // The options as they were are read before the candidates are written again.
        const before = this.bankBefore(ids);
        this.refreshTransactions(ids);
        this.reviewBank(ids, before);
      }),
    );
    transactions.onDeleting((ids) => transact(() => this.refreshDeleting(ids)));
    transactions.onChanged((changes) => {
      for (const { before, after } of changes)
        if (before.original_amount !== after.original_amount)
          this.amountsBefore.set(after.id, { before: before.original_amount, after: after.original_amount });
    });
    rules.onWritten((ids, before) => transact(() => this.refreshReviewing(ids, before)));
    rates.onRatesChanged((changes) => transact(() => this.refreshRates(changes)));
    // The user had the choice when the record was made: a review of the record before it is over.
    links.onCreated((id) => void this.reviews.rows.delete({ filter: { transaction_id: id } }));
    approvals.setReopening((answers, bank) => this.reopen(answers, bank));
    accounts.onWritten(() => transact(() => this.refreshAccounts()));
    // What is left of a debt changes with every write of it or of its records.
    debts.onWritten(() => transact(() => this.refreshRules([this.rules.builtIn('debt').id])));
    transactions.setProposalKinds((kinds) => this.withKinds(kinds));
    transactions.setImportApprover((created) => this.approveImported(created));
    transactions.setReviewCounter(() => {
      const opened = this.openedBank;
      this.openedBank = 0;
      return opened;
    });
  }

  /**
   * The transactions with a proposal any of whose matches is of one of the kinds.
   * @param kinds - tables, `refunds`, and `ignore`.
   */
  private withKinds(kinds: string[]): number[] {
    const rows = this.kinds.export({ selection: { oneOf: [{ column: 'kind', values: kinds }] }, sort: [] });
    return [...new Set(rows.map((row) => row.transaction_id))];
  }

  /**
   * The proposal of a transaction with its level and its matches, each with its result, level, and rules.
   * @param transactionId - the transaction.
   * @returns the proposal; none for a transaction that is not pending or has records and no open review; not found for
   * an unknown id.
   */
  of(transactionId: number): Result<Proposal | null> {
    if (this.transactionRows.find({ id: transactionId }).length === 0)
      return { ok: false, issues: [{ message: errorNotFound(transactionId) }] };
    // One without an option that counts is Unmatched.
    if (!this.hasProposal(transactionId)) return { ok: true, data: null };
    const options = this.optionsOf([transactionId]);
    const bank = this.bankChangeOf(transactionId);
    const own = bank ? { bank } : {};
    if (options.length === 0) return { ok: true, data: { label: null, level: 'unmatched', matches: [], ...own } };
    const matches = this.matchesFrom(options).get(transactionId) ?? [];
    const { label, level } = proposalOf(options);
    return { ok: true, data: { label, level, matches, ...own } };
  }

  /** The last import that wrote a transaction with an open review of the bank; none for another. */
  private bankChangeOf(transactionId: number): BankChange | undefined {
    if (!this.openReviewsOf([transactionId]).some((review) => review.reason === 'bank')) return undefined;
    const [last] = this.transactions.history(transactionId);
    return last ? { at: last.imported_at, changes: last.changes } : undefined;
  }

  /** Whether a transaction has a proposal: one pending without records, or one with an open review. */
  private hasProposal(transactionId: number): boolean {
    const status = this.transactions.statusOf(transactionId);
    return (status?.status === 'pending' && status.records === 0) || this.isReviewed(transactionId);
  }

  /** Whether a review of a transaction is open. */
  private isReviewed(transactionId: number): boolean {
    return this.reviews.open.find({ transaction_id: transactionId }).length > 0;
  }

  /**
   * Does what the proposal of a transaction says: makes the record of its match through `TransactionLinkService`,
   * with the amount that is left in the sign of the table and the values of the rule, or ignores the transaction. A
   * match with a target makes the linked record; a pending target of a refund, a commission, or a tax is approved
   * first by its own Sure proposal, in the same database transaction. A match of an open review ends it: the expense
   * gets the category, or is not written when it has it. The match of `key` is taken, or the one match without a key.
   * @param transactionId - the transaction.
   * @param key - the key of the chosen match; needed with several matches, and a key of no match fails.
   * @returns the status of the transaction after it, how many transactions left Pending, and the approval it made, or
   * why nothing was done: a refusal of a table as it is.
   */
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
      if (applied.ok)
        approvalId = this.approvals.record(
          // An ignored transaction is none of `approved`.
          approved.has(transactionId) ? approved : new Map([...approved, [transactionId, { rules: rulesOf(chosen) }]]),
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

  /**
   * The matches without a target that every selected transaction has, whatever their level and their rules: what
   * `batchApprove` takes by a key. Writes nothing.
   * @param selection - ids, or the filters of the list with `excludeIds`.
   * @returns the shared matches by their label, A to Z; none for an empty selection.
   */
  shared(selection: ProposalSelection): SharedProposal[] {
    const ids = [...new Set(this.transactions.selectedIds(selection))];
    const byKey = new Map<string, { label: string; transactions: Set<number> }>();
    for (const { key, label, target_id, transaction_id } of this.optionsOf(ids)) {
      // Keep as is is the record of one transaction, which no other shares.
      if (target_id !== null || key.startsWith(KEEP_KEY)) continue;
      const same = byKey.get(key);
      if (same) same.transactions.add(transaction_id);
      else byKey.set(key, { label, transactions: new Set([transaction_id]) });
    }
    const shared = [...byKey]
      .filter(([, { transactions }]) => transactions.size === ids.length)
      .map(([key, { label }]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
    // An approved transfer of one side keeps its options, but has no proposal.
    const open = (): boolean => {
      const reviewed = new Set(this.openReviewsOf(ids).map((review) => review.transaction_id));
      return this.transactions
        .statusesOf(ids)
        .every(({ id, status, records }) => (status === 'pending' && records === 0) || reviewed.has(id));
    };
    return shared.length > 0 && open() ? shared : [];
  }

  /**
   * Approves the Sure proposals of the selected transactions, or with a key its match of each of them, one by one in
   * the order of their date, time, and id: a target is approved before the transactions that link to it, and a
   * refusal of a table stops no other.
   * @param selection - ids, or the filters of the list with `excludeIds`.
   * @param key - the key of a match without a target, taken whatever its level; a match with a target is never taken
   * by a key.
   * @returns how many left Pending, a target outside the selection too, and how many were ignored, how many were left
   * for review (also a match whose target was taken earlier or cannot be approved), and how many a table refused.
   */
  batchApprove(selection: ProposalSelection, key?: string): Result<BatchApproveResult> {
    // One database transaction: the approvals are kept together, each undone alone when its table refuses it.
    return this.transact(() => this.approveSelected(selection, key));
  }

  /** `batchApprove`, as a part of its database transaction. */
  private approveSelected(selection: ProposalSelection, key?: string): Result<BatchApproveResult> {
    const ids = this.transactions.selectedIds(selection);
    const [currency] = this.currencies.defaultCodes();
    const rows = ids.length > 0 ? this.transactions.list({ id: ids, currency, size: ids.length }).items : [];
    // Only a pending transaction without records has a proposal; of those, the match of the key is read alone.
    const open = rows.filter((row) => (key === undefined ? row.proposal?.level === 'sure' : row.proposal !== null));
    const openIds = open.map((row) => row.id);
    // The matches of every chosen transaction and of the pending targets they link to are read together.
    const known = key === undefined ? this.matchesOf(openIds) : this.matchesFrom(this.keyedOptions(openIds, key));
    const chosen = open.filter((row) => key === undefined || known.has(row.id)).sort(byMoment);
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

  /**
   * The approver of a statement import: approves the allowed matches of the transactions it created as one approval of
   * a selection, as a part of its database transaction. A match is allowed when it is the one match of a Sure proposal
   * and an enabled Sure rule with auto approval gives it. A pending target of a refund, a commission, or a tax is
   * approved only as one of the created transactions with an allowed match, or as the other side of one: so those that
   * link to a target come last. Those that waited for such a target from before the import are approved with it.
   * @param created - the transactions the import created.
   * @returns what it did; null when it approved, ignored, and was refused nothing.
   */
  private approveImported(created: number[]): AutoApproval | null {
    const permitted = this.permittedRules();
    return permitted.size === 0 ? null : this.approveAllowed(this.withWaiting(this.allowedMatches(created, permitted)));
  }

  /**
   * Stores a rule as `create` and `update` of `RuleService` do. An enabled one with auto approval also approves the
   * transactions on Pending it allows, as one approval of a selection, with the refunds, the commissions, and the taxes
   * that waited for them, and Vacations opens the reviews of approved transactions: the user confirms either first. All
   * of it is one database transaction.
   * @param id - the rule; null for a new one.
   * @param values - the values that change; every value of a new rule.
   * @param options.confirmed - true once the user confirmed what is approved and what goes back on Pending.
   * @returns the stored rule, how many reviews the write opened, and what was approved; or, when it would approve or
   * open reviews that are not confirmed, how many, with nothing stored; or the issues that refused the rule.
   */
  saveRule(
    id: number | null,
    values: Parameters<RuleService['update']>[1],
    { confirmed = false }: { confirmed?: boolean } = {},
  ): Result<RuleSave> {
    let asked: RuleSave | null = null;
    const done = inTransaction(this.transact, (): Result<RuleSave> => {
      // `create` checks that every value it needs is there.
      this.opened = 0;
      const stored = id === null ? this.rules.create(values) : this.rules.update(id, values);
      if (!stored.ok) return stored;
      const rule = stored.data;
      const reviews = this.opened;
      const allowed = this.allowedOf(rule);
      if (!confirmed && (allowed.size > 0 || reviews > 0)) {
        asked = { saved: false, ...countsOf(allowed), reviews };
        // The numbers are those of the stored rule, which is undone: the issue is never answered.
        return { ok: false, issues: [] };
      }
      if (allowed.size === 0) return { ok: true, data: { saved: true, rule, reviews, auto_approved: null } };
      const approved = this.approveAllowed(allowed);
      return {
        ok: true,
        data: { saved: true, rule: this.rules.get(rule.id) ?? rule, reviews, auto_approved: approved },
      };
    });
    return asked ? { ok: true, data: asked } : done;
  }

  /** The ids of the enabled rules with auto approval. */
  private permittedRules(): Set<number> {
    return new Set(
      this.rules
        .all()
        .filter((rule) => rule.enabled && rule.auto_approve)
        .map((rule) => rule.id),
    );
  }

  /**
   * The matches the save of a rule approves: the allowed ones of its transactions on Pending, without those that link
   * to a pending operation it does not approve, and those that waited for these.
   */
  private allowedOf(rule: RuleRow): Map<number, ProposalMatch[]> {
    if (!rule.enabled || !rule.auto_approve) return new Map();
    const ids = this.candidates
      .export({ selection: { oneOf: [{ column: 'rule_id', values: [rule.id] }] }, sort: [] })
      .map((row) => row.transaction_id);
    // An approved side of a transfer without its other side keeps its options.
    const open = this.transactions
      .statusesOf([...new Set(ids)])
      .filter(({ status, records }) => status === 'pending' && records === 0)
      .map((row) => row.id);
    const own = this.allowedMatches(open, new Set([rule.id]));
    const left = new Set(this.pendingTargets(own).filter((id) => !operationsOf(own).has(id)));
    return this.withWaiting(
      new Map([...own].filter(([, [match]]) => !linksToTarget(match) || !left.has(match.target?.id ?? 0))),
    );
  }

  /**
   * Approves allowed matches as one approval of a selection, those that link to a target after the others.
   * @param known - the one match of each transaction; a pending target without a match here is not approved first, and
   * what links to it is left.
   * @returns what it did; null when it approved, ignored, and was refused nothing.
   */
  private approveAllowed(known: Map<number, ProposalMatch[]>): AutoApproval | null {
    if (known.size === 0) return null;
    const chosen = this.transactionRows.export({ selection: [...known.keys()], sort: [] }).sort(byMoment);
    const links = new Set([...known].filter(([, [match]]) => linksToTarget(match)).map(([id]) => id));
    const read = new Map([...known, ...this.pendingTargets(known).map((id): [number, ProposalMatch[]] => [id, []])]);
    const { approved, ignored, failed, approval_id } = this.approveEach(
      [...chosen.filter((row) => !links.has(row.id)), ...chosen.filter((row) => links.has(row.id))].map(
        (row) => row.id,
      ),
      read,
      'auto',
    );
    return approved + ignored + failed > 0 ? { approved, ignored, failed, approval_id } : null;
  }

  /**
   * The match of each transaction whose proposal is Sure by one of the rules: one that gives it as its only option and
   * is Sure. Of a rule of the user that took the target of a built-in rule, the rule of the user is asked.
   * @param ids - the transactions.
   * @param permitted - the ids of the rules that may approve.
   */
  private allowedMatches(ids: number[], permitted: Set<number>): Map<number, ProposalMatch[]> {
    const byTransaction = new Map<number, OptionRow[]>();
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

  /**
   * Allowed matches with those of the refunds, the commissions, and the taxes that waited on Pending for an operation
   * these approve, each by the auto approval of its own rule.
   */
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

  /** The pending targets of the refunds, the commissions, and the taxes of the matches whose own matches are not read. */
  private pendingTargets(known: Map<number, ProposalMatch[]>): number[] {
    return [...known.values()].flatMap((matches) =>
      matches.flatMap((match) =>
        match.target && linksToTarget(match) && match.target.status === 'pending' && !known.has(match.target.id)
          ? [match.target.id]
          : [],
      ),
    );
  }

  /**
   * Approves the one match of each transaction in the order given, each undone alone when its table refuses it, and
   * remembers them as one approval of a selection.
   * @param chosen - the transactions.
   * @param known - their matches, and those of the pending targets they link to.
   * @param source - who approves: the user, or the rules with auto approval.
   * @returns the counts; `left` are those whose target was taken earlier or cannot be approved.
   */
  private approveEach(
    chosen: number[],
    known: Map<number, ProposalMatch[]>,
    source: ApprovalSource,
  ): BatchApproveResult {
    const counts: BatchApproveResult = { approved: 0, ignored: 0, left: 0, failed: 0, approval_id: null };
    const approved: ApprovedMatches = new Map();
    const ignored: ApprovedMatches = new Map();
    for (const id of chosen) {
      // A transaction approved earlier as the other side or the target of another one is counted once.
      if (approved.has(id)) continue;
      const [match] = known.get(id) ?? [];
      if (!match) {
        counts.failed += 1;
        continue;
      }
      const own: ApprovedMatches = new Map();
      const done = inTransaction(this.transact, () => this.applyMatch(id, match, own, known, approved));
      if (done.ok) {
        // An Ignore that answered a review of the bank keeps what it replaced.
        if (match.action === 'ignore') {
          ignored.set(id, own.get(id) ?? { rules: rulesOf(match) });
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

  /**
   * Makes the record of a match, or ignores the transaction for a match of Ignore; a match with a target makes the
   * linked record, after the pending target of a refund, a commission, or a tax is approved by its own Sure match.
   * @param approved - takes every transaction that got a record, with the rules of the match that made it.
   * @param known - the matches already read, by transaction; others are read when needed.
   * @param earlier - transactions already approved by this run: no longer pending.
   */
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
      // The transaction gets a record or is ignored.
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
    // The transaction gets a record linked to its target, which becomes the other side of a transfer.
    const { linked } = match;
    const link = () => this.links.createLinked(transactionId, linked, target.id, values);
    // A transfer approved earlier gets its other side: this write of it is no change of the user.
    const done = linked === 'transfer' && !pending ? this.approvals.keeping([target.id], link) : link();
    if (!done.ok) return done;
    approved.set(transactionId, { rules: rulesOf(match) });
    if (match.linked === 'transfer' && pending) approved.set(target.id, { rules: rulesOf(match) });
    return done;
  }

  /**
   * Answers the open review of the bank of a transaction with an option of the rules: does what Undo approval of the
   * transaction would do to its record, also to one made by hand, and then approves the option, as on Pending. Every
   * review of the transaction ends.
   * @param approved - takes the transaction, with the rules of the option and what it replaced.
   */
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

  /**
   * Answers the open reviews of a transaction with a match of a review: Keep as is of a review of the bank changes
   * nothing; a category of a review of a vacation is given to its expense, unless it has it, and the write is no edit
   * of the user. Either ends every review of the transaction.
   * @param approved - takes the transaction, with the rules of the match, and the category of before or that it kept.
   */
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

  /**
   * Undoes answers of reviews: each expense gets the category it had before, and its review is open again while
   * Vacations fits it; a review of the bank of a transaction whose answer of it is undone is open again.
   * @throws Error when an expense cannot take the category: the undo is undone.
   */
  private reopen(answers: UndoneAnswer[], bank: number[]): void {
    for (const { expense_id, category_id } of answers)
      if (this.expenses.get(expense_id)?.category_id !== category_id)
        this.must(this.expenses.update(expense_id, { category_id }));
    this.reviews.rows.insert(answers.map(({ transaction_id }) => ({ transaction_id })));
    this.reviews.rows.insertNew(bank.map((transaction_id) => ({ transaction_id, reason: 'bank' as const })));
  }

  /** The matches of a transaction whose proposal is Sure; none for another. */
  private sureMatchesOf(transactionId: number): ProposalMatch[] {
    const proposal = this.of(transactionId);
    return proposal.ok && proposal.data?.level === 'sure' ? proposal.data.matches : [];
  }

  /**
   * The matches of transactions, read from the options that count in `counting_candidates`: each different option
   * with its result, level, and rules, in the order of the rules by name and of the results within each rule.
   * @param ids - the transactions.
   * @returns the matches by the id of the transaction; none for a transaction without an option that counts.
   */
  private matchesOf(ids: number[]): Map<number, ProposalMatch[]> {
    return this.matchesFrom(this.optionsOf(ids));
  }

  /** The options that count of transactions, as `counting_candidates` gives them, read for them alone. */
  private optionsOf(ids: number[]): OptionRow[] {
    if (ids.length === 0) return [];
    return this.options.of(ids);
  }

  /** The options that count of transactions with this key and without a target. */
  private keyedOptions(ids: number[], key: string): OptionRow[] {
    return this.optionsOf(ids).filter((option) => option.key === key && option.target_id === null);
  }

  /** The matches the options make, by the id of the transaction. */
  private matchesFrom(options: OptionRow[]): Map<number, ProposalMatch[]> {
    const out = new Map<number, ProposalMatch[]>();
    if (options.length === 0) return out;
    const ruleIds = [...new Set(options.flatMap((option) => [option.rule_id, option.with_rule_id ?? []].flat()))];
    const rules = new Map(this.rules.all(ruleIds).map((rule) => [rule.id, rule]));
    const names = this.rules.names();
    const targets = this.targetsOf(options);
    const candidates = this.rowCandidates(options);
    const reasons = this.reasonLines(options, rules, candidates);
    // Vacations gives an option of its own only in a review: elsewhere it is added to that of another rule. Keep as
    // is of a review of the bank is the record the transaction has.
    const ownOfVacations = (option: OptionRow) => rules.get(option.rule_id)?.kind === 'vacation';
    const reviewOf = (option: OptionRow): ProposalMatch['review'] =>
      option.key.startsWith(KEEP_KEY)
        ? 'current'
        : ownOfVacations(option)
          ? option.position < 0
            ? 'result'
            : 'current'
          : undefined;
    // The options of the rules first, then the result category of Vacations, then the record the transaction has.
    const groupOf = (option: OptionRow) => (option.key.startsWith(KEEP_KEY) ? 2 : ownOfVacations(option) ? 1 : 0);
    const reviewed = options.filter((option) => reviewOf(option)).map((option) => option.transaction_id);
    const reviews = new Map(this.vacationReviewsOf(reviewed).map((review) => [review.transaction_id, review]));
    const byTransaction = new Map<number, OptionRow[]>();
    for (const option of options) {
      const own = byTransaction.get(option.transaction_id);
      if (own) own.push(option);
      else byTransaction.set(option.transaction_id, [option]);
    }
    for (const [id, own] of byTransaction) {
      const nameOf = (option: OptionRow) => rules.get(option.rule_id)?.name ?? '';
      // The sides a row gives are in the order their candidates were written, the closest amount first.
      const placeOf = (option: OptionRow) => candidates.get(pairKey(option));
      const byTarget = (a: OptionRow, b: OptionRow) => {
        const [one, two] = [placeOf(a), placeOf(b)];
        return one !== undefined && two !== undefined ? one - two : (a.target_id ?? 0) - (b.target_id ?? 0);
      };
      // The result category of Vacations a rule gives too is the option of that rule.
      const ruled = new Set(own.filter((option) => groupOf(option) === 0).map((option) => option.key));
      const sorted = own
        .filter((option) => groupOf(option) !== 1 || !ruled.has(option.key))
        .sort(
          (a, b) =>
            groupOf(a) - groupOf(b) || nameOf(a).localeCompare(nameOf(b)) || a.position - b.position || byTarget(a, b),
        );
      const byKey = new Map<string, OptionRow[]>();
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
        // The option Vacations added takes the values of the result of Vacations.
        const result =
          builtIn?.kind === 'vacation'
            ? builtIn.results[0]
            : custom?.kind === 'custom'
              ? custom.results[first.position]
              : undefined;
        // A match of Opposite side of cash transfer links as a transfer does.
        const kind = builtIn && finds(builtIn) && first.target_id !== null ? builtIn.kind : undefined;
        const linked = kind === 'cash' ? 'transfer' : kind;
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
            // Vacations has no target to say the match of.
            const said = taken.kind === 'vacation' ? takenLines : [reason, ...takenLines];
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

  /** The open reviews of a vacation of transactions. */
  private vacationReviewsOf(transactionIds: number[]): VacationReview[] {
    return this.openReviewsOf(transactionIds).filter(
      (review): review is VacationReview => review.reason === 'vacation',
    );
  }

  /** The open reviews of transactions. */
  private openReviewsOf(transactionIds: number[]): OpenReview[] {
    if (transactionIds.length === 0) return [];
    return this.reviews.open.export({
      selection: { oneOf: [{ column: 'transaction_id', values: [...new Set(transactionIds)] }] },
      sort: [],
    });
  }

  /** The other transactions of the options, with their accounts and their one record. */
  private targetsOf(options: OptionRow[]): Map<number, MatchTarget> {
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

  /**
   * The ids of the candidates of the rules of transfers that a row of a file made, by the key of their option: an
   * option of a rule of the user that took a target has the candidate of its built-in rule.
   */
  private rowCandidates(options: OptionRow[]): Map<string, number> {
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

  /**
   * The line of the reason of each option with a target, as the built-in rule says the match: by the key of the
   * option.
   * @param options - the options.
   * @param rules - their rules, by id.
   * @param byRow - the candidates a row of a file made, as `rowCandidates` gives them.
   */
  private reasonLines(
    options: OptionRow[],
    rules: Map<number, RuleRecord>,
    byRow: Map<string, number>,
  ): Map<string, string> {
    const withTarget = options.filter((option) => option.target_id !== null);
    if (withTarget.length === 0) return new Map();
    const ids = [...new Set(withTarget.flatMap((option) => [option.transaction_id, option.target_id as number]))];
    const rows = new Map(
      this.builtInRows(this.transactionRows.export({ selection: ids, sort: [] })).map((row) => [row.id, row]),
    );
    const rate = this.rateOf();
    const accounts = this.ownAccounts();
    const out = new Map<string, string>();
    // A transfer the row of a file did not make is read without its rows.
    const bare = (row: BuiltInTransaction): BuiltInTransaction => ({ ...row, rows: [] });
    // A line is worked out among all the targets of the transaction by the rule: one alone reads as the only one.
    const pools = new Map<string, BuiltInTransaction[]>();
    for (const option of withTarget) {
      const key = `${option.transaction_id}|${option.with_rule_id ?? option.rule_id}`;
      const target = rows.get(option.target_id as number);
      if (target) pools.set(key, [...(pools.get(key) ?? []), target]);
    }
    for (const option of withTarget) {
      const rule = rules.get(option.with_rule_id ?? option.rule_id);
      const [transaction, target] = [rows.get(option.transaction_id), rows.get(option.target_id as number)];
      if (!rule || !finds(rule) || !transaction || !target) continue;
      const key = pairKey(option);
      // The rest of the row is not read here, so the line of its sides is worked out of the two alone.
      if (transfers(rule) && byRow.has(key)) {
        out.set(key, rowLine(transaction, target, rate));
        continue;
      }
      const all = [transaction, ...(pools.get(`${option.transaction_id}|${rule.id}`) ?? [target])];
      const [subject, ...others] = transfers(rule) ? all.map(bare) : all;
      const found = targetsOf(this.builtInRule(rule), subject, [subject, ...others], rate, accounts).find(
        (each) => each.target === target.id,
      );
      out.set(key, found?.line ?? '');
    }
    return out;
  }

  /** Makes the record of a match, or ignores the transaction for a match of Ignore. */
  private apply(transactionId: number, match: ProposalMatch): Result<unknown> {
    if (match.action === 'ignore' || match.table === null) {
      const { ignored } = this.must(this.transactions.ignore([transactionId]));
      return ignored > 0 ? { ok: true, data: null } : { ok: false, issues: [{ message: errorNoProposal }] };
    }
    const table = linkTableOf(match.table);
    const defaults = this.links.defaults(transactionId, table);
    if (!defaults.ok) return defaults;
    return this.links.create(transactionId, table, { ...defaults.data, ...match.record });
  }

  /**
   * The values of a result as a record of its table takes them; what the transaction says of the record comes from
   * the defaults of `TransactionLinkService`.
   */
  private recordOf(result: StoredRuleResult): Record<string, unknown> {
    return result.action === 'ignore' || result.table === null ? {} : RECORD_VALUES[result.table](result);
  }

  /** The data of a result that does not fail. */
  private must<T>(result: Result<T>): T {
    if (!result.ok) throw new Error(result.issues.map((issue) => issue.message).join('; '));
    return result.data;
  }

  /** The values of transactions as conditions read them: with the institution of the account. */
  private subjects(rows: TransactionDto[]): (RuleTransaction & { id: number })[] {
    const institutions = new Map(this.accounts.choices().map((account) => [account.id, account.institution_id]));
    return rows.map((row) => ({ ...row, institution_id: institutions.get(row.account_id) ?? -1 }));
  }

  /**
   * The pairs of the transactions and the enabled rules without a target that fit them: the rules of the user, and
   * Vacations for a transaction dated within one of its periods, and Debt repayment once per open debt it may repay.
   * A rule that makes trades fits only a trade, and one that opens debts only a transaction of their sign.
   */
  private pairs(rows: TransactionDto[], rules: RuleRecord[]): CandidateInsert[] {
    // Another built-in rule gives a candidate only with a target.
    const enabled = rules.filter((rule) => rule.enabled && !finds(rule));
    if (enabled.length === 0 || rows.length === 0) return [];
    const dated = (rule: RuleRecord, date: string) =>
      rule.kind !== 'vacation' || rule.periods.some((period) => period.date_from <= date && date <= period.date_to);
    const trading = new Set(enabled.filter(makesTrades));
    const debtRule = enabled.find((rule) => rule.kind === 'debt');
    const openDebts = debtRule ? this.debts.openRests() : [];
    const rate = openDebts.length > 0 ? this.rateOf() : null;
    return this.subjects(rows).flatMap((transaction) =>
      enabled
        .filter(
          (rule) =>
            (!trading.has(rule) || isTrade(transaction)) &&
            opensOfSign(rule, transaction.original_amount) &&
            dated(rule, transaction.date) &&
            (rule.kind !== 'debt' || rate !== null) &&
            rule.conditions.every((condition) => fits(condition, transaction)),
        )
        .flatMap((rule): CandidateInsert[] =>
          // Debt repayment gives a candidate per debt the transaction may repay.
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

  /** A built-in rule as `targetsOf` takes it. */
  private builtInRule(rule: RuleRecord): BuiltInRule {
    return {
      kind: rule.kind as BuiltInKind,
      exact_days: rule.exact_days,
      close_days: rule.close_days,
      close_percent: rule.close_percent,
      conditioned: rule.conditions.length > 0,
    };
  }

  /** Transactions with the rows of their statements, as the built-in rules read them. */
  private builtInRows(
    rows: TransactionDto[],
    read: ReturnType<StatementService['rowsOf']> = this.statements.rowsOf(
      rows.length > 2000 ? undefined : rows.map((each) => each.id),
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

  /** The stored rates of a refresh, each pair read once. */
  private rateOf(): RateOf {
    const lookup = this.rates.storedRates(true);
    return (from, to, date) => lookup.rate(from, to, date)?.rate ?? null;
  }

  /**
   * What the rules of transfers read of the own accounts: the accounts a number names, by the number key of their
   * account number and of their IBAN, each number looked up once, which accounts are places of cash, and the
   * institution of each account.
   */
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

  /** The enabled built-in rules that find another transaction. */
  private builtInRules(ids?: number[]): RuleRecord[] {
    return this.rules.all(ids).filter((rule) => finds(rule) && rule.enabled);
  }

  /**
   * Writes again the candidates of built-in rules of transactions: each target of a rule that fits a transaction by
   * its conditions.
   * @param subjects - the transactions whose candidates are written again.
   * @param rules - the built-in rules written again; the two rules of transfers always together, as the row of a file
   * gives a transaction its side by either of them.
   * @param universe - every transaction the rules look among.
   * @param deleted - the candidates of the rules were deleted already, for every transaction.
   */
  private writeBuiltIn(subjects: BuiltInTransaction[], rules: RuleRecord[], universe: Universe, deleted = false): void {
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
    const rate = this.rateOf();
    const institutions = new Map(this.accounts.choices().map((account) => [account.id, account.institution_id]));
    const accounts = this.ownAccounts();
    // The fee of a row is told by the limit of Commission of transaction, also while the rule is disabled.
    const feePercent = enabled.some(transfers) ? (this.rules.builtIn('commission').close_percent ?? 0) : 0;
    /**
     * Whether the conditions of a rule fit a transaction, each checked once. Those of Opposite side of cash transfer
     * are not checked on a transaction of a place of cash: no bank wrote it.
     */
    const fitsOf = (rule: RuleRecord) => {
      const fit = new Map<number, boolean>();
      return (row: BuiltInTransaction): boolean => {
        const known = fit.get(row.id);
        if (known !== undefined) return known;
        const read = { ...(row as unknown as TransactionDto), institution_id: institutions.get(row.account_id) ?? -1 };
        const answer =
          (rule.kind === 'cash' && accounts.cash(row.account_id)) ||
          rule.conditions.every((condition) => fits(condition, read));
        fit.set(row.id, answer);
        return answer;
      };
    };
    const written: CandidateInsert[] = [];
    for (const rule of enabled) {
      const own = this.builtInRule(rule);
      const within = fitsOf(rule);
      // The rules of transfers look only among the transactions their conditions fit, and find the pairs of a
      // transaction once for the whole refresh: the time reads those of its targets too.
      const narrowed = transfers(rule) && rule.conditions.length > 0;
      const poolOf = (row: BuiltInTransaction) => {
        if (!seeks(own, row) || !within(row)) return [];
        const pool = universe.poolOf(rule, row);
        return narrowed ? pool.filter(within) : pool;
      };
      const equalOf = (row: BuiltInTransaction) => {
        const equal = universe.equalOf(row);
        return narrowed ? equal.filter(within) : equal;
      };
      const other = transfers(rule) && enabled.find((each) => transfers(each) && each.id !== rule.id);
      const rows = {
        rowOf: (row: BuiltInTransaction) => universe.rowOf(row),
        fits: within,
        fee_percent: feePercent,
        ...(other ? { other: { rule: this.builtInRule(other), fits: fitsOf(other) } } : {}),
      };
      const find = transfers(rule)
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

  /**
   * The transactions a refresh of these can read: those dated within twice the days of the rules around them, as a
   * neighbor of one of them looks that far again, by its pool or by the pairs of the time, and those read from the
   * same row of a file as any of these.
   * @param ids - the transactions written.
   * @param rules - the built-in rules written again.
   */
  private universeAround(ids: number[], rules: RuleRecord[]): Universe {
    const dates = this.transactionRows
      .export({ selection: ids, sort: [] })
      .map((row) => row.date)
      .sort();
    if (dates.length === 0) return new Universe([]);
    const reach = 2 * Math.max(...rules.map((rule) => Math.max(poolDays(rule), chainDays(rule))));
    const around = this.transactionRows.export({
      selection: {
        ranges: [{ column: 'date', gte: addDays(dates[0], -reach), lte: addDays(dates[dates.length - 1], reach) }],
      },
      sort: [],
    });
    // A few transactions read only their own rows and those of their imports, never every row of every statement.
    const few = around.length <= 2000;
    const own = few ? this.statements.rowsOf(around.map((row) => row.id)) : [];
    const statementRows = few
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
    return new Universe(this.builtInRows([...around, ...others], statementRows));
  }

  /** Every transaction with the rows of its statements. */
  private universe(): Universe {
    return new Universe(this.builtInRows(this.transactionRows.export({ selection: {}, sort: [] })));
  }

  /**
   * The transactions whose candidates of built-in rules change when these are written or deleted: their neighbors
   * in the pools of the rules, the transactions themselves included, and, for a rule of transfers, every transaction
   * dated within the days a pair of the time reaches.
   */
  private neighbors(
    ids: number[],
    rules: RuleRecord[],
    universe: Universe,
    of: BuiltInTransaction[],
  ): BuiltInTransaction[] {
    const out = new Map<number, BuiltInTransaction>();
    const own = new Set(ids);
    // A rule no transaction can find a target by changes nothing.
    const all = [...universe.byId.values()];
    const builtIn = rules
      .map((rule) => ({ rule, own: this.builtInRule(rule) }))
      .filter(({ own: kind }) => all.some((row) => seeks(kind, row)));
    // The pool is read for the first transaction of a group: the others have the same one, besides their rows.
    const visited = new Set<string>();
    for (const row of of) if (own.has(row.id) && universe.byId.has(row.id)) out.set(row.id, row);
    // A transaction decides for the others of its row whether they are a fee or have a side there, and so whether a
    // transfer outside the row may have them.
    const changed = rules.some(transfers) ? new Set(of.flatMap((row) => [row, ...universe.rowOf(row)])) : of;
    for (const row of changed) {
      for (const { rule, own: kind } of builtIn) {
        if (!reaches(kind, row)) continue;
        const group = `${rule.id}|${neighborGroup(kind, row)}`;
        const known = visited.has(group);
        visited.add(group);
        for (const each of known ? universe.rowsOf(rule, row) : universe.poolOf(rule, row))
          if (!out.has(each.id) && touches(kind, each, row)) out.set(each.id, each);
        if (known || !transfers(rule)) continue;
        for (const each of universe.around(row.date, chainDays(rule)))
          if (!out.has(each.id) && seeks(kind, each)) out.set(each.id, each);
      }
    }
    return [...out.values()];
  }

  /**
   * Writes the candidates of the transactions again: against every rule of the user and Vacations, and the
   * candidates of the other built-in rules of them, of the transactions that had them as a target, and of the neighbors of both.
   * @param ids - the transactions an import wrote.
   */
  private refreshTransactions(ids: number[]): void {
    if (ids.length === 0) return;
    const rules = this.rules.all();
    // A transaction that had a written one as its target is written again, with its neighbors: the written one may
    // have changed so that it is no longer in their pools, and its equal transfers of before go with that target.
    const pointing = this.candidates
      .export({ selection: { oneOf: [{ column: 'target_transaction_id', values: ids }] }, sort: [] })
      .map((candidate) => candidate.transaction_id);
    this.candidates.delete({ oneOf: [{ column: 'transaction_id', values: ids }] });
    const rows = this.transactionRows.export({ selection: ids, sort: [] });
    this.candidates.insertNew(this.pairs(rows, rules));
    const builtIn = rules.filter((rule) => finds(rule) && rule.enabled);
    if (builtIn.length === 0) return;
    const touched = [...new Set([...ids, ...pointing])];
    const universe = this.universeAround(touched, builtIn);
    const written = touched.flatMap((id) => universe.byId.get(id) ?? []);
    this.writeBuiltIn(this.neighbors(touched, builtIn, universe, written), builtIn, universe);
  }

  /**
   * What the reviews of the bank of transactions an import or its undo wrote start from, before their candidates are
   * written again: those with one record, or ignored, each given a review so the views work out its options as Pending
   * would, which reviews were open, and the keys of the options of the rules of each.
   * @param ids - the transactions the write wrote.
   */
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

  /**
   * Opens and ends the reviews of the bank of transactions an import or its undo wrote. One with one record, or
   * ignored, is asked about when the write changed the options of the rules, as Pending has them, and they are not
   * empty and none of them is what it is now; an open review ends once one of them is.
   * @param ids - the transactions the write wrote.
   * @param before - what `bankBefore` read before the write of their candidates.
   */
  private reviewBank(ids: number[], before: BankBefore): void {
    const statuses = this.transactions.statusesOf(ids);
    this.reviewParts(statuses.filter(({ status, records }) => status !== 'ignored' && records > 1));
    this.amountsBefore.clear();
    const { asked, open, keys } = before;
    if (asked.length === 0) return;
    const after = this.ruleKeys(asked);
    const differ = this.differing(asked);
    const asks = (id: number) => differ.has(id) && (open.has(id) || after.get(id) !== keys.get(id));
    const ending = asked.filter((id) => !asks(id));
    if (ending.length > 0)
      this.reviews.rows.delete({ filter: { reason: 'bank' }, oneOf: [{ column: 'transaction_id', values: ending }] });
    this.openedBank += asked.filter((id) => !open.has(id) && asks(id)).length;
  }

  /** The keys of the options of the rules of transactions, as one text each, A to Z; none of Keep as is or Vacations. */
  private ruleKeys(ids: number[]): Map<number, string> {
    const keys = new Map<number, Set<string>>();
    for (const option of this.ruleOptionsOf(ids))
      keys.set(option.transaction_id, (keys.get(option.transaction_id) ?? new Set<string>()).add(option.key));
    return new Map([...keys].map(([id, own]) => [id, [...own].sort().join('\n')]));
  }

  /** The options of the rules of transactions: without Keep as is and the own options of a review of Vacations. */
  private ruleOptionsOf(ids: number[]): OptionRow[] {
    const vacation = this.rules.builtIn('vacation').id;
    return this.optionsOf(ids).filter(
      (option) => !option.key.startsWith(KEEP_KEY) && !(option.rule_id === vacation && option.with_rule_id === null),
    );
  }

  /** How many reviews of the bank the writes of transactions opened since `importStatement` asked last. */
  private openedBank = 0;

  /**
   * The amounts before and after of the transactions an import changed the amount of. The undo of an import tells its
   * changes after its writes, so one of those is read only while the transaction still has the amount after.
   */
  private readonly amountsBefore = new Map<number, { before: number; after: number }>();

  /**
   * Opens the review of the bank of each transaction of several records whose amount the running import changed so
   * that they no longer add up to it, and ends that of each whose records add up to it again.
   * @param rows - transactions of several records the write wrote, with what their records add up to.
   */
  private reviewParts(rows: { id: number; original_amount: number; linked_amount: number }[]): void {
    const cents = (amount: number) => Math.round(amount * 100);
    const adding = rows.filter((row) => cents(row.linked_amount) === cents(row.original_amount)).map((row) => row.id);
    if (adding.length > 0)
      this.reviews.rows.delete({ filter: { reason: 'bank' }, oneOf: [{ column: 'transaction_id', values: adding }] });
    const broken = rows.filter((row) => {
      const change = this.amountsBefore.get(row.id);
      return (
        change !== undefined &&
        cents(change.after) === cents(row.original_amount) &&
        cents(row.linked_amount) === cents(change.before) &&
        cents(row.linked_amount) !== cents(row.original_amount)
      );
    });
    this.openedBank += this.reviews.rows.insertNew(
      broken.map((row) => ({ transaction_id: row.id, reason: 'bank' as const })),
    ).length;
  }

  /** The rows of the reviews of the bank of transactions, open or not. */
  private bankRowsOf(ids: number[]): ReviewRow[] {
    if (ids.length === 0) return [];
    return this.reviews.rows.export({
      selection: { filter: { reason: 'bank' }, oneOf: [{ column: 'transaction_id', values: ids }] },
      sort: [],
    });
  }

  /**
   * The transactions with a review of the bank whose options of the rules are not empty and none of which is what the
   * transaction is now: Ignore for an ignored one; for a record, an option of its table whose key names its values and,
   * for a linked option, one of its targets.
   * @param ids - transactions with a review of the bank, with one record or ignored.
   */
  private differing(ids: number[]): Set<number> {
    const byTransaction = new Map<number, OptionRow[]>();
    for (const option of this.ruleOptionsOf(ids))
      byTransaction.set(option.transaction_id, [...(byTransaction.get(option.transaction_id) ?? []), option]);
    const records = this.links.recordMatches(ids);
    const out = new Set<number>();
    for (const [id, options] of byTransaction) {
      const record = records.get(id);
      const current = record && currentKey(record);
      const same = (option: OptionRow) =>
        record === undefined
          ? option.action === 'ignore'
          : option.action === 'create' &&
            option.table === record.table &&
            (option.key.startsWith('builtin|') || option.key.split('|').slice(0, 8).join('|') === current) &&
            (option.target_id === null || record.targets.includes(option.target_id));
      if (!options.some(same)) out.add(id);
    }
    return out;
  }

  /**
   * Writes again the candidates of built-in rules of the neighbors of transactions about to be deleted, as if they
   * were gone: the candidates of which they are the target go with them.
   * @param ids - the transactions about to be deleted.
   */
  private refreshDeleting(ids: number[]): void {
    const builtIn = this.builtInRules();
    if (ids.length === 0 || builtIn.length === 0) return;
    const gone = new Set(ids);
    const all = this.universeAround(ids, builtIn);
    const deleted = ids.flatMap((id) => all.byId.get(id) ?? []);
    const universe = new Universe([...all.byId.values()].filter((row) => !gone.has(row.id)));
    const subjects = this.neighbors([], builtIn, all, deleted).filter((row) => !gone.has(row.id));
    this.writeBuiltIn(
      subjects.flatMap((row) => universe.byId.get(row.id) ?? []),
      builtIn,
      universe,
    );
  }

  /**
   * Writes again the candidates of Opposite side of transfer of the transactions in the currencies of the stored
   * rates and of their neighbors: the rate compares a transfer in two currencies.
   * @param changes - the rates written.
   */
  private refreshRates(changes: RateChange[]): void {
    const transfer = this.builtInRules().filter(transfers);
    if (changes.length === 0 || transfer.length === 0) return;
    const currencies = new Set(changes.flatMap((change) => [change.from, change.to]));
    const universe = this.universe();
    const touched = [...universe.byId.values()].filter((row) => currencies.has(row.original_currency));
    if (touched.length === 0) return;
    const ids = touched.map((row) => row.id);
    this.writeBuiltIn(this.neighbors(ids, transfer, universe, touched), transfer, universe);
  }

  /**
   * Writes again the candidates of Opposite side of transfer of the transactions with a counterparty account and of
   * their neighbors: the number of an account decides which account such a transaction looks at.
   */
  private refreshAccounts(): void {
    const transfer = this.builtInRules().filter(transfers);
    if (transfer.length === 0) return;
    const universe = this.universe();
    const touched = [...universe.byId.values()].filter((row) => row.bank_counterparty_account !== null);
    if (touched.length === 0) return;
    const ids = touched.map((row) => row.id);
    this.writeBuiltIn(this.neighbors(ids, transfer, universe, touched), transfer, universe);
  }

  /** How many reviews the last write of rules opened, for `saveRule`. */
  private opened = 0;

  /**
   * Writes the candidates of written rules again, and opens the review of every approved transaction Vacations fits
   * after the write and did not fit before it.
   * @param ids - the rules that were written.
   * @param before - Vacations before the write, when it is one of them.
   */
  private refreshReviewing(ids: number[], before?: RuleRecord): void {
    if (!before) return this.refreshRules(ids);
    const candidates = this.candidates.export({
      selection: { oneOf: [{ column: 'rule_id', values: [before.id] }] },
      sort: [],
    });
    const fitted = new Set(candidates.map((row) => row.transaction_id));
    const [result] = before.results;
    // The write changed no expense, so each has the category it had before it.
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
    this.opened = asked.length;
  }

  /**
   * Writes the candidates of the rules again, against every transaction; a disabled rule gets none. With one of the
   * rules of transfers the other one is written again too, as each reads which sides a row gives by the other, and with
   * Commission of transaction both, as its close percent tells the fee of a row from a side.
   * @param ids - the rules that were written.
   */
  private refreshRules(ids: number[]): void {
    if (ids.length === 0) return;
    const written = this.rules.all(ids);
    const custom = written.filter((rule) => !finds(rule));
    const changed = written.filter(finds);
    const builtIn = changed.some((rule) => transfers(rule) || rule.kind === 'commission')
      ? [...changed.filter((rule) => !transfers(rule)), this.rules.builtIn('transfer'), this.rules.builtIn('cash')]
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
      const universe = this.universe();
      this.writeBuiltIn([...universe.byId.values()], builtIn, universe, true);
    }
  }
}
