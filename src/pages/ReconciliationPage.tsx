import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ChevronDown, CircleAlert, CircleCheck, Clock, EyeOff, Plus, RotateCcw } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { LinkedRecord, LinkTable, Proposal, ProposalMatch, TransactionStatus } from '@services';
import { ActionMenu, Button, MultiSelect, Tabs, Toast, useLoadingIndicator } from '../components/base';
import type { SelectOption, Tab, ToastTone } from '../components/base';
import {
  ConfirmDeleteDialog,
  DataTable,
  DataToolbar,
  DetailsPanel,
  FilterGroup,
  LevelBadge,
  Pagination,
  PanelLoadsContext,
  ProposalSection,
  TransactionStatusBadge,
  useHeldRecord,
  usePanelLoad,
  usePanelReveal,
} from '../components/data';
import type { Column, Detail, ProposalMatchItem, Selection } from '../components/data';
import { formatAmount, formatDate } from '../format/formatters';
import { ReportShownContext } from '../components/reports/report-shown';
import { classes } from '../styles/classes';
import { PageTitle } from './shared/PageTitle';
import { toggledColumns, useDataPage } from './data/useDataPage';
import type { DataScope } from './data/useDataPage';
import { usePageLinks } from './data/relations';
import { editLockedNotice, lockedRecordFields, newLockedNotice } from './data/locked';
import { todayDate } from './data/records';
import { transactionTable } from './TransactionsPage';
import { expensesConfig } from './ExpensesPage';
import { incomesConfig } from './IncomesPage';
import { taxesConfig } from './TaxesPage';
import { commissionsConfig } from './CommissionsPage';
import { dividendsConfig } from './DividendsPage';
import { transfersConfig } from './TransfersPage';
import { investmentsConfig } from './InvestmentsPage';
import { cryptoInvestmentsConfig } from './CryptoInvestmentsPage';
import { LinkedRecords } from './transactions/LinkedRecords';
import { LinkedRecordDialog } from './transactions/LinkedRecordDialog';
import type { LinkConfig } from './transactions/LinkedRecordDialog';
import { newRecordItems, recordNames } from './transactions/links';

/** A row of the table, as `transactions.list` answers it. */
type TransactionRow = Awaited<ReturnType<typeof window.api.transactions.list>>['items'][number];

const noSelection: Selection = { all: false, ids: [] };

/** The table of Transactions without the column and the filter Status, which the tabs stand for. */
const table = transactionTable(false);
type TableQuery = NonNullable<typeof table.query>;
const tableQuery = table.query as TableQuery;

/** The filters of the tab Pending besides those of the table: the result and the level of the proposal. */
type ProposalFilter = { proposal: string[]; level: string[] };

/** The filters of the page: those of the table, and those of the proposal, which only Pending sends. */
type PageFilter = Parameters<typeof table.filters.render>[0] & ProposalFilter;

const proposalOptions: SelectOption<string>[] = [
  { value: 'expenses', label: 'Expense' },
  { value: 'incomes', label: 'Income' },
  { value: 'taxes', label: 'Tax' },
  { value: 'commissions', label: 'Commission' },
  { value: 'dividends', label: 'Dividend' },
  { value: 'transfers', label: 'Transfer' },
  { value: 'investments', label: 'Investment' },
  { value: 'crypto_investments', label: 'Crypto Investment' },
  { value: 'refunds', label: 'Refund' },
  { value: 'ignore', label: 'Ignore' },
];

const levelOptions: SelectOption<string>[] = [
  { value: 'sure', label: 'Sure' },
  { value: 'suggestion', label: 'Suggestion' },
  { value: 'choice', label: 'Choice' },
  { value: 'conflict', label: 'Conflict' },
  { value: 'unmatched', label: 'Unmatched' },
];

/** The columns of the tab Pending besides those of the table: the proposal and its level. */
const proposalColumns: Column<TransactionRow>[] = [
  {
    id: 'proposal',
    header: 'Proposal',
    kind: 'text',
    render: (row) => {
      const proposal = row.proposal;
      if (!proposal?.label) return null;
      const color =
        proposal.level === 'conflict'
          ? 'font-label text-danger-text'
          : proposal.action === 'ignore'
            ? 'font-body text-text-muted'
            : 'font-body text-heading';
      return <span className={color}>{proposal.label}</span>;
    },
  },
  {
    id: 'level',
    header: 'Level',
    kind: 'text',
    // A pending transaction with records has no proposal, and no level.
    render: (row) => (row.proposal ? <LevelBadge level={row.proposal.level} /> : null),
  },
];

/** What the toast of Approve for a selection says: `12 approved, 3 ignored. 5 left for review. 2 failed.` */
function approvedText(counts: { approved: number; ignored: number; left: number; failed: number }): string {
  const done = [
    ...(counts.approved > 0 ? [`${counts.approved} approved`] : []),
    ...(counts.ignored > 0 ? [`${counts.ignored} ignored`] : []),
  ];
  const parts = [
    ...(done.length > 0 ? [`${done.join(', ')}.`] : []),
    ...(counts.left > 0 ? [`${counts.left} left for review.`] : []),
    ...(counts.failed > 0 ? [`${counts.failed} failed.`] : []),
  ];
  return parts.length > 0 ? parts.join(' ') : 'Nothing approved.';
}

/** A match of a proposal as its card shows it. */
const matchItem = (
  match: ProposalMatch,
  open?: (id: number, status: TransactionStatus) => void,
): ProposalMatchItem => ({
  key: match.key,
  label: match.label,
  level: match.level,
  lines: match.rules.flatMap((rule) => rule.lines),
  rules: match.rules.map((rule) => rule.name).join(', '),
  // A match with a target is made only by Approve; New record makes the same by hand.
  editable: match.action === 'create' && !match.target,
  ...(match.target && {
    target: {
      account: match.target.account,
      date: formatDate(match.target.date),
      amount: `${formatAmount(match.target.original_amount)} ${match.target.original_currency}`,
      description: match.target.bank_description,
      ...(open && { onOpen: () => open(match.target?.id ?? 0, match.target?.status ?? 'pending') }),
    },
  }),
});

/** What the toast says of an approval: the number of transactions that left Pending when more than one did. */
const approvedOne = (approved: number) => (approved > 1 ? `${approved} transactions approved` : 'Transaction approved');

/** The match of a card among the matches of the proposal. */
const matchOf = (proposal: Proposal, item: ProposalMatchItem) =>
  proposal.matches.find((match) => match.key === item.key);

/** The rows of a tab: the page shows no summary, so it asks for none. */
const listWithoutSummary: typeof table.list = (request) =>
  window.api.transactions.list({ ...(request as object), summary: false, withProposals: true });

/** The tabs, each with its tone and icon (user-interface.md 5.22). */
const tabViews: Record<TransactionStatus, { label: string; tone: Tab<TransactionStatus>['tone']; icon: LucideIcon }> = {
  pending: { label: 'Pending', tone: 'warning', icon: Clock },
  approved: { label: 'Approved', tone: 'success', icon: CircleCheck },
  ignored: { label: 'Ignored', tone: 'neutral', icon: EyeOff },
};

/** Pending is reviewed oldest first, in the order of the statements; Approved and Ignored show what changed last first. */
const sortOf = (tab: TransactionStatus) =>
  tab === 'pending' ? { column: 'sequence', order: 'asc' as const } : { column: 'status_at', order: 'desc' as const };

/** What a toast says of a transaction that left its tab, and the tab it went to. */
type Moved = { message: string; tone: ToastTone; icon: LucideIcon; tab?: TransactionStatus; id?: number };

const approvedToast = (id: number, approved = 1): Moved => ({
  message: approvedOne(approved),
  tone: 'success',
  icon: CircleCheck,
  tab: 'approved',
  id,
});
const ignoredToast = (id?: number): Moved => ({
  message: 'Transaction ignored',
  tone: 'neutral',
  icon: EyeOff,
  tab: 'ignored',
  id,
});
const restoredToast = (id?: number): Moved => ({
  message: 'Transaction restored',
  tone: 'warning',
  icon: RotateCcw,
  tab: 'pending',
  id,
});
const deletedToast = (id: number): Moved => ({
  message: 'Record deleted: transaction moved to Pending',
  tone: 'warning',
  icon: RotateCcw,
  tab: 'pending',
  id,
});

const changedToast = (id: number): Moved => ({
  message: 'Record changed: transaction moved to Pending',
  tone: 'warning',
  icon: RotateCcw,
  tab: 'pending',
  id,
});

/** The service of each table, for the records the details of a transaction list and their delete. */
const recordApis = () =>
  ({
    expenses: window.api.expenses,
    incomes: window.api.incomes,
    taxes: window.api.taxes,
    commissions: window.api.commissions,
    dividends: window.api.dividends,
    transfers: window.api.transfers,
    investments: window.api.investments,
    crypto_investments: window.api.cryptoInvestments,
  }) satisfies Record<LinkTable, unknown>;

/**
 * The config of the page of a table, whose Add makes a record of the transaction.
 * @param table - the table.
 * @param transactionId - the transaction the record is made of.
 */
function linkConfig(table: LinkTable, transactionId: number): LinkConfig {
  const linked =
    <T extends object>(api: T) =>
    () =>
      ({
        ...api,
        create: (input: Record<string, unknown>) => window.api.transactionLinks.create(transactionId, table, input),
      }) as unknown as T;
  const configs: Record<LinkTable, () => unknown> = {
    expenses: () => expensesConfig(linked(window.api.expenses)),
    incomes: () => incomesConfig(linked(window.api.incomes)),
    taxes: () => taxesConfig(linked(window.api.taxes)),
    commissions: () => commissionsConfig(linked(window.api.commissions)),
    dividends: () => dividendsConfig(linked(window.api.dividends)),
    transfers: () => transfersConfig(todayDate(), linked(window.api.transfers)),
    investments: () => investmentsConfig(linked(window.api.investments)),
    crypto_investments: () => cryptoInvestmentsConfig(linked(window.api.cryptoInvestments)),
  };
  return configs[table]() as LinkConfig;
}

/**
 * The values a new record takes from its transaction, as the fields name them: those its page names, or the side of
 * a transfer it gives.
 */
function lockedOnAdd(table: LinkTable, defaults: Record<string, unknown>, config: LinkConfig): readonly string[] {
  if (table !== 'transfers') return config.lockedOnAdd?.fields ?? lockedRecordFields;
  return 'from_account_id' in defaults
    ? ['from_account_id', 'sent_date', 'sent_currency']
    : ['to_account_id', 'received_date', 'received_currency'];
}

/** The dialog the page shows, if any. */
type Open =
  | {
      kind: 'new';
      table: LinkTable;
      transactionId: number;
      defaults: Record<string, unknown>;
      config: LinkConfig;
      /** Why Approve of the proposal made no record. */
      message?: string;
    }
  | { kind: 'edit'; record: LinkedRecord; transactionId: number; row: Record<string, unknown>; config: LinkConfig }
  | { kind: 'delete'; record: LinkedRecord; transactionId: number; status: TransactionStatus; currency: string }
  | null;

/**
 * The values of a transaction the details show: every value of the file it has.
 * @param columns - the columns of the table.
 * @param row - the transaction.
 */
function detailsOf(columns: Column<TransactionRow>[], row: TransactionRow): Detail[] {
  const details: Detail[] = [{ label: 'Date', value: <span className="font-numeric">{formatDate(row.date)}</span> }];
  for (const column of columns) {
    if (column.id === 'date') continue;
    if (column.detailRows) {
      for (const line of column.detailRows) {
        if ('divider' in line) continue;
        const value = line.value(row);
        if (value !== null && value !== '') details.push({ label: line.label, value });
      }
      continue;
    }
    if (column.id === 'amount') {
      details.push({
        label: 'Amount',
        value: <span className="font-numeric">{`${formatAmount(row.original_amount)} ${row.original_currency}`}</span>,
      });
      continue;
    }
    if (column.detail) {
      const value = column.detail(row);
      if (value !== null && value !== undefined && value !== '')
        details.push({ label: column.detailLabel ?? column.header, value, longText: column.kind === 'longText' });
    }
    for (const { label, value } of column.detailAfter ?? []) {
      const after = value(row);
      if (after !== null) details.push({ label: label(row), value: after });
    }
  }
  return details;
}

/** The groups of the filters of the proposal, on Pending only. */
function proposalFilters<T extends ProposalFilter>(value: T, onChange: (value: T) => void) {
  return (
    <>
      <FilterGroup title="Proposal" changed={value.proposal.length > 0}>
        <MultiSelect
          aria-label="Proposal"
          value={value.proposal}
          onChange={(proposal) => onChange({ ...value, proposal })}
          options={proposalOptions}
          placeholder="All proposals"
          allLabel="All proposals"
        />
      </FilterGroup>
      <FilterGroup title="Level" changed={value.level.length > 0}>
        <MultiSelect
          aria-label="Level"
          value={value.level}
          onChange={(level) => onChange({ ...value, level })}
          options={levelOptions}
          placeholder="All levels"
          allLabel="All levels"
        />
      </FilterGroup>
    </>
  );
}

export type ReconciliationPageProps = {
  /** The header's year and currency. */
  scope: DataScope;
  /** Called after every write, as the year list may have changed. */
  onWrite: () => void;
};

/**
 * Statements → Reconciliation (user-interface.md 5.22): the transactions of each status in a tab, where records are
 * made of them, and they are ignored and restored.
 */
export function ReconciliationPage({ scope, onWrite }: ReconciliationPageProps) {
  const links = usePageLinks();
  const opened = links.filters?.tab as TransactionStatus | undefined;
  const [tab, setTab] = useState<TransactionStatus>(opened ?? 'pending');
  // The rows of the tab: the query of Transactions with the status of the tab.
  const query = useMemo(
    () => (filters: PageFilter, scope: Parameters<TableQuery>[1]) => ({
      ...tableQuery(filters, scope),
      status: [tab],
      ...(tab === 'pending' && filters.proposal.length > 0 && { proposal: filters.proposal }),
      ...(tab === 'pending' && filters.level.length > 0 && { level: filters.level }),
    }),
    [tab],
  );
  // The sort the page opens with is that of the tab it opens on.
  const [startTab] = useState(tab);
  const config = useMemo(
    () => ({
      ...table,
      list: listWithoutSummary,
      // The filters of the proposal ride along with those of the table, which the data page holds as they are.
      query: query as unknown as TableQuery,
      defaultSort: sortOf(startTab),
      filters: {
        ...table.filters,
        defaults: { ...table.filters.defaults, proposal: [], level: [] } as typeof table.filters.defaults,
      },
    }),
    [query, startTab],
  );
  const state = useDataPage(config, scope);

  // The count of every tab, within the filters and the search.
  // They load again only after a write, or when the filters, the search, the year, or the currency change.
  const [counts, setCounts] = useState<Record<TransactionStatus, number>>();
  // Whether the first load of the counts ended, with them or without.
  const [counted, setCounted] = useState(false);
  // The app keeps the page left in sight until this one has its first rows and the counts of its tabs, so no count
  // appears after the table, or shows its spinner.
  const answered = (state.answer !== undefined && counted) || state.error;
  const opening = useLoadingIndicator(!answered);
  const onShown = useContext(ReportShownContext);
  useEffect(() => {
    if (answered || opening) onShown();
  }, [answered, opening, onShown]);

  const [writes, setWrites] = useState(0);
  const { filters, search } = state;
  const { year, currency, currencySymbol } = scope;
  // With original amounts, Amount and Currency show the amount as entered, as on Transactions.
  const allColumns = useMemo(() => [...table.columns, ...(tab === 'pending' ? proposalColumns : [])], [tab]);
  const columns = useMemo(() => toggledColumns(allColumns, scope.converted), [allColumns, scope.converted]);
  useEffect(() => {
    let current = true;
    const filter = { ...tableQuery(filters, { year, currency, currencySymbol }), search };
    window.api.transactions.statusCounts(filter as never).then(
      (loaded) => {
        if (!current) return;
        setCounts(loaded);
        setCounted(true);
      },
      () => current && setCounted(true),
    );
    return () => {
      current = false;
    };
  }, [filters, year, currency, currencySymbol, search, writes]);

  // The transaction of the details: one of the rows, or loaded by itself while it is not among them.
  const [detailsId, setDetailsId] = useState<number | null>(links.details ?? null);
  const [own, setOwn] = useState<TransactionRow | null>(null);
  // Set by an action that moved the transaction off its tab: the details show the first row of the tab once the rows
  // load again, or close when it is empty. With `maybe`, the action may have left it, and the details stay on it while
  // it is still among the rows.
  const [openFirst, setOpenFirst] = useState<{ id: number; maybe: boolean } | null>(null);
  // Set by Left or Right with the details open: the details show the first row of the page asked for once it loads.
  const [stepFirst, setStepFirst] = useState(false);
  // The transaction the details show in this render: the one asked for once the rows it waits for loaded, so the
  // details never pass through none on the way to it.
  let shownId = detailsId;
  if (openFirst !== null && !state.loading) {
    setOpenFirst(null);
    const { id, maybe } = openFirst;
    if (!maybe || !state.rows.some((row) => row.id === id)) {
      shownId = state.rows.find((row) => row.id !== id)?.id ?? null;
      setDetailsId(shownId);
    }
  }
  if (stepFirst && !state.loading) {
    setStepFirst(false);
    if (!state.rows.some((row) => row.id === detailsId)) {
      shownId = state.rows[0]?.id ?? null;
      setDetailsId(shownId);
    }
  }
  const listed = state.rows.find((row) => row.id === shownId);
  useEffect(() => {
    if (detailsId === null || listed) return;
    let current = true;
    void window.api.transactions
      .list({ id: [detailsId], currency: scope.currency, summary: false })
      .then((answer) => current && setOwn(answer.items[0] ?? null));
    return () => {
      current = false;
    };
  }, [detailsId, listed, scope.currency, state.answer]);
  const detailsRow = listed ?? (own?.id === shownId ? own : undefined);

  /** The page before or after, with the details of its first row; nothing past the first or the last page. */
  const stepPage = (step: -1 | 1) => {
    const next = state.page + step;
    if (next < 1 || next > Math.ceil(state.total / state.pageSize)) return;
    state.setPage(next);
    setStepFirst(true);
  };

  const [toast, setToast] = useState<(Moved & { key: number }) | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const { loads, shown, ready } = usePanelReveal(detailsRow !== undefined, detailsRow?.id);
  // The values of the details change with Linked Records: the transaction before stays until they loaded for this one.
  const panelRow = useHeldRecord(detailsRow, ready);

  // The proposal of the transaction of the details, while it has one with matches; loaded again after every load.
  // A load of the panel: the details move to a transaction once its proposal loaded, and that of the transaction
  // before stays until then, so the values and the matches change together.
  const pendingId = detailsRow?.status === 'pending' ? detailsRow.id : undefined;
  const hasMatches = detailsRow?.proposal != null && detailsRow.proposal.level !== 'unmatched';
  // How many writes of the page run.
  const [running, setRunning] = useState(0);
  const { data: loadedProposal } = usePanelLoad(
    pendingId,
    async (): Promise<{ id: number; data: Proposal | null; writes: number }> => {
      const id = pendingId as number;
      if (!hasMatches) return { id, data: null, writes };
      const answer = await window.api.proposals.of(id);
      return { id, data: answer.ok ? answer.data : null, writes };
    },
    [hasMatches, state.answer],
    loads,
  );
  const shownProposal = panelRow && loadedProposal?.id === panelRow.id ? loadedProposal.data : null;
  // A proposal asked for before the last write ended may be gone with it, whenever it or the rows arrive: Approve and
  // Edit wait for one asked for after it, so a second click does nothing.
  const matchesDisabled = running > 0 || loadedProposal?.writes !== writes;
  // Approve that was clicked or pressed takes the focus back once it is enabled again, as a disabled button loses it:
  // Enter approves transactions with the same match in a row. Focus that the user moved elsewhere stays there.
  const pressed = useRef<Element | null>(null);
  useEffect(() => {
    if (matchesDisabled) return;
    const button = pressed.current;
    pressed.current = null;
    const focused = document.activeElement;
    if (button instanceof HTMLElement && (focused === document.body || focused?.closest('[data-row-id]')))
      button.focus();
  }, [matchesDisabled]);

  /**
   * Runs a write of the page, with Approve and Edit of a match and Approve of the selection disabled until it ends.
   * @param write - the call and what the page does after it: `written` is called before the end, so no render between
   * the two enables a button.
   */
  const run = async <T,>(write: () => Promise<T>): Promise<T> => {
    setRunning((count) => count + 1);
    try {
      return await write();
    } finally {
      setRunning((count) => count - 1);
    }
  };

  /** Shows a tab with its sort, from page 1 and with nothing selected. */
  const showTab = (next: TransactionStatus, details: number | null = null) => {
    setTab(next);
    // The filters of the proposal belong to Pending: another tab starts without them.
    const own = state.filters as PageFilter;
    if (next !== 'pending' && (own.proposal.length > 0 || own.level.length > 0))
      state.setFilters({ ...own, proposal: [], level: [] } as typeof state.filters);
    state.setSelection(noSelection);
    state.setSort(sortOf(next));
    state.setPage(1);
    setDetailsId(details);
  };

  /** After a write: the rows load again, and the header learns of it. */
  const written = () => {
    state.reload();
    setWrites((count) => count + 1);
    links.onWrite?.();
    onWrite();
  };

  /**
   * A transaction left its tab: the rows load again, the first row left opens, and the toast says where it went.
   * @param maybe - the transaction may have stayed: its details stay open while it is still on the tab.
   */
  const moved = (id: number | undefined, toastOf: Moved, maybe = false) => {
    written();
    if (id !== undefined && id === detailsId) setOpenFirst({ id, maybe });
    setToast({ ...toastOf, key: Date.now() });
  };

  /** Ignores transactions; one with records is skipped. */
  const ignore = (selection: number[] | object, one?: number) =>
    run(async () => {
      const result = await window.api.transactions.ignore(selection);
      if (!result.ok || result.data.ignored === 0) return;
      state.setSelection(noSelection);
      moved(one ?? detailsId ?? undefined, ignoredToast(result.data.ignored === 1 ? one : undefined));
    });

  /** Restores ignored transactions to Pending. */
  const restore = (selection: number[] | object, one?: number) =>
    run(async () => {
      const result = await window.api.transactions.restore(selection);
      if (result.restored === 0) return;
      state.setSelection(noSelection);
      moved(one ?? detailsId ?? undefined, restoredToast(result.restored === 1 ? one : undefined));
    });

  /**
   * Opens the dialog of a new record of a table, with what the transaction gives it.
   * @param values - the values of a match of the proposal over the defaults.
   * @param message - why Approve of the match made no record.
   */
  const newRecord = async (
    transactionId: number,
    table: LinkTable,
    values: Record<string, unknown> = {},
    message?: string,
  ) => {
    const defaults = await window.api.transactionLinks.defaults(transactionId, table);
    if (defaults.ok)
      setOpen({
        kind: 'new',
        table,
        transactionId,
        defaults: { ...defaults.data, ...values },
        config: linkConfig(table, transactionId),
        ...(message ? { message } : {}),
      });
  };

  /**
   * Approves a match of the proposal of a transaction: a refusal of its table opens New record with the values of
   * the match and the reason.
   */
  const approveMatch = async (transactionId: number, data: Proposal, match: ProposalMatch) => {
    pressed.current = document.activeElement;
    // A match with a target always says which one it is.
    const keyed = data.matches.length > 1 || match.target !== undefined;
    const result = await run(async () => {
      const answer = await (keyed
        ? window.api.proposals.approve(transactionId, match.key)
        : window.api.proposals.approve(transactionId));
      if (answer.ok)
        moved(
          transactionId,
          answer.data.status === 'ignored'
            ? ignoredToast(transactionId)
            : approvedToast(transactionId, answer.data.approved),
        );
      return answer;
    });
    if (result.ok) return;
    // A match with a target is not made by hand: the reason is shown as the service gives it.
    if (match.target)
      return setToast({
        message: result.issues.map((issue) => issue.message).join('\n'),
        tone: 'warning',
        icon: CircleAlert,
        key: Date.now(),
      });
    if (match.table)
      await newRecord(transactionId, match.table, match.record, result.issues.map((issue) => issue.message).join('\n'));
  };

  /** Approves the Sure proposals of the selection; the toast counts what was done and what was left. */
  const approve = (selection: number[] | object) =>
    run(async () => {
      const result = await window.api.proposals.batchApprove(selection);
      if (!result.ok) return;
      state.setSelection(noSelection);
      const { approved, ignored, failed } = result.data;
      const message = approvedText(result.data);
      // Nothing moved: the rows stay as they are, and the warning has no Open.
      if (approved === 0 && ignored === 0)
        return setToast({ message, tone: 'warning', icon: CircleAlert, key: Date.now() });
      // Open shows where the transactions went; a toast of a refusal is a warning.
      moved(
        detailsId ?? undefined,
        {
          message,
          tone: failed === 0 ? 'success' : 'warning',
          icon: failed === 0 ? CircleCheck : CircleAlert,
          tab: approved > 0 ? 'approved' : 'ignored',
        },
        true,
      );
    });

  /** Opens Edit of a record of the transaction, with the record as its page lists it. */
  const editRecord = async (transactionId: number, record: LinkedRecord) => {
    const answer = await recordApis()[record.table].list({ transaction_id: [transactionId], size: 100 });
    const row = answer.items.find((item) => item.id === record.id);
    if (row)
      setOpen({
        kind: 'edit',
        record,
        transactionId,
        row: row,
        config: linkConfig(record.table, transactionId),
      });
  };

  /**
   * After a record was made, changed, or deleted: the status of its transaction says whether it left the tab.
   * @param transactionId - the transaction of the record.
   * @param change - what was done to the record: a transaction that becomes pending says which.
   */
  const recordWritten = (transactionId: number, change: 'saved' | 'deleted' = 'saved') =>
    run(async () => {
      setOpen(null);
      const records = await window.api.transactionLinks.records(transactionId);
      const status = records.ok ? records.data.status : tab;
      if (status === tab) return written();
      const pendingToast = change === 'deleted' ? deletedToast : changedToast;
      moved(transactionId, status === 'approved' ? approvedToast(transactionId) : pendingToast(transactionId));
    });

  const selectable = tab !== 'approved';
  const selectedCount = state.selection.all ? state.total - state.selection.except.length : state.selection.ids.length;
  const tabs = (Object.keys(tabViews) as TransactionStatus[]).map((value) => ({
    value,
    label: counts ? `${tabViews[value].label} (${counts[value]})` : tabViews[value].label,
    tone: tabViews[value].tone,
    icon: tabViews[value].icon,
  }));

  let actions: ReactNode;
  if (panelRow?.status === 'pending')
    actions = (
      <>
        <ActionMenu
          items={newRecordItems(panelRow.institution_kind)}
          onSelect={(value) => void newRecord(panelRow.id, value as LinkTable)}
          trigger={
            <Button variant="primary" icon={Plus}>
              New record
              <ChevronDown className="size-4" aria-hidden />
            </Button>
          }
        />
        <Button
          variant="secondary"
          icon={EyeOff}
          disabled={panelRow.records > 0}
          onClick={() => void ignore([panelRow.id], panelRow.id)}
        >
          Ignore
        </Button>
      </>
    );
  else if (panelRow?.status === 'ignored')
    actions = (
      <Button variant="secondary" icon={RotateCcw} onClick={() => void restore([panelRow.id], panelRow.id)}>
        Restore
      </Button>
    );

  return (
    <div className="relative flex min-h-full flex-col">
      <div className="flex flex-col gap-4">
        <PageTitle title="Reconciliation" back={links.back} />
        <Tabs label="Status" align="start" value={tab} onChange={(next) => showTab(next)} tabs={tabs}>
          <div className="flex flex-col gap-4 pt-4">
            <DataToolbar
              toolbar={{
                search: state.search,
                onSearchChange: state.setSearch,
                columns: {
                  all: allColumns,
                  hidden: state.hidden,
                  onChange: state.chooseColumns,
                  defaults: { hidden: state.defaultHidden, onReset: state.showDefaultColumns },
                  withData: state.columnsWithData,
                  presets: [
                    {
                      label: 'Columns with data',
                      checked: state.columnsWithData,
                      onSelect: () => state.setColumnsWithData(!state.columnsWithData),
                    },
                  ],
                },
                filters: {
                  content: (
                    <>
                      {table.filters.render(state.filters, state.setFilters, { choices: state.choices, scope })}
                      {tab === 'pending' &&
                        proposalFilters(state.filters as PageFilter, state.setFilters as (value: PageFilter) => void)}
                    </>
                  ),
                  changed: state.filtersChanged,
                  onReset: state.resetFilters,
                },
              }}
              selectionToolbar={
                selectable
                  ? {
                      selection: state.selection,
                      total: state.total,
                      onChange: state.setSelection,
                      actions:
                        tab === 'pending' ? (
                          <>
                            <Button
                              variant="success"
                              toolbar
                              icon={CircleCheck}
                              disabled={running > 0}
                              onClick={() => void approve(state.selected())}
                            >
                              Approve
                            </Button>
                            <Button
                              variant="secondary"
                              toolbar
                              icon={EyeOff}
                              onClick={() => void ignore(state.selected())}
                            >
                              Ignore
                            </Button>
                          </>
                        ) : (
                          <Button
                            variant="secondary"
                            toolbar
                            icon={RotateCcw}
                            onClick={() => void restore(state.selected())}
                          >
                            {`Restore (${selectedCount})`}
                          </Button>
                        ),
                    }
                  : undefined
              }
            />
            <DataTable
              label="Reconciliation"
              columns={columns}
              rows={state.rows}
              sort={state.sort}
              onSortChange={state.setSort}
              total={state.total}
              selection={selectable ? state.selection : undefined}
              onSelectionChange={selectable ? state.setSelection : undefined}
              hidden={state.hidden}
              loading={state.loading}
              error={state.error}
              onClearFilters={
                state.search !== '' || state.filtersChanged
                  ? () => {
                      state.setSearch('');
                      state.resetFilters();
                    }
                  : undefined
              }
              onRowClick={(row) => setDetailsId(row.id)}
              activeId={detailsRow?.id}
              onPageStep={stepPage}
            />
            <div className={classes(shown && 'pr-(--details-width)')}>
              <Pagination
                page={state.page}
                pageSize={state.pageSize}
                total={state.total}
                onPageChange={state.setPage}
                onPageSizeChange={state.setPageSize}
              />
            </div>
          </div>
        </Tabs>
        {detailsRow && panelRow && (
          <PanelLoadsContext value={loads}>
            <DetailsPanel
              waiting={!shown}
              title="Transaction Details"
              badge={<TransactionStatusBadge status={panelRow.status} />}
              details={detailsOf(table.columns, panelRow)}
              relations={null}
              actions={actions}
              onClose={() => setDetailsId(null)}
            >
              {shownProposal && shownProposal.matches.length > 0 && (
                <ProposalSection
                  options={shownProposal.matches.length > 1 ? (shownProposal.label ?? undefined) : undefined}
                  matches={shownProposal.matches.map((match) =>
                    matchItem(match, (id, status) => (status === tab ? setDetailsId(id) : showTab(status, id))),
                  )}
                  disabled={matchesDisabled}
                  onApprove={(item) => {
                    const match = matchOf(shownProposal, item);
                    if (match) void approveMatch(panelRow.id, shownProposal, match);
                  }}
                  onEdit={(item) => {
                    const match = matchOf(shownProposal, item);
                    if (match?.table) void newRecord(panelRow.id, match.table, match.record);
                  }}
                />
              )}
              <LinkedRecords
                id={detailsRow.id}
                version={state.answer}
                onEdit={(record) => void editRecord(panelRow.id, record)}
                onDelete={(record, records) =>
                  setOpen({
                    kind: 'delete',
                    record,
                    transactionId: panelRow.id,
                    status: records.status,
                    currency: records.currency,
                  })
                }
              />
            </DetailsPanel>
          </PanelLoadsContext>
        )}
      </div>
      {open?.kind === 'new' && (
        <LinkedRecordDialog
          config={open.config}
          mode="add"
          title={`Add ${recordNames[open.table]}`}
          record={open.defaults}
          locked={lockedOnAdd(open.table, open.defaults, open.config)}
          notice={open.config.lockedOnAdd?.notice ?? newLockedNotice}
          message={open.message}
          onSaved={() => void recordWritten(open.transactionId)}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === 'edit' && (
        <LinkedRecordDialog
          config={open.config}
          mode="edit"
          title={`Edit ${recordNames[open.record.table]}`}
          record={open.row}
          locked={open.config.locked?.(open.row as { id: number }) ?? []}
          notice={open.config.lockedNotice ?? editLockedNotice}
          onSaved={() => void recordWritten(open.transactionId)}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === 'delete' && (
        <ConfirmDeleteDialog
          count={1}
          name={`${recordNames[open.record.table]} ${open.record.label} (${formatAmount(open.record.original_amount)} ${open.currency})`}
          onDelete={async () => {
            const result = await recordApis()[open.record.table].batchDelete([open.record.id] as never);
            if (!result.ok) return result.issues.map((issue) => issue.message).join('\n');
            await recordWritten(open.transactionId, 'deleted');
            return null;
          }}
          onClose={() => setOpen(null)}
        />
      )}
      {toast && (
        <Toast
          key={toast.key}
          tone={toast.tone}
          icon={toast.icon}
          message={toast.message}
          action={toast.tab && { label: 'Open', onClick: () => toast.tab && showTab(toast.tab, toast.id ?? null) }}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}
