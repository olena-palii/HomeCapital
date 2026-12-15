import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { ApprovalSource, Relation, Replaced, ReplacedItem, Repository, approvalItems, approvals } from '@db';
import { inTransaction } from './core';
import type { Result, Transact } from './core';
import type { LinkTable, TransactionLinkService, TransactionRecordRow, TransferDirection } from './transaction-links';
import type { ApprovalMark, ApprovedSource, TransactionService } from './transactions';

export type { ApprovalSource };

type ApprovalRow = InferSelectModel<typeof approvals>;
type ItemRow = InferSelectModel<typeof approvalItems>;

/** What an approval did with a transaction: the rules of the match that did it, and whether it answered a review. */
export type ApprovedMatch = {
  /** None for the answer of a review that keeps the category, and for Keep as is. */
  rules: { id: number; name: string }[];
  /** Of the answer of a review of a vacation: the category the expense had before it. */
  previous_category_id?: number;
  /** Keep as is of a review of the bank: the record, or Ignore, stays. */
  kept?: boolean;
  /** An option of a review of the bank: what it took back of the transaction before it made the record. */
  replaced?: Replaced;
};

/** The transactions an approval took out of Pending. */
export type ApprovedMatches = Map<number, ApprovedMatch>;

/** Transactions picked on a page: ids, or the filters of `TransactionService.list` with the rows left out. */
export type ApprovalSelection = Parameters<TransactionService['ignore']>[0];

/** What an undo of approvals does. */
export type UndoApprovalCounts = {
  /** Transactions whose last approval is undone, the linked ones too: they go back to Pending. */
  undone: number;
  /** Of them, those Approve ignored. */
  restored: number;
  /** Of them, those outside the selection. */
  linked: number;
  /** Edited records deleted. */
  edited: number;
  /** Transactions whose answer of a review is undone: the expense stays and gets its previous category back. */
  recategorized: number;
  /** The records an answer of a review of the bank replaced, made again. */
  replaced: number;
  /** Selected transactions that stay because a record was edited, or the previous category is gone. */
  kept: number;
  /** Selected transactions whose records were made by hand. */
  manual: number;
  /** The records deleted, per table; a side of a transfer in `transfer_sides`. */
  records: Relation[];
};

/** What an undo did, and the status its transactions have after it. */
export type UndoneApprovals = UndoApprovalCounts & {
  /** `approved` when every undone transaction stays so, as no review opened again; `pending` otherwise. */
  status: 'pending' | 'approved';
};

/** The approval of a transaction, for its details. */
export type TransactionApproval = {
  approval_id: number;
  approved_at: number;
  /** Who approved it: the user, or a rule with auto approval. */
  source: ApprovalSource;
  /** The names the rules had. */
  rules: string[];
  /** Whether the user wrote its record after the approval. */
  edited: boolean;
};

/** An approval of a transaction that still holds, for its history. */
export type StandingApproval = TransactionApproval & {
  /** `made` for what made the record or ignored the transaction, `category` for the answer of a review. */
  action: ItemRow['action'];
  /** The record it made or answered about; none for Ignore. */
  record: { table: LinkTable; id: number; direction: TransferDirection | null } | null;
};

/** An item whose record exists, with that record. */
type LiveItem = { item: ItemRow; record: TransactionRecordRow };

/** An undone answer of a review: the expense and the category it gets back. */
export type UndoneAnswer = { transaction_id: number; expense_id: number; category_id: number };

/** The JSON of what an option of a review of the bank replaced; none for another approval. */
const replacedOf = (match: ApprovedMatch | undefined) => (match?.replaced ? JSON.stringify(match.replaced) : null);

/** The actions of an answer of a review, which leaves the record as it was made. */
const ANSWERS: ItemRow['action'][] = ['category', 'kept'];

/** Whether an item is of what made a record: Approve, or an option of a review of the bank. */
const isMaker = (item: ItemRow) => item.action === 'made' || item.action === 'replaced';

/** Whether an item is of an answer of a review. */
const isAnswerItem = (item: ItemRow) => ANSWERS.includes(item.action);

/** Of the items of each transaction the one of its last approval: the answer of a review before what made the record. */
function lastOf<T>(all: T[], itemOf: (each: T) => ItemRow): T[] {
  const last = new Map<number, T>();
  for (const each of all) {
    const item = itemOf(each);
    if (isAnswerItem(item) || !last.has(item.transaction_id)) last.set(item.transaction_id, each);
  }
  return [...last.values()];
}

/** Whether the user wrote a record after its approval; what `keeping` runs leaves no such mark. */
const isEdited = ({ item, record }: LiveItem) => record.updated_at !== item.written_at;

/**
 * What an undo deletes, restores, gives its previous category, makes again, and asks about again, with its counts:
 * `kept` are the items of Keep as is, `replaced` those of an option of a review of the bank.
 */
type UndoPlan = {
  counts: UndoApprovalCounts;
  made: LiveItem[];
  ignored: ItemRow[];
  answers: LiveItem[];
  kept: ItemRow[];
  replaced: ItemRow[];
};

/** What an item of an option of a review of the bank replaced. */
const replacedBy = (item: ItemRow): Replaced =>
  JSON.parse(item.replaced ?? '{"records":[],"ignored":null}') as Replaced;

/**
 * What each Approve did, and its undo. The only writer of `approvals` and `approval_items`. What an approval made is
 * read from them, what is linked to it from the records at the time of the undo; records are deleted only through
 * `TransactionLinkService`. A transaction has an item of what made its record or ignored it, and one of the last
 * answer of a review of it: while the answer holds, it is the last approval, which every read tells of and an undo
 * takes back first.
 */
export class ApprovalService {
  constructor(
    private readonly approvalRows: Repository<ApprovalRow, InferInsertModel<typeof approvals>>,
    private readonly itemRows: Repository<ItemRow, InferInsertModel<typeof approvalItems>>,
    private readonly transactions: TransactionService,
    private readonly links: TransactionLinkService,
    private readonly transact: Transact,
    private readonly now: () => Date = () => new Date(),
  ) {
    transactions.setApprovedSource(
      (filter) => this.approvedBy(filter),
      (ids) => this.marksOf(ids),
    );
    links.setFollowing((ids, write) => this.keeping(ids, write));
  }

  /**
   * Gives expenses their previous categories and opens their reviews again, and opens the reviews of the bank of
   * transactions again; nothing until a source is set.
   */
  private reopen: (answers: UndoneAnswer[], bank: number[]) => void = () => undefined;

  /**
   * Sets what undoes the answers of reviews: `ProposalService`, which sets it, writes the reviews.
   * @param reopen - given the undone answers of reviews of a vacation, and the transactions whose answer of a review
   * of the bank is undone; throws when an expense cannot take its category.
   */
  setReopening(reopen: (answers: UndoneAnswer[], bank: number[]) => void): void {
    this.reopen = reopen;
  }

  /**
   * Remembers an approval, once everything it writes is written. Not listed in `methods`: `ProposalService` calls it
   * in the database transaction of the approval.
   * @param approved - the transactions it gave a record, ignored, or answered the review of. An answer of no rule, which
   * keeps the category, is told by the rules of the approval that made the expense.
   * @param source - `auto` when a rule with auto approval made it.
   * @returns the id of the approval; none when it did nothing.
   */
  record(approved: ApprovedMatches, source: ApprovalSource): number | null {
    if (approved.size === 0) return null;
    const ids = [...approved.keys()];
    const at = Math.floor(this.now().getTime() / 1000);
    const [approval] = this.approvalRows.insert([{ source, created_at: at }]).inserted;
    // Approve takes a transaction without records, or a review of its one record: so it has one.
    const records = new Map(this.links.recordsOf(ids).map((row) => [row.transaction_id, row]));
    const ignored = new Map(
      this.transactions.statusesOf(ids.filter((id) => !records.has(id))).map((row) => [row.id, row.ignored_at]),
    );
    const isKept = (id: number) => approved.get(id)?.kept === true;
    const isAnswer = (id: number) => approved.get(id)?.previous_category_id !== undefined || isKept(id);
    const answered = ids.filter(isAnswer);
    const makers = new Map(
      this.liveOf(answered)
        .filter(({ item }) => isMaker(item))
        .map(({ item }) => [item.transaction_id, item]),
    );
    // A new record leaves nothing of the approvals before it, and an answer takes the place of the answer before it.
    this.itemRows.delete({ oneOf: [{ column: 'transaction_id', values: ids.filter((id) => !isAnswer(id)) }] });
    this.itemRows.delete({
      oneOf: [
        { column: 'transaction_id', values: answered },
        { column: 'action', values: ANSWERS },
      ],
    });
    this.itemRows.insertNew(
      [...approved].map(([id, { rules, previous_category_id }]) => {
        const record = records.get(id);
        const answer = isAnswer(id);
        return {
          approval_id: approval.id,
          transaction_id: id,
          action: isKept(id) ? 'kept' : answer ? 'category' : approved.get(id)?.replaced ? 'replaced' : 'made',
          previous_category_id: previous_category_id ?? null,
          record_key: record?.id ?? null,
          rules: answer && !isKept(id) && rules.length === 0 ? (makers.get(id)?.rules ?? []) : rules,
          written_at: record ? record.updated_at : (ignored.get(id) ?? null),
          replaced: replacedOf(approved.get(id)),
        };
      }),
    );
    return approval.id;
  }

  /**
   * Runs a write that also writes records approved earlier without the user, such as a transfer that gets its other
   * side from Approve, or a record that follows its changed transaction: those that were not edited before it are not
   * edited by it. Not listed in `methods`.
   * @param transactionIds - the transactions whose records it writes, made by Approve or by hand.
   * @param write - the write.
   * @returns what `write` returns.
   */
  keeping<T>(transactionIds: number[], write: () => T): T {
    const before = this.reachedFrom(transactionIds).filter((each) => !isEdited(each));
    const unedited = new Set(before.map(({ item }) => item.id));
    const out = write();
    for (const { item, record } of this.liveOf(before.map(({ item: each }) => each.transaction_id)))
      if (unedited.has(item.id) && record.updated_at !== item.written_at)
        this.itemRows.update([item.id], { written_at: record.updated_at });
    return out;
  }

  /**
   * Takes back what a transaction is, for an option of a review of the bank, as `undo` with its edited records takes
   * back its last approval, also of a record made by hand: its record is deleted, with the refunds, the fees, and the
   * other side of a transfer Approve linked to it, which go back to Pending; those made by hand stay without the link.
   * An ignored transaction is restored. Not listed in `methods`: `ProposalService` calls it in the database transaction
   * of the answer.
   * @param transactionId - the transaction.
   * @returns its records with their values and their approval items, or of an ignored one the items of its Ignore.
   * @throws Error when a record cannot be deleted.
   */
  takeBack(transactionId: number): Replaced {
    const rows = this.links.recordsOf([transactionId]);
    const live = this.liveOf([transactionId]);
    const itemOf = (each: LiveItem): ReplacedItem => ({
      approval_id: each.item.approval_id,
      action: each.item.action === 'category' ? 'category' : 'made',
      previous_category_id: each.item.previous_category_id,
      rules: each.item.rules,
      edited: isEdited(each),
    });
    const records = rows.map((record) => ({
      ...this.links.snapshotOf(record),
      items: live.filter((each) => each.record.id === record.id && each.item.action !== 'kept').map(itemOf),
    }));
    const status = this.transactions.statusesOf([transactionId])[0];
    const ignored =
      status?.status === 'ignored'
        ? {
            items: this.holding([transactionId])
              .filter((item) => item.record_key === null && item.action !== 'kept')
              .map((item) => ({
                approval_id: item.approval_id,
                action: 'made' as const,
                previous_category_id: null,
                rules: item.rules,
                edited: false,
              })),
          }
        : null;
    const linked = this.linkedMade(rows);
    this.links.deleteRecords([...rows, ...linked.map(({ record }) => record)]);
    this.itemRows.delete({
      oneOf: [
        {
          column: 'transaction_id',
          values: [transactionId, ...linked.map(({ item }) => item.transaction_id)],
        },
      ],
    });
    if (ignored) this.transactions.restore([transactionId]);
    return { records, ignored };
  }

  /**
   * What `undo` of the selection would do. Writes nothing.
   * @param selection - ids, or the filters of the list with `excludeIds`.
   * @param options - `edited`: as of `undo`.
   */
  undoCounts(selection: ApprovalSelection, options: { edited?: boolean } = {}): UndoApprovalCounts {
    return this.plan(selection, options.edited === true).counts;
  }

  /**
   * Takes back the last approval of each selected transaction, in one database transaction, all of them or none:
   * deletes the record Approve made, restores the transaction it ignored, or gives the expense of an answered review its
   * previous category and opens the review again.
   * The refunds, the fees, and the other side of a transfer linked to them now go too, when Approve made them. A
   * record made by hand stays, and so does one edited after its approval, with those that would go with it, and an
   * expense whose previous category was deleted.
   * @param selection - ids, or the filters of the list with `excludeIds`.
   * @param options - `edited`: takes back the approvals of the edited records too.
   * @returns what was done and the status after it, or why a record cannot be deleted or cannot take its previous category.
   */
  undo(selection: ApprovalSelection, options: { edited?: boolean } = {}): Result<UndoneApprovals> {
    try {
      return inTransaction(this.transact, () => {
        const { counts, made, ignored, answers, kept, replaced } = this.plan(selection, options.edited === true);
        this.links.deleteRecords(made.map(({ record }) => record));
        this.transactions.restore(ignored.map((item) => item.transaction_id));
        // The answers go with the record they are about.
        this.itemRows.delete({
          oneOf: [{ column: 'transaction_id', values: made.map(({ item }) => item.transaction_id) }],
        });
        this.itemRows.delete([...ignored, ...kept, ...answers.map(({ item }) => item)].map((item) => item.id));
        for (const item of replaced) this.makeAgain(item);
        const bank = [...kept, ...replaced].map((item) => item.transaction_id);
        if (answers.length > 0 || bank.length > 0)
          this.keeping(
            answers.map(({ item }) => item.transaction_id),
            () =>
              this.reopen(
                answers.map(({ item, record }) => ({
                  transaction_id: item.transaction_id,
                  expense_id: record.record_id,
                  category_id: item.previous_category_id as number,
                })),
                bank,
              ),
          );
        // A transaction without its record, or not ignored any more, is pending; one with its expense by its review.
        const shown = this.transactions.shownStatuses(answers.map(({ item }) => item.transaction_id));
        const stay =
          answers.length > 0 &&
          answers.length === counts.undone &&
          [...shown.values()].every(({ status }) => status === 'approved');
        return { ok: true, data: { ...counts, status: stay ? 'approved' : 'pending' } };
      });
    } catch (error) {
      return { ok: false, issues: [{ message: error instanceof Error ? error.message : String(error) }] };
    }
  }

  /**
   * The last approval of a transaction, also while a review of it is open.
   * @param transactionId - the transaction.
   * @returns its time, its rules, and whether the record was edited; none for a transaction pending, approved or
   * ignored by hand.
   */
  of(transactionId: number): TransactionApproval | null {
    const standing = this.standingOf(transactionId);
    const last = standing[standing.length - 1];
    if (!last) return null;
    const { approval_id, approved_at, source, rules, edited } = last;
    return { approval_id, approved_at, source, rules, edited };
  }

  /**
   * Every approval of a transaction that still holds: what made its record or ignored it, then the answer of a review
   * of the record, which is its last approval. Not listed in `methods`: `TransactionHistoryService` reads them.
   * @param transactionId - the transaction.
   * @returns each with its time, its source, its rules, its record, and whether the record was edited after it.
   */
  standingOf(transactionId: number): StandingApproval[] {
    const items = this.holding([transactionId]).sort(
      (a, b) => Number(isAnswerItem(a)) - Number(isAnswerItem(b)) || a.id - b.id,
    );
    if (items.length === 0) return [];
    const approvals = new Map(
      this.approvalRows
        .export({ selection: [...new Set(items.map((item) => item.approval_id))], sort: [] })
        .map((approval) => [approval.id, approval]),
    );
    const live = new Map(this.liveOf([transactionId]).map((each) => [each.item.id, each]));
    return items.map((item) => {
      const approval = approvals.get(item.approval_id) as ApprovalRow;
      const each = live.get(item.id);
      return {
        approval_id: approval.id,
        approved_at: approval.created_at,
        source: approval.source,
        rules: item.rules.map((rule) => rule.name),
        edited: each !== undefined && isEdited(each),
        action: item.action,
        record: each
          ? { table: each.record.table, id: each.record.record_id, direction: each.record.direction ?? null }
          : null,
      };
    });
  }

  /** The rules whose last approvals still hold for any transaction, A to Z, each by its name of the last approval. */
  ruleChoices(): { id: number; name: string }[] {
    const names = new Map<number, string>();
    for (const item of this.standing()) for (const { id, name } of item.rules) names.set(id, name);
    return [...names].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);
  }

  /** Deletes every approval; not their records. Not listed in `methods`: Remove All Data calls it. */
  removeAll(): void {
    this.approvalRows.delete({});
  }

  /** The transactions whose last approval is any of the approvals, of any of the rules, and of the source. */
  private approvedBy({ approvalIds, ruleIds, source }: Parameters<ApprovedSource>[0]): number[] {
    const rules = new Set(ruleIds);
    const ofSource = source && new Set(this.approvalRows.find({ source }).map((approval) => approval.id));
    const approvals = approvalIds?.length ? new Set(approvalIds) : undefined;
    const ids =
      approvals &&
      this.itemRows
        .export({ selection: { oneOf: [{ column: 'approval_id', values: [...approvals] }] }, sort: [] })
        .map((item) => item.transaction_id);
    return this.standing(ids)
      .filter((item) => !approvals || approvals.has(item.approval_id))
      .filter((item) => !ofSource || ofSource.has(item.approval_id))
      .filter((item) => rules.size === 0 || item.rules.some((rule) => rules.has(rule.id)))
      .map((item) => item.transaction_id);
  }

  /** The source and the edit of the last approval of each of the transactions whose approval still holds. */
  private marksOf(ids: number[]): Map<number, ApprovalMark> {
    if (ids.length === 0) return new Map();
    const items = this.standing(ids);
    const sources = new Map(
      this.approvalRows
        .export({ selection: [...new Set(items.map((item) => item.approval_id))], sort: [] })
        .map((approval) => [approval.id, approval.source]),
    );
    const edited = new Set(
      this.liveOf(items.map((item) => item.transaction_id))
        .filter(isEdited)
        .map(({ item }) => item.id),
    );
    return new Map(
      items.map((item) => [
        item.transaction_id,
        { source: sources.get(item.approval_id) ?? 'manual', edited: edited.has(item.id) },
      ]),
    );
  }

  /**
   * The item of the last approval of each transaction that still holds: its record exists, or its transaction is
   * ignored since it.
   * @param transactionIds - only these transactions; every one when not given.
   */
  private standing(transactionIds?: number[]): ItemRow[] {
    return lastOf(this.holding(transactionIds), (item) => item);
  }

  /**
   * Every item that still holds, oldest first: its record exists, or its transaction is ignored since it.
   * @param transactionIds - only these transactions; every one when not given.
   */
  private holding(transactionIds?: number[]): ItemRow[] {
    const items = this.itemRows.export({
      selection: transactionIds ? { oneOf: [{ column: 'transaction_id', values: transactionIds }] } : {},
      sort: [{ column: 'id', order: 'asc' }],
    });
    const made = items.filter((item) => item.record_key !== null).map((item) => item.transaction_id);
    const records = new Set(this.links.recordsOf(made).map((row) => row.id));
    const ignored = new Map(
      this.transactions
        .statusesOf(items.filter((item) => item.record_key === null).map((item) => item.transaction_id))
        .map((row) => [row.id, row.ignored_at]),
    );
    return items.filter((item) =>
      item.record_key === null
        ? item.written_at !== null && ignored.get(item.transaction_id) === item.written_at
        : records.has(item.record_key),
    );
  }

  /** What an undo of the selection deletes, restores, and gives its previous category, and what stays. */
  private plan(selection: ApprovalSelection, edited: boolean): UndoPlan {
    const ids = this.transactions.selectedIds(selection);
    const selected = lastOf(this.liveOf(ids), ({ item }) => item);
    const own = new Set(selected.map(({ item }) => item.transaction_id));
    const groups = this.groupsOf(selected.filter(({ item }) => isMaker(item)));
    // An edited record stays with every record it would be undone together with.
    const made = groups.filter((group) => edited || !group.some(isEdited)).flat();
    const deleted = new Set(made.map(({ item }) => item.transaction_id));
    // An answered expense that is linked to a deleted record goes with it, and needs no category.
    const answers = selected.filter(
      (each) =>
        each.item.action === 'category' &&
        !deleted.has(each.item.transaction_id) &&
        each.item.previous_category_id !== null &&
        (edited || !isEdited(each)),
    );
    const standing = this.standing(ids);
    const kept = standing.filter((item) => item.action === 'kept');
    const undone = new Set([
      ...deleted,
      ...answers.map(({ item }) => item.transaction_id),
      ...kept.map((item) => item.transaction_id),
    ]);
    const ignored = standing.filter((item) => item.record_key === null && item.action !== 'kept');
    const replaced = [...made.map(({ item }) => item), ...ignored].filter((item) => item.action === 'replaced');
    const recorded = new Set(this.links.recordsOf(ids).map((row) => row.transaction_id));
    return {
      made,
      ignored,
      answers,
      kept,
      replaced,
      counts: {
        undone: made.length + answers.length + ignored.length + kept.length,
        restored: ignored.length,
        linked: made.filter(({ item }) => !own.has(item.transaction_id)).length,
        edited: made.filter(isEdited).length,
        recategorized: answers.length,
        replaced: replaced.reduce((sum, item) => sum + replacedBy(item).records.length, 0),
        kept: [...own].filter((id) => !undone.has(id)).length,
        manual: [...recorded].filter((id) => !own.has(id)).length,
        records: this.links.countsPerTable(made.map(({ record }) => record)),
      },
    };
  }

  /**
   * The items of transactions and of all that is linked to their records, also through a record made by hand, which
   * has no item itself.
   */
  private reachedFrom(transactionIds: number[]): LiveItem[] {
    const reached = new Set(transactionIds);
    let last = transactionIds;
    while (last.length > 0) {
      const dependents = this.links.dependentsOf(this.links.recordsOf(last));
      last = [...new Set(dependents.map((each) => each.transaction_id))].filter((id) => !reached.has(id));
      for (const id of last) reached.add(id);
    }
    return this.liveOf([...reached]);
  }

  /**
   * Makes again what an option of a review of the bank replaced, after its record is deleted: the records with their
   * values and their approval items, or the Ignore with its items. A record edited before the answer stays edited.
   */
  private makeAgain(item: ItemRow): void {
    const { records, ignored } = replacedBy(item);
    const id = item.transaction_id;
    const itemOf = (each: ReplacedItem, record_key: number | null, written_at: number | null) => ({
      approval_id: each.approval_id,
      transaction_id: id,
      action: each.action,
      previous_category_id: each.previous_category_id,
      record_key,
      rules: each.rules,
      written_at,
      replaced: null,
    });
    if (ignored) {
      this.transactions.ignore([id]);
      const at = this.transactions.statusesOf([id])[0]?.ignored_at ?? null;
      this.itemRows.insertNew(ignored.items.map((each) => itemOf(each, null, at)));
    }
    for (const record of records) {
      const row = this.links.remake(id, record);
      this.itemRows.insertNew(
        record.items.map((each) =>
          itemOf(each, row.id, each.edited ? (row.updated_at === null ? 0 : null) : row.updated_at),
        ),
      );
    }
  }

  /**
   * The items of the records Approve made that are linked to records now, and to the records of those; never one of
   * the records themselves, which the other side of a transfer links back to.
   */
  private linkedMade(rows: TransactionRecordRow[]): LiveItem[] {
    const out = new Map<number, LiveItem>();
    const own = new Set(rows.map((row) => row.id));
    let last = rows;
    while (last.length > 0) {
      const dependents = this.links.dependentsOf(last);
      const keys = new Set(dependents.map((each) => `${each.table}|${each.record_id}|${each.transaction_id}`));
      const found = this.liveOf([...new Set(dependents.map((each) => each.transaction_id))]).filter(
        ({ item, record }) =>
          isMaker(item) &&
          !own.has(record.id) &&
          !out.has(record.id) &&
          keys.has(`${record.table}|${record.record_id}|${record.transaction_id}`),
      );
      for (const each of found) out.set(each.record.id, each);
      last = found.map(({ record }) => record);
    }
    return [...out.values()];
  }

  /**
   * Items with those that go with them, in groups that are undone together: of the refunds, the fees, and the other
   * sides linked to their records now, and to the records of those, when Approve made them.
   * @param items - items of what made the records, one per transaction.
   */
  private groupsOf(items: LiveItem[]): LiveItem[][] {
    const all = new Map(items.map((each) => [each.record.id, each]));
    // Each record points at another one of its group, and the last one at itself.
    const parents = new Map(items.map((each) => [each.record.id, each.record.id]));
    const rootOf = (id: number): number => {
      let root = id;
      while (parents.get(root) !== root) root = parents.get(root) as number;
      parents.set(id, root);
      return root;
    };
    let last = items;
    while (last.length > 0) {
      const dependents = this.links.dependentsOf(last.map(({ record }) => record));
      const found = new Map(
        this.liveOf([...new Set(dependents.map((each) => each.transaction_id))])
          .filter(({ item }) => isMaker(item))
          .map((each) => [`${each.record.table}|${each.record.record_id}|${each.record.transaction_id}`, each]),
      );
      last = [];
      for (const { of, table, record_id, transaction_id } of dependents) {
        const each = found.get(`${table}|${record_id}|${transaction_id}`);
        if (!each) continue;
        const id = each.record.id;
        if (!all.has(id)) {
          all.set(id, each);
          parents.set(id, id);
          last.push(each);
        }
        parents.set(rootOf(id), rootOf(of));
      }
    }
    const groups = new Map<number, LiveItem[]>();
    for (const [id, each] of all) {
      const root = rootOf(id);
      const group = groups.get(root);
      if (group) group.push(each);
      else groups.set(root, [each]);
    }
    return [...groups.values()];
  }

  /** The items of transactions whose record exists: of one with an answered review both its items. */
  private liveOf(transactionIds: number[]): LiveItem[] {
    if (transactionIds.length === 0) return [];
    const items = this.itemRows.export({
      selection: { oneOf: [{ column: 'transaction_id', values: transactionIds }], notNull: ['record_key'] },
      sort: [],
    });
    const records = new Map(this.links.recordsOf(items.map((item) => item.transaction_id)).map((row) => [row.id, row]));
    return items.flatMap((item) => {
      const record = records.get(item.record_key as number);
      return record ? [{ item, record }] : [];
    });
  }
}
