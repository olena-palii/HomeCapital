import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { ApprovalSource, FilterOptions, Relation, Repository, approvalItems, approvals } from '@db';
import { inTransaction } from './core';
import type { Result, Transact } from './core';
import type { TransactionLinkService, TransactionRecordRow } from './transaction-links';
import type { ApprovalMark, ApprovedSource, TransactionService } from './transactions';

export type { ApprovalSource };

type ApprovalRow = InferSelectModel<typeof approvals>;
type ItemRow = InferSelectModel<typeof approvalItems>;

/** The transactions an approval took out of Pending, each with the rules of the match that did it. */
export type ApprovedRules = Map<number, { id: number; name: string }[]>;

/** Transactions picked on a page: ids, or the filters of `TransactionService.list` with the rows left out. */
export type ApprovalSelection = Parameters<TransactionService['ignore']>[0];

/** What an undo of approvals does. */
export type UndoApprovalCounts = {
  /** Transactions that go back to Pending, the linked ones too. */
  undone: number;
  /** Of them, those Approve ignored. */
  restored: number;
  /** Of them, those outside the selection. */
  linked: number;
  /** Edited records deleted. */
  edited: number;
  /** Selected transactions that stay because a record was edited. */
  kept: number;
  /** Selected transactions whose records were made by hand. */
  manual: number;
  /** The records deleted, per table; a side of a transfer in `transfer_sides`. */
  records: Relation[];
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

/** An item whose record exists, with that record. */
type LiveItem = { item: ItemRow; record: TransactionRecordRow };

/** Whether the user wrote a record after its approval; what `keeping` runs leaves no such mark. */
const isEdited = ({ item, record }: LiveItem) => record.updated_at !== item.written_at;

/** What an undo deletes and restores, with its counts. */
type UndoPlan = { counts: UndoApprovalCounts; live: LiveItem[]; ignored: ItemRow[] };

/**
 * What each Approve did, and its undo. The only writer of `approvals` and `approval_items`. What an approval made is
 * read from them, what is linked to it from the records at the time of the undo; records are deleted only through
 * `TransactionLinkService`.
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
   * Remembers an approval, once everything it writes is written. Not listed in `methods`: `ProposalService` calls it
   * in the database transaction of the approval.
   * @param approved - the transactions it gave a record or ignored, with the rules of their matches.
   * @param source - `auto` when a rule with auto approval made it.
   * @returns the id of the approval; none when it did nothing.
   */
  record(approved: ApprovedRules, source: ApprovalSource): number | null {
    if (approved.size === 0) return null;
    const ids = [...approved.keys()];
    const at = Math.floor(this.now().getTime() / 1000);
    const [approval] = this.approvalRows.insert([{ source, created_at: at }]).inserted;
    // Approve takes a transaction without records, so it has the one this approval made.
    const records = new Map(this.links.recordsOf(ids).map((row) => [row.transaction_id, row]));
    const ignored = new Map(
      this.transactions.statusesOf(ids.filter((id) => !records.has(id))).map((row) => [row.id, row.ignored_at]),
    );
    this.itemRows.delete({ oneOf: [{ column: 'transaction_id', values: ids }] });
    this.itemRows.insertNew(
      [...approved].map(([id, rules]) => {
        const record = records.get(id);
        return {
          approval_id: approval.id,
          transaction_id: id,
          record_key: record?.id ?? null,
          rules,
          written_at: record ? record.updated_at : (ignored.get(id) ?? null),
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
    const out = write();
    for (const { item, record } of this.liveOf(before.map(({ item: each }) => each.transaction_id)))
      if (record.updated_at !== item.written_at) this.itemRows.update([item.id], { written_at: record.updated_at });
    return out;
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
   * Deletes the records Approve made of the selected transactions, and restores those it ignored, in one database
   * transaction: all of them or none.
   * The refunds, the fees, and the other side of a transfer linked to them now go too, when Approve made them. A
   * record made by hand stays, and so does one edited after its approval, with those that would go with it.
   * @param selection - ids, or the filters of the list with `excludeIds`.
   * @param options - `edited`: deletes the edited records too.
   * @returns what was done, or why a record cannot be deleted.
   */
  undo(selection: ApprovalSelection, options: { edited?: boolean } = {}): Result<UndoApprovalCounts> {
    try {
      return inTransaction(this.transact, () => {
        const { counts, live, ignored } = this.plan(selection, options.edited === true);
        this.links.deleteRecords(live.map(({ record }) => record));
        this.transactions.restore(ignored.map((item) => item.transaction_id));
        this.itemRows.delete([...live.map(({ item }) => item.id), ...ignored.map((item) => item.id)]);
        return { ok: true, data: counts };
      });
    } catch (error) {
      return { ok: false, issues: [{ message: error instanceof Error ? error.message : String(error) }] };
    }
  }

  /**
   * The approval of a transaction.
   * @param transactionId - the transaction.
   * @returns its time, its rules, and whether the record was edited; none for a transaction pending, approved or
   * ignored by hand.
   */
  of(transactionId: number): TransactionApproval | null {
    const [item] = this.standing({ oneOf: [{ column: 'transaction_id', values: [transactionId] }] });
    if (!item) return null;
    const [approval] = this.approvalRows.find({ id: item.approval_id });
    const [live] = this.liveOf([transactionId]);
    return {
      approval_id: approval.id,
      approved_at: approval.created_at,
      source: approval.source,
      rules: item.rules.map((rule) => rule.name),
      edited: live !== undefined && isEdited(live),
    };
  }

  /** The rules whose approvals still hold for any transaction, A to Z, each by its name of the last approval. */
  ruleChoices(): { id: number; name: string }[] {
    const names = new Map<number, string>();
    for (const item of this.standing({})) for (const { id, name } of item.rules) names.set(id, name);
    return [...names].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);
  }

  /** Deletes every approval; not their records. Not listed in `methods`: Remove All Data calls it. */
  removeAll(): void {
    this.approvalRows.delete({});
  }

  /** The transactions of any of the approvals, of any of the rules, and of the source, whose approval still holds. */
  private approvedBy({ approvalIds, ruleIds, source }: Parameters<ApprovedSource>[0]): number[] {
    const rules = new Set(ruleIds);
    const ofSource = source && new Set(this.approvalRows.find({ source }).map((approval) => approval.id));
    return this.standing(approvalIds?.length ? { oneOf: [{ column: 'approval_id', values: approvalIds }] } : {})
      .filter((item) => !ofSource || ofSource.has(item.approval_id))
      .filter((item) => rules.size === 0 || item.rules.some((rule) => rules.has(rule.id)))
      .map((item) => item.transaction_id);
  }

  /** The source and the edit of the approval of each of the transactions whose approval still holds. */
  private marksOf(ids: number[]): Map<number, ApprovalMark> {
    if (ids.length === 0) return new Map();
    const items = this.standing({ oneOf: [{ column: 'transaction_id', values: ids }] });
    const sources = new Map(
      this.approvalRows
        .export({ selection: [...new Set(items.map((item) => item.approval_id))], sort: [] })
        .map((approval) => [approval.id, approval.source]),
    );
    const edited = new Set(
      this.liveOf(items.map((item) => item.transaction_id))
        .filter(isEdited)
        .map(({ item }) => item.transaction_id),
    );
    return new Map(
      items.map((item) => [
        item.transaction_id,
        { source: sources.get(item.approval_id) ?? 'manual', edited: edited.has(item.transaction_id) },
      ]),
    );
  }

  /** The items that still hold: their record exists, or their transaction is ignored since them. */
  private standing(filter: FilterOptions<ItemRow>): ItemRow[] {
    const items = this.itemRows.export({ selection: filter, sort: [{ column: 'id', order: 'asc' }] });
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

  /** What an undo of the selection deletes and restores, and what stays. */
  private plan(selection: ApprovalSelection, edited: boolean): UndoPlan {
    const ids = this.transactions.selectedIds(selection);
    const selected = this.liveOf(ids);
    const own = new Set(selected.map(({ item }) => item.transaction_id));
    const groups = this.groupsOf(selected);
    // An edited record stays with every record it would be undone together with.
    const live = groups.filter((group) => edited || !group.some(isEdited)).flat();
    const undone = new Set(live.map(({ item }) => item.transaction_id));
    const ignored = this.standing({
      oneOf: [{ column: 'transaction_id', values: ids }],
      filter: { record_key: null },
    });
    const recorded = new Set(this.links.recordsOf(ids).map((row) => row.transaction_id));
    return {
      live,
      ignored,
      counts: {
        undone: live.length + ignored.length,
        restored: ignored.length,
        linked: live.filter(({ item }) => !own.has(item.transaction_id)).length,
        edited: live.filter(isEdited).length,
        kept: [...own].filter((id) => !undone.has(id)).length,
        manual: [...recorded].filter((id) => !own.has(id)).length,
        records: this.links.countsPerTable(live.map(({ record }) => record)),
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
   * Items with those that go with them, in groups that are undone together: of the refunds, the fees, and the other
   * sides linked to their records now, and to the records of those, when Approve made them.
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
        this.liveOf([...new Set(dependents.map((each) => each.transaction_id))]).map((each) => [
          `${each.record.table}|${each.record.record_id}|${each.record.transaction_id}`,
          each,
        ]),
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

  /** The items of transactions whose record exists. */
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
