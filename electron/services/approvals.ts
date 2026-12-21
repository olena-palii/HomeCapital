import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { ApprovalSource, Relation, Replaced, ReplacedItem, Repository, approvalItems, approvals } from '@db';
import { inTransaction } from './core';
import type { Result, Transact } from './core';
import type { LinkTable, TransactionLinkService, TransactionRecordRow, TransferDirection } from './transaction-links';
import type { ApprovalMark, ApprovedSource, TransactionService } from './transactions';

export type { ApprovalSource };

type ApprovalRow = InferSelectModel<typeof approvals>;
type ItemRow = InferSelectModel<typeof approvalItems>;

export type ApprovedMatch = {
  rules: { id: number; name: string }[];
  previous_category_id?: number;
  kept?: boolean;
  replaced?: Replaced;
};

export type ApprovedMatches = Map<number, ApprovedMatch>;

export type ApprovalSelection = Parameters<TransactionService['ignore']>[0];

export type UndoApprovalCounts = {
  undone: number;
  restored: number;
  linked: number;
  edited: number;
  recategorized: number;
  replaced: number;
  kept: number;
  manual: number;
  records: Relation[];
};

export type UndoneApprovals = UndoApprovalCounts & {
  status: 'pending' | 'approved';
};

export type TransactionApproval = {
  approval_id: number;
  approved_at: number;
  source: ApprovalSource;
  rules: string[];
  edited: boolean;
};

export type StandingApproval = TransactionApproval & {
  action: ItemRow['action'];
  rule_refs: { id: number; name: string }[];
  previous_category_id: number | null;
  record: { table: LinkTable; id: number; direction: TransferDirection | null } | null;
};

type LiveItem = { item: ItemRow; record: TransactionRecordRow };

export type UndoneAnswer = { transaction_id: number; expense_id: number; category_id: number };

const replacedOf = (match: ApprovedMatch | undefined) => (match?.replaced ? JSON.stringify(match.replaced) : null);

const ANSWERS: ItemRow['action'][] = ['category', 'kept'];

const madeRecord = (item: ItemRow) => item.action === 'made' || item.action === 'replaced';

const isAnswerItem = (item: ItemRow) => ANSWERS.includes(item.action);

function lastOf<T>(all: T[], itemOf: (each: T) => ItemRow): T[] {
  const last = new Map<number, T>();
  for (const each of all) {
    const item = itemOf(each);
    if (isAnswerItem(item) || !last.has(item.transaction_id)) last.set(item.transaction_id, each);
  }
  return [...last.values()];
}

const isEdited = ({ item, record }: LiveItem) => record.updated_at !== item.written_at;

type UndoPlan = {
  counts: UndoApprovalCounts;
  made: LiveItem[];
  ignored: ItemRow[];
  answers: LiveItem[];
  kept: ItemRow[];
  replaced: ItemRow[];
};

const EMPTY_REPLACED = '{"records":[],"ignored":null}';

const replacedBy = (item: ItemRow): Replaced => JSON.parse(item.replaced ?? EMPTY_REPLACED) as Replaced;

const writtenAtThatNeverMatches = (updatedAt: number | null) => (updatedAt === null ? 0 : null);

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

  private reopen: (answers: UndoneAnswer[], bank: number[]) => void = () => undefined;

  setReopening(reopen: (answers: UndoneAnswer[], bank: number[]) => void): void {
    this.reopen = reopen;
  }

  record(approved: ApprovedMatches, source: ApprovalSource): number | null {
    if (approved.size === 0) return null;
    const ids = [...approved.keys()];
    const at = Math.floor(this.now().getTime() / 1000);
    const [approval] = this.approvalRows.insert([{ source, created_at: at }]).inserted;
    const oneRecordOf = new Map(this.links.recordsOf(ids).map((row) => [row.transaction_id, row]));
    const ignored = new Map(
      this.transactions.statusesOf(ids.filter((id) => !oneRecordOf.has(id))).map((row) => [row.id, row.ignored_at]),
    );
    const isKept = (id: number) => approved.get(id)?.kept === true;
    const isAnswer = (id: number) => approved.get(id)?.previous_category_id !== undefined || isKept(id);
    const answered = ids.filter(isAnswer);
    const makers = new Map(
      this.liveOf(answered)
        .filter(({ item }) => madeRecord(item))
        .map(({ item }) => [item.transaction_id, item]),
    );
    const madeAnew = ids.filter((id) => !isAnswer(id));
    this.itemRows.delete({ oneOf: [{ column: 'transaction_id', values: madeAnew }] });
    this.itemRows.delete({
      oneOf: [
        { column: 'transaction_id', values: answered },
        { column: 'action', values: ANSWERS },
      ],
    });
    this.itemRows.insertNew(
      [...approved].map(([id, { rules, previous_category_id }]) => {
        const record = oneRecordOf.get(id);
        const answer = isAnswer(id);
        const keepsCategory = answer && !isKept(id) && rules.length === 0;
        return {
          approval_id: approval.id,
          transaction_id: id,
          action: isKept(id) ? 'kept' : answer ? 'category' : approved.get(id)?.replaced ? 'replaced' : 'made',
          previous_category_id: previous_category_id ?? null,
          record_key: record?.id ?? null,
          rules: keepsCategory ? (makers.get(id)?.rules ?? []) : rules,
          written_at: record ? record.updated_at : (ignored.get(id) ?? null),
          replaced: replacedOf(approved.get(id)),
        };
      }),
    );
    return approval.id;
  }

  keeping<T>(transactionIds: number[], write: () => T): T {
    const before = this.reachedFrom(transactionIds).filter((each) => !isEdited(each));
    const unedited = new Set(before.map(({ item }) => item.id));
    const out = write();
    for (const { item, record } of this.liveOf(before.map(({ item: each }) => each.transaction_id)))
      if (unedited.has(item.id) && record.updated_at !== item.written_at)
        this.itemRows.update([item.id], { written_at: record.updated_at });
    return out;
  }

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

  undoCounts(selection: ApprovalSelection, options: { edited?: boolean } = {}): UndoApprovalCounts {
    return this.plan(selection, options.edited === true).counts;
  }

  undo(selection: ApprovalSelection, options: { edited?: boolean } = {}): Result<UndoneApprovals> {
    try {
      return inTransaction(this.transact, () => {
        const { counts, made, ignored, answers, kept, replaced } = this.plan(selection, options.edited === true);
        this.links.deleteRecords(made.map(({ record }) => record));
        this.transactions.restore(ignored.map((item) => item.transaction_id));
        const withDeletedRecord = made.map(({ item }) => item.transaction_id);
        this.itemRows.delete({ oneOf: [{ column: 'transaction_id', values: withDeletedRecord }] });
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
        const shown = this.transactions.shownStatuses(answers.map(({ item }) => item.transaction_id));
        const everyUndoneStaysApproved =
          answers.length > 0 &&
          answers.length === counts.undone &&
          [...shown.values()].every(({ status }) => status === 'approved');
        return { ok: true, data: { ...counts, status: everyUndoneStaysApproved ? 'approved' : 'pending' } };
      });
    } catch (error) {
      return { ok: false, issues: [{ message: error instanceof Error ? error.message : String(error) }] };
    }
  }

  of(transactionId: number): TransactionApproval | null {
    const standing = this.standingOf(transactionId);
    const last = standing[standing.length - 1];
    if (!last) return null;
    const { approval_id, approved_at, source, rules, edited } = last;
    return { approval_id, approved_at, source, rules, edited };
  }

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
        rule_refs: item.rules.map(({ id, name }) => ({ id, name })),
        previous_category_id: item.previous_category_id,
        record: each
          ? { table: each.record.table, id: each.record.record_id, direction: each.record.direction ?? null }
          : null,
      };
    });
  }

  ruleChoices(): { id: number; name: string }[] {
    const names = new Map<number, string>();
    for (const item of this.standing()) for (const { id, name } of item.rules) names.set(id, name);
    return [...names].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);
  }

  removeAll(): void {
    this.approvalRows.delete({});
  }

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

  private standing(transactionIds?: number[]): ItemRow[] {
    return lastOf(this.holding(transactionIds), (item) => item);
  }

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

  private plan(selection: ApprovalSelection, edited: boolean): UndoPlan {
    const ids = this.transactions.selectedIds(selection);
    const selected = lastOf(this.liveOf(ids), ({ item }) => item);
    const own = new Set(selected.map(({ item }) => item.transaction_id));
    const groups = this.groupsOf(selected.filter(({ item }) => madeRecord(item)));
    const mayUndoGroup = (group: LiveItem[]) => edited || !group.some(isEdited);
    const made = groups.filter(mayUndoGroup).flat();
    const withDeletedRecord = new Set(made.map(({ item }) => item.transaction_id));
    const answers = selected.filter(
      (each) =>
        each.item.action === 'category' &&
        !withDeletedRecord.has(each.item.transaction_id) &&
        each.item.previous_category_id !== null &&
        (edited || !isEdited(each)),
    );
    const standing = this.standing(ids);
    const kept = standing.filter((item) => item.action === 'kept');
    const undone = new Set([
      ...withDeletedRecord,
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
          itemOf(each, row.id, each.edited ? writtenAtThatNeverMatches(row.updated_at) : row.updated_at),
        ),
      );
    }
  }

  private linkedMade(rows: TransactionRecordRow[]): LiveItem[] {
    const out = new Map<number, LiveItem>();
    const own = new Set(rows.map((row) => row.id));
    let last = rows;
    while (last.length > 0) {
      const dependents = this.links.dependentsOf(last);
      const keys = new Set(dependents.map((each) => `${each.table}|${each.record_id}|${each.transaction_id}`));
      const found = this.liveOf([...new Set(dependents.map((each) => each.transaction_id))]).filter(
        ({ item, record }) =>
          madeRecord(item) &&
          !own.has(record.id) &&
          !out.has(record.id) &&
          keys.has(`${record.table}|${record.record_id}|${record.transaction_id}`),
      );
      for (const each of found) out.set(each.record.id, each);
      last = found.map(({ record }) => record);
    }
    return [...out.values()];
  }

  private groupsOf(items: LiveItem[]): LiveItem[][] {
    const all = new Map(items.map((each) => [each.record.id, each]));
    const unionFindParents = new Map(items.map((each) => [each.record.id, each.record.id]));
    const rootOf = (id: number): number => {
      let root = id;
      while (unionFindParents.get(root) !== root) root = unionFindParents.get(root) as number;
      unionFindParents.set(id, root);
      return root;
    };
    let last = items;
    while (last.length > 0) {
      const dependents = this.links.dependentsOf(last.map(({ record }) => record));
      const found = new Map(
        this.liveOf([...new Set(dependents.map((each) => each.transaction_id))])
          .filter(({ item }) => madeRecord(item))
          .map((each) => [`${each.record.table}|${each.record.record_id}|${each.record.transaction_id}`, each]),
      );
      last = [];
      for (const { of, table, record_id, transaction_id } of dependents) {
        const each = found.get(`${table}|${record_id}|${transaction_id}`);
        if (!each) continue;
        const id = each.record.id;
        if (!all.has(id)) {
          all.set(id, each);
          unionFindParents.set(id, id);
          last.push(each);
        }
        unionFindParents.set(rootOf(id), rootOf(of));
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
