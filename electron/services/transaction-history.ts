import type { ApprovalService, ApprovalSource, StandingApproval } from './approvals';
import type { LinkTable, LinkedRecord, TransactionLinkService } from './transaction-links';
import type { ImportHistoryEntry, TransactionService } from './transactions';

export type HistoryRecord = { table: LinkTable; id: number; label: string; original_amount: number };

export type TransactionHistoryEntry =
  | ({ kind: 'import'; at: number } & ImportHistoryEntry)
  | {
      kind: 'record';
      at: number;
      operation: 'created' | 'approved' | 'edited';
      record: HistoryRecord;
      source: ApprovalSource | null;
      rules: string[];
    }
  | { kind: 'ignored'; at: number; source: ApprovalSource; rules: string[] };

const rankWithinOneSecond = (entry: TransactionHistoryEntry): number =>
  entry.kind === 'record'
    ? ['edited', 'approved', 'created'].indexOf(entry.operation)
    : entry.kind === 'ignored'
      ? 3
      : 4;

const isApprovalOf = (approval: StandingApproval, record: LinkedRecord) =>
  approval.record !== null &&
  approval.record.table === record.table &&
  approval.record.id === record.id &&
  approval.record.direction === (record.direction ?? null);

export class TransactionHistoryService {
  constructor(
    private readonly transactions: TransactionService,
    private readonly links: TransactionLinkService,
    private readonly approvals: ApprovalService,
  ) {}

  of(transactionId: number): TransactionHistoryEntry[] {
    const transaction = this.transactions.statusOf(transactionId);
    if (!transaction) return [];
    const records = this.links.records(transactionId);
    const standing = this.approvals.standingOf(transactionId);
    const entries: TransactionHistoryEntry[] = [];
    const recordsNewestFirst = records.ok ? [...records.data.records].reverse() : [];
    for (const record of recordsNewestFirst) {
      const shown: HistoryRecord = {
        table: record.table,
        id: record.id,
        label: record.label,
        original_amount: record.original_amount,
      };
      const own = standing.filter((approval) => isApprovalOf(approval, record));
      const made = own.find((approval) => approval.action === 'made' || approval.action === 'replaced');
      const lastApproval = own[own.length - 1];
      if (lastApproval?.edited && record.updated_at !== null)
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
      const ignoreApproval = standing.find((approval) => approval.record === null && approval.action !== 'kept');
      entries.push({
        kind: 'ignored',
        at: transaction.ignored_at,
        source: ignoreApproval?.source ?? 'manual',
        rules: ignoreApproval?.rules ?? [],
      });
    }
    for (const entry of this.transactions.history(transactionId))
      entries.push({ kind: 'import', at: entry.imported_at, ...entry });
    return entries.sort((a, b) => b.at - a.at || rankWithinOneSecond(a) - rankWithinOneSecond(b));
  }
}
