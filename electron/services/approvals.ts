import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { FilterOptions, Relation, Repository, approvalItems, approvals } from '@db';
import { inTransaction } from './core';
import type { Result, Transact } from './core';
import type { TransactionLinkService, TransactionRecordRow } from './transaction-links';
import type { ApprovedSource, TransactionService } from './transactions';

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
  /** Changed records deleted. */
  changed: number;
  /** Selected transactions that stay because a record was changed. */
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
  /** The names the rules had. */
  rules: string[];
  /** Whether its record was written after the approval. */
  changed: boolean;
};

/** An approval of a selection, for the filter Approval: how many of its transactions it still holds for. */
export type ApprovalChoice = { id: number; approved_at: number; count: number };

/** An item whose record exists, with that record. */
type LiveItem = { item: ItemRow; record: TransactionRecordRow };

/** Whether a record was written after its approval. */
const isChanged = ({ item, record }: LiveItem) => record.updated_at !== item.written_at;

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
    transactions.setApprovedSource((filter) => this.approvedBy(filter));
  }

  /**
   * Remembers an approval, once everything it writes is written. Not listed in `methods`: `ProposalService` calls it
   * in the database transaction of the approval.
   * @param batch - whether it is of a selection.
   * @param approved - the transactions it gave a record or ignored, with the rules of their matches.
   * @returns the id of the approval; none when it did nothing.
   */
  record(batch: boolean, approved: ApprovedRules): number | null {
    if (approved.size === 0) return null;
    const ids = [...approved.keys()];
    const at = Math.floor(this.now().getTime() / 1000);
    const [approval] = this.approvalRows.insert([{ batch, created_at: at }]).inserted;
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
   * Runs a write of Approve that also writes records approved earlier, such as a transfer that gets its other side:
   * those that were not changed before it are not changed by it. Not listed in `methods`.
   * @param transactionId - the transaction approved earlier.
   * @param write - the write.
   * @returns what `write` returns.
   */
  keeping<T>(transactionId: number, write: () => T): T {
    const before = this.groupsOf(this.liveOf([transactionId]))
      .flat()
      .filter((each) => !isChanged(each));
    const out = write();
    for (const { item, record } of this.liveOf(before.map(({ item: each }) => each.transaction_id)))
      if (record.updated_at !== item.written_at) this.itemRows.update([item.id], { written_at: record.updated_at });
    return out;
  }

  /**
   * What `undo` of the selection would do. Writes nothing.
   * @param selection - ids, or the filters of the list with `excludeIds`.
   * @param options - `changed`: as of `undo`.
   */
  undoCounts(selection: ApprovalSelection, options: { changed?: boolean } = {}): UndoApprovalCounts {
    return this.plan(selection, options.changed === true).counts;
  }

  /**
   * Deletes the records Approve made of the selected transactions, and restores those it ignored, in one database
   * transaction: all of them or none.
   * The refunds, the fees, and the other side of a transfer linked to them now go too, when Approve made them. A
   * record made by hand stays, and so does one changed after its approval, with those that would go with it.
   * @param selection - ids, or the filters of the list with `excludeIds`.
   * @param options - `changed`: deletes the changed records too.
   * @returns what was done, or why a record cannot be deleted.
   */
  undo(selection: ApprovalSelection, options: { changed?: boolean } = {}): Result<UndoApprovalCounts> {
    try {
      return inTransaction(this.transact, () => {
        const { counts, live, ignored } = this.plan(selection, options.changed === true);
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
   * @returns its time, its rules, and whether the record was changed; none for a transaction pending, approved or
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
      rules: item.rules.map((rule) => rule.name),
      changed: live !== undefined && isChanged(live),
    };
  }

  /** The approvals of a selection that still hold for any transaction, newest first. */
  choices(): ApprovalChoice[] {
    const counts = new Map<number, number>();
    for (const item of this.standing({})) counts.set(item.approval_id, (counts.get(item.approval_id) ?? 0) + 1);
    return this.approvalRows
      .export({ selection: { filter: { batch: true } }, sort: [{ column: 'id', order: 'desc' }] })
      .flatMap(({ id, created_at }) => {
        const count = counts.get(id);
        return count === undefined ? [] : [{ id, approved_at: created_at, count }];
      });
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

  /** The transactions of any of the approvals and of any of the rules whose approval still holds. */
  private approvedBy({ approvalIds, ruleIds }: Parameters<ApprovedSource>[0]): number[] {
    const rules = new Set(ruleIds);
    return this.standing(approvalIds?.length ? { oneOf: [{ column: 'approval_id', values: approvalIds }] } : {})
      .filter((item) => rules.size === 0 || item.rules.some((rule) => rules.has(rule.id)))
      .map((item) => item.transaction_id);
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
  private plan(selection: ApprovalSelection, changed: boolean): UndoPlan {
    const ids = this.transactions.selectedIds(selection);
    const selected = this.liveOf(ids);
    const own = new Set(selected.map(({ item }) => item.transaction_id));
    const groups = this.groupsOf(selected);
    // A changed record stays with every record it would be undone together with.
    const live = groups.filter((group) => changed || !group.some(isChanged)).flat();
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
        changed: live.filter(isChanged).length,
        kept: [...own].filter((id) => !undone.has(id)).length,
        manual: [...recorded].filter((id) => !own.has(id)).length,
        records: this.links.countsPerTable(live.map(({ record }) => record)),
      },
    };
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
