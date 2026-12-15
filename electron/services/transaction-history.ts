import type { ApprovalService, ApprovalSource, StandingApproval } from './approvals';
import type { LinkTable, LinkedRecord, TransactionLinkService } from './transaction-links';
import type { ImportHistoryEntry, TransactionService } from './transactions';

/** A record of a transaction as its history names it: by its present label, with its amount as its table stores it. */
export type HistoryRecord = { table: LinkTable; id: number; label: string; original_amount: number };

/** One entry of the history of a transaction: an import, a record and its approvals, or the ignore. */
export type TransactionHistoryEntry =
  | ({ kind: 'import'; at: number } & ImportHistoryEntry)
  | {
      kind: 'record';
      at: number;
      operation: 'created' | 'approved' | 'edited';
      record: HistoryRecord;
      /** None for `edited`. */
      source: ApprovalSource | null;
      /** The names the rules had. */
      rules: string[];
    }
  | { kind: 'ignored'; at: number; source: ApprovalSource; rules: string[] };

/** The place of an entry among those of one second: Edited, Approved, Created, Ignored, then the imports. */
const rank = (entry: TransactionHistoryEntry): number =>
  entry.kind === 'record'
    ? ['edited', 'approved', 'created'].indexOf(entry.operation)
    : entry.kind === 'ignored'
      ? 3
      : 4;

/** Whether an approval is about a record. */
const isOf = (approval: StandingApproval, record: LinkedRecord) =>
  approval.record !== null &&
  approval.record.table === record.table &&
  approval.record.id === record.id &&
  approval.record.direction === (record.direction ?? null);

/**
 * The history of a transaction, worked out from what is stored when it is read: the imports that wrote it, each of
 * its records with the approvals that still hold, and its ignore. Reads only.
 */
export class TransactionHistoryService {
  constructor(
    private readonly transactions: TransactionService,
    private readonly links: TransactionLinkService,
    private readonly approvals: ApprovalService,
  ) {}

  /**
   * The history of a transaction.
   * @param transactionId - the transaction.
   * @returns the entries, newest first; of one second Edited, Approved, Created, Ignored, then the imports. Empty for
   * an unknown transaction.
   */
  of(transactionId: number): TransactionHistoryEntry[] {
    const transaction = this.transactions.statusOf(transactionId);
    if (!transaction) return [];
    const records = this.links.records(transactionId);
    const standing = this.approvals.standingOf(transactionId);
    const entries: TransactionHistoryEntry[] = [];
    // The records newest first, so those of one second keep it.
    for (const record of records.ok ? [...records.data.records].reverse() : []) {
      const shown: HistoryRecord = {
        table: record.table,
        id: record.id,
        label: record.label,
        original_amount: record.original_amount,
      };
      const own = standing.filter((approval) => isOf(approval, record));
      const made = own.find((approval) => approval.action === 'made' || approval.action === 'replaced');
      // The mark of the last approval, as the badge Edited shows it; a record made by hand has none.
      const last = own[own.length - 1];
      if (last?.edited && record.updated_at !== null)
        entries.push({
          kind: 'record',
          at: record.updated_at,
          operation: 'edited',
          record: shown,
          source: null,
          rules: [],
        });
      const answer = own.find((approval) => approval.action === 'category' || approval.action === 'kept');
      if (answer)
        entries.push({
          kind: 'record',
          at: answer.approved_at,
          operation: 'approved',
          record: shown,
          source: answer.source,
          rules: answer.rules,
        });
      entries.push({
        kind: 'record',
        at: record.created_at,
        operation: 'created',
        record: shown,
        source: made?.source ?? 'manual',
        rules: made?.rules ?? [],
      });
    }
    if (transaction.ignored_at !== null) {
      // Ignore by hand leaves no approval.
      const ignore = standing.find((approval) => approval.record === null && approval.action !== 'kept');
      entries.push({
        kind: 'ignored',
        at: transaction.ignored_at,
        source: ignore?.source ?? 'manual',
        rules: ignore?.rules ?? [],
      });
    }
    for (const entry of this.transactions.history(transactionId))
      entries.push({ kind: 'import', at: entry.imported_at, ...entry });
    // A stable sort: those of one second and one rank keep the order above.
    return entries.sort((a, b) => b.at - a.at || rank(a) - rank(b));
  }
}
