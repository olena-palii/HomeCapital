import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type {
  ProposalLevel,
  ReadRepository,
  Repository,
  RuleAction,
  RuleTable,
  StoredRuleResult,
  TransactionStatus,
  proposalCandidates,
  transactionProposalKindsView,
} from '@db';
import { errorNotFound } from './core';
import type { Result } from './core';
import type { AccountService } from './accounts';
import type { CurrencyService } from './currencies';
import { fits, reasonOf } from './rule-conditions';
import type { RuleTransaction } from './rule-conditions';
import type { RuleRecord, RuleService } from './rules';
import type { StockService } from './stocks';
import type { TransactionLinkService } from './transaction-links';
import type { TransactionDto, TransactionService } from './transactions';

type CandidateRow = InferSelectModel<typeof proposalCandidates>;
type CandidateInsert = InferInsertModel<typeof proposalCandidates>;
type KindRow = (typeof transactionProposalKindsView)['$inferSelect'];

/** The values of a result of a rule that a record of its table takes. */
export type MatchValues = Pick<
  StoredRuleResult,
  'category_id' | 'income_category_id' | 'tax_type' | 'tax_base' | 'commission_type'
>;

/** One result the candidates of a transaction give, an option to approve, with every rule it comes from. */
export type ProposalMatch = {
  /** The same for the same result whatever rule gives it: what `approve` takes to choose it. */
  key: string;
  action: RuleAction;
  table: RuleTable | null;
  /** `Expense · Groceries`, `Ignore`. */
  label: string;
  /**
   * Sure when any of its rules of one result is Sure, Suggestion when any of its rules has one result, Choice when
   * every rule of it offers several.
   */
  level: 'sure' | 'suggestion' | 'choice';
  /** The values of the rule as a record of its table takes them; none for Ignore. */
  record: Record<string, unknown>;
  /** Each rule with the lines of its conditions, as a reason says them. */
  rules: { id: number; name: string; lines: string[] }[];
};

/** The proposal of a transaction: its label and level, and its matches; none without a candidate. */
export type Proposal = { label: string | null; level: ProposalLevel; matches: ProposalMatch[] };

/** Transactions picked on a page: ids, or the filters of `TransactionService.list` with the rows left out. */
export type ProposalSelection = Parameters<TransactionService['ignore']>[0];

/** What `batchApprove` did with the selection. */
export type BatchApproveResult = {
  /** Records made of Sure proposals. */
  approved: number;
  /** Transactions ignored by Sure proposals of Ignore. */
  ignored: number;
  /** Transactions with a Suggestion, a Conflict, or no proposal. */
  left: number;
  /** Sure proposals a table refused. */
  failed: number;
};

export const errorChooseMatch = 'Choose one of the matches';
export const errorNoProposal = 'The transaction has no proposal';

/** The fields of a record of each table that take the values of a rule. */
const RECORD_VALUES: Record<RuleTable, (values: MatchValues) => Record<string, unknown>> = {
  expenses: (values) => ({ category_id: values.category_id }),
  incomes: (values) => ({ category_id: values.income_category_id }),
  taxes: (values) => ({ type: values.tax_type, base: values.tax_base }),
  commissions: (values) => ({ type: values.commission_type }),
  dividends: () => ({}),
};

/**
 * The candidates of the rules and the proposals they give. Candidates are written only here: for the transactions
 * an import writes, and for every transaction when rules are written. The proposal and its level are worked out in
 * the view `transactions_list`; a rule never writes a record.
 */
export class ProposalService {
  constructor(
    private readonly candidates: Repository<CandidateRow, CandidateInsert>,
    private readonly kinds: ReadRepository<KindRow>,
    private readonly transactionRows: ReadRepository<TransactionDto>,
    private readonly rules: RuleService,
    private readonly transactions: TransactionService,
    private readonly links: TransactionLinkService,
    private readonly stocks: StockService,
    private readonly accounts: AccountService,
    private readonly currencies: CurrencyService,
  ) {
    transactions.onWritten((ids) => this.refreshTransactions(ids));
    rules.onWritten((ids) => this.refreshRules(ids));
    transactions.setProposalKinds((kinds) => this.withKinds(kinds));
  }

  /**
   * The transactions with a proposal any of whose matches is of one of the kinds.
   * @param kinds - tables, and `ignore`.
   */
  private withKinds(kinds: string[]): number[] {
    const rows = this.kinds.export({ selection: { oneOf: [{ column: 'kind', values: kinds }] }, sort: [] });
    return [...new Set(rows.map((row) => row.transaction_id))];
  }

  /**
   * The proposal of a transaction with its level and its matches, each with its result, level, and rules.
   * @param transactionId - the transaction.
   * @returns the proposal; none for a transaction that is not pending or has records; not found for an unknown id.
   */
  of(transactionId: number): Result<Proposal | null> {
    const [currency] = this.currencies.defaultCodes();
    const [row] = this.transactions.list({ id: [transactionId], currency, size: 1 }).items;
    if (!row) return { ok: false, issues: [{ message: errorNotFound(transactionId) }] };
    if (!row.proposal) return { ok: true, data: null };
    const matches = this.matchesOf([transactionId]).get(transactionId) ?? [];
    return { ok: true, data: { label: row.proposal.label, level: row.proposal.level, matches } };
  }

  /**
   * Does what the proposal of a transaction says: makes the record of its match through
   * `TransactionLinkService.create`, with the amount that is left in the sign of the table and the values of the
   * rule, or ignores the transaction. With several matches the match of `key` is taken.
   * @param transactionId - the transaction.
   * @param key - the key of the chosen match; needed with several matches.
   * @returns the status of the transaction after it, or why nothing was done: a refusal of the table as it is.
   */
  approve(transactionId: number, key?: string): Result<{ status: TransactionStatus }> {
    const proposal = this.of(transactionId);
    if (!proposal.ok) return proposal;
    const matches = proposal.data?.matches ?? [];
    if (matches.length === 0) return { ok: false, issues: [{ message: errorNoProposal }] };
    const chosen = matches.length === 1 ? matches[0] : matches.find((match) => match.key === key);
    if (!chosen) return { ok: false, issues: [{ message: errorChooseMatch }] };
    const done = this.apply(transactionId, chosen);
    if (!done.ok) return done;
    return { ok: true, data: { status: this.transactions.statusOf(transactionId)?.status ?? 'pending' } };
  }

  /**
   * Approves the Sure proposals of the selected transactions, one by one: a refusal of a table stops no other.
   * @param selection - ids, or the filters of the list with `excludeIds`.
   * @returns how many were approved and ignored, how many were left for review, and how many a table refused.
   */
  batchApprove(selection: ProposalSelection): Result<BatchApproveResult> {
    const ids = this.transactions.selectedIds(selection);
    const [currency] = this.currencies.defaultCodes();
    const rows = ids.length > 0 ? this.transactions.list({ id: ids, currency, size: ids.length }).items : [];
    const sure = new Set(rows.filter((row) => row.proposal?.level === 'sure').map((row) => row.id));
    const counts: BatchApproveResult = { approved: 0, ignored: 0, left: ids.length - sure.size, failed: 0 };
    // The matches of every Sure transaction are read together.
    const matches = this.matchesOf(ids.filter((each) => sure.has(each)));
    for (const id of ids.filter((each) => sure.has(each))) {
      const [match] = matches.get(id) ?? [];
      const done = match ? this.apply(id, match) : { ok: false };
      if (!done.ok) counts.failed += 1;
      else if (match.action === 'ignore') counts.ignored += 1;
      else counts.approved += 1;
    }
    return { ok: true, data: counts };
  }

  /**
   * The matches the candidates that count give transactions, each with its result, level, and rules, in the
   * order of the rules by name and of the results within each rule; read in one pass for all the transactions.
   * @param ids - the transactions.
   * @returns the matches by the id of the transaction; none for a transaction without a candidate.
   */
  private matchesOf(ids: number[]): Map<number, ProposalMatch[]> {
    const out = new Map<number, ProposalMatch[]>();
    if (ids.length === 0) return out;
    const candidates = this.candidates.export({
      selection: { oneOf: [{ column: 'transaction_id', values: ids }] },
      sort: [],
    });
    if (candidates.length === 0) return out;
    const rules = new Map(
      this.rules.all([...new Set(candidates.map((candidate) => candidate.rule_id))]).map((rule) => [rule.id, rule]),
    );
    const names = this.rules.names();
    const byTransaction = new Map<number, RuleRecord[]>();
    for (const { transaction_id: id, rule_id: ruleId } of candidates) {
      const rule = rules.get(ruleId);
      if (rule?.enabled) byTransaction.set(id, [...(byTransaction.get(id) ?? []), rule]);
    }
    for (const [id, fitting] of byTransaction) {
      // Only the rules with the highest priority count, as in `counting_candidates`.
      const highest = Math.max(...fitting.map((rule) => rule.priority));
      const found = fitting.filter((rule) => rule.priority === highest);
      const byKey = new Map<string, { result: StoredRuleResult; rules: RuleRecord[] }>();
      for (const rule of [...found].sort((a, b) => a.name.localeCompare(b.name)))
        for (const result of rule.results) {
          const match = byKey.get(result.key) ?? { result, rules: [] };
          match.rules.push(rule);
          byKey.set(result.key, match);
        }
      const matches = [...byKey.values()].map(({ result, rules: own }): ProposalMatch => {
        const single = own.filter((rule) => rule.results.length === 1);
        return {
          key: result.key,
          action: result.action,
          table: result.table,
          label: result.label,
          level: single.some((rule) => rule.level === 'sure') ? 'sure' : single.length > 0 ? 'suggestion' : 'choice',
          record: this.recordOf(id, result),
          rules: own.map((rule) => ({
            id: rule.id,
            name: rule.name,
            lines: rule.conditions.map((condition) => reasonOf(condition, names)),
          })),
        };
      });
      out.set(id, matches);
    }
    return out;
  }

  /** Makes the record of a match, or ignores the transaction for a match of Ignore. */
  private apply(transactionId: number, match: ProposalMatch): Result<unknown> {
    if (match.action === 'ignore' || match.table === null) {
      const { ignored } = this.must(this.transactions.ignore([transactionId]));
      return ignored > 0 ? { ok: true, data: null } : { ok: false, issues: [{ message: errorNoProposal }] };
    }
    const defaults = this.links.defaults(transactionId, match.table);
    if (!defaults.ok) return defaults;
    return this.links.create(transactionId, match.table, { ...defaults.data, ...match.record });
  }

  /**
   * The values of a result as a record of its table made of a transaction takes them: a dividend takes the stock
   * whose ticker is the asset of the transaction.
   */
  private recordOf(transactionId: number, result: StoredRuleResult): Record<string, unknown> {
    if (result.action === 'ignore' || result.table === null) return {};
    if (result.table === 'dividends') return { stock: this.stockOf(transactionId) };
    return RECORD_VALUES[result.table](result);
  }

  /** The ticker of the stock whose ticker is the asset of a transaction; empty text without one. */
  private stockOf(transactionId: number): string {
    const asset = this.transactions.statusOf(transactionId)?.bank_asset?.trim();
    return (asset && this.stocks.findByTicker(asset)?.ticker) || '';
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

  /** The pairs of the transactions and the enabled rules that fit them. */
  private pairs(rows: TransactionDto[], rules: RuleRecord[]): CandidateInsert[] {
    const enabled = rules.filter((rule) => rule.enabled);
    if (enabled.length === 0 || rows.length === 0) return [];
    return this.subjects(rows).flatMap((transaction) =>
      enabled
        .filter((rule) => rule.conditions.every((condition) => fits(condition, transaction)))
        .map((rule) => ({ transaction_id: transaction.id, rule_id: rule.id })),
    );
  }

  /**
   * Writes the candidates of the transactions again, against every rule.
   * @param ids - the transactions an import wrote.
   */
  private refreshTransactions(ids: number[]): void {
    if (ids.length === 0) return;
    this.candidates.delete({ oneOf: [{ column: 'transaction_id', values: ids }] });
    const rows = this.transactionRows.export({ selection: ids, sort: [] });
    this.candidates.insertNew(this.pairs(rows, this.rules.all()));
  }

  /**
   * Writes the candidates of the rules again, against every transaction; a disabled rule gets none.
   * @param ids - the rules that were written.
   */
  private refreshRules(ids: number[]): void {
    if (ids.length === 0) return;
    this.candidates.delete({ oneOf: [{ column: 'rule_id', values: ids }] });
    const rules = this.rules.all(ids);
    if (!rules.some((rule) => rule.enabled)) return;
    const rows = this.transactionRows.export({ selection: {}, sort: [] });
    this.candidates.insertNew(this.pairs(rows, rules));
  }
}
