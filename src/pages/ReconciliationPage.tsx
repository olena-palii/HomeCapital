import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ChevronDown, CircleAlert, CircleCheck, Clock, EyeOff, ListPlus, Plus, RotateCcw, Undo2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type {
  ApprovalSource,
  LinkedRecord,
  LinkTable,
  Proposal,
  ProposalMatch,
  RuleResultInput,
  SharedProposal,
  SplitTable,
  TransactionApproval,
  TransactionStatus,
  UndoApprovalCounts,
} from '@services';
import {
  ActionMenu,
  Button,
  DateField,
  MultiSelect,
  SearchMultiSelect,
  Tabs,
  Toast,
  ToggleGroup,
  dayOf,
  useLoadingIndicator,
} from '../components/base';
import type { SelectOption, Tab, ToastTone } from '../components/base';
import {
  ApprovalSourceLabel,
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
import { countOf, formatAmount, formatDate, formatDateTime } from '../format/formatters';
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
import { changeLines, historyOf } from './transactions/history';
import { LinkedRecordDialog } from './transactions/LinkedRecordDialog';
import type { LinkConfig } from './transactions/LinkedRecordDialog';
import { UndoApprovalDialog } from './transactions/UndoApprovalDialog';
import { approvedText, itemTable, newRecordItems, recordNames, resultLinkTable } from './transactions/links';
import type { DebtRecordKind } from './transactions/links';
import { debtRecordConfig } from './transactions/debt-records';
import type { DebtDirection } from './shared/debt-views';
import { offersRule } from '../components/settings/offers';
import { RuleFromRecordDialog } from './rules/RuleFromRecordDialog';
import type { RuleSaveNotice } from './rules/useRuleSave';

type TransactionRow = Awaited<ReturnType<typeof window.api.transactions.list>>['items'][number];

const noSelection: Selection = { all: false, ids: [] };

const table = transactionTable(false);
type TableQuery = NonNullable<typeof table.query>;
const tableQuery = table.query as TableQuery;

type ProposalFilter = { proposal: string[]; level: string[] };

type ApprovalFilter = {
  approval: 'all' | ApprovalSource;
  approval_date: { from: string; to: string };
  approval_rule: string[];
};

const noApprovalFilter: ApprovalFilter = { approval: 'all', approval_date: { from: '', to: '' }, approval_rule: [] };

type PageFilter = Parameters<typeof table.filters.render>[0] & ProposalFilter & ApprovalFilter;

const approvalQuery = ({ approval, approval_date, approval_rule }: ApprovalFilter) => {
  const days = Object.fromEntries(Object.entries(approval_date).filter(([, day]) => dayOf(day) !== undefined));
  return {
    ...(approval !== 'all' && { approval_source: [approval] }),
    ...(Object.keys(days).length > 0 && { approval_date: days }),
    ...(approval_rule.length > 0 && { approval_rule_id: approval_rule.map(Number) }),
  };
};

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

const sureItem = 'sure';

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
    render: (row) => (row.proposal ? <LevelBadge level={row.proposal.level} /> : null),
  },
];

const approvalColumns: Column<TransactionRow>[] = [
  {
    id: 'approval',
    header: 'Approval',
    kind: 'text',
    render: (row) =>
      row.approval_source && <ApprovalSourceLabel source={row.approval_source} edited={row.approval_edited} compact />,
  },
];

function undoneText({ undone, kept, manual }: UndoApprovalCounts): string {
  const left = kept + manual > 0 ? `${kept + manual} left.` : '';
  if (undone === 0) return `Nothing to undo. ${left}`.trim();
  if (left === '') return undone === 1 ? 'Approval undone' : `${countOf(undone, 'approval')} undone`;
  return `${countOf(undone, 'approval')} undone. ${left}`;
}

const matchItem = (
  match: ProposalMatch,
  open?: (id: number, status: TransactionStatus) => void,
  bank = false,
): ProposalMatchItem => ({
  key: match.key,
  label: match.label,
  level: match.level,
  lines: match.rules.flatMap((rule) => rule.lines),
  rules:
    match.review === 'current'
      ? bank
        ? 'Keep as is'
        : 'Current category'
      : match.rules.map((rule) => rule.name).join(', '),
  editable: match.action === 'create' && !match.target && !match.review && !bank,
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

const approvedOne = (approved: number) => (approved > 1 ? `${approved} transactions approved` : 'Transaction approved');

const matchOf = (proposal: Proposal, item: ProposalMatchItem) =>
  proposal.matches.find((match) => match.key === item.key);

const listWithoutSummary: typeof table.list = (request) =>
  window.api.transactions.list({ ...(request as object), summary: false, withProposals: true });

const tabViews: Record<TransactionStatus, { label: string; tone: Tab<TransactionStatus>['tone']; icon: LucideIcon }> = {
  pending: { label: 'Pending', tone: 'warning', icon: Clock },
  approved: { label: 'Approved', tone: 'success', icon: CircleCheck },
  ignored: { label: 'Ignored', tone: 'neutral', icon: EyeOff },
};

const sortOf = (tab: TransactionStatus) =>
  tab === 'pending' ? { column: 'sequence', order: 'asc' as const } : { column: 'status_at', order: 'desc' as const };

type Moved = {
  message: string;
  tone: ToastTone;
  icon: LucideIcon;
  tab?: TransactionStatus;
  id?: number;
  approval?: number;
  rule?: number;
};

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
    debt_records: window.api.debtRecords,
  }) satisfies Record<LinkTable, unknown>;

function linkConfig(table: LinkTable, transactionId: number, splitId?: number): LinkConfig {
  const linked =
    <T extends object>(api: T) =>
    () =>
      ({
        ...api,
        create: (input: Record<string, unknown>) =>
          splitId === undefined
            ? window.api.transactionLinks.create(transactionId, table, input)
            : window.api.transactionLinks.split(table as SplitTable, splitId, input),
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
    debt_records: () => debtRecordConfig('edit', (input, id) => window.api.debtRecords.update(id as number, input)),
  };
  return configs[table]() as LinkConfig;
}

function debtConfig(transactionId: number, kind: DebtRecordKind, opens: DebtDirection | undefined): LinkConfig {
  return debtRecordConfig(
    kind,
    (input) => window.api.transactionLinks.create(transactionId, 'debt_records', input),
    opens,
  );
}

function lockedOnAdd(table: LinkTable, defaults: Record<string, unknown>, config: LinkConfig): readonly string[] {
  if (table !== 'transfers') return config.lockedOnAdd?.fields ?? lockedRecordFields;
  return 'from_account_id' in defaults
    ? ['from_account_id', 'sent_date', 'sent_currency']
    : ['to_account_id', 'received_date', 'received_currency'];
}

type Open =
  | {
      kind: 'new';
      table: LinkTable;
      transactionId: number;
      defaults: Record<string, unknown>;
      config: LinkConfig;
      message?: string;
    }
  | { kind: 'edit'; record: LinkedRecord; transactionId: number; row: Record<string, unknown>; config: LinkConfig }
  | { kind: 'split'; record: LinkedRecord; transactionId: number; row: Record<string, unknown>; config: LinkConfig }
  | { kind: 'undo'; selection: number[] | object; one?: number; counts: UndoApprovalCounts }
  | { kind: 'delete'; record: LinkedRecord; transactionId: number; status: TransactionStatus; currency: string }
  | { kind: 'rule'; transaction: TransactionRow; result: RuleResultInput; offered: boolean }
  | null;

function resultOfRecord(table: LinkTable, row: Record<string, unknown>): RuleResultInput {
  const value = <T,>(key: string) => (row[key] ?? null) as T;
  const values: Partial<Record<LinkTable, Partial<RuleResultInput>>> = {
    expenses: { category_id: value('category_id') },
    incomes: { income_category_id: value('category_id') },
    taxes: { tax_type: value('type'), tax_base: value('base') },
    commissions: { commission_type: value('type') },
    transfers: { transfer_type: value('type') },
  };
  if (table === 'debt_records') return { action: 'create', table: 'debts' };
  return { action: 'create', table, ...values[table] };
}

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

const approvalFiltersChanged = ({ approval, approval_date, approval_rule }: ApprovalFilter) =>
  approval !== 'all' || approval_date.from !== '' || approval_date.to !== '' || approval_rule.length > 0;

function approvalFilters<T extends ApprovalFilter>(
  value: T,
  onChange: (value: T) => void,
  rules: { id: number; name: string }[],
) {
  const { from, to } = value.approval_date;
  const changeDate = (part: object) => onChange({ ...value, approval_date: { ...value.approval_date, ...part } });
  return (
    <>
      <FilterGroup title="Approval" changed={value.approval !== 'all'}>
        <ToggleGroup
          type="single"
          value={value.approval}
          onChange={(approval) => onChange({ ...value, approval })}
          options={[
            { value: 'all', label: 'All' },
            { value: 'manual', label: 'Manual' },
            { value: 'auto', label: 'Automatic' },
          ]}
        />
      </FilterGroup>
      <FilterGroup title="Approved From" changed={from !== ''}>
        <DateField aria-label="Approved From" value={from} onChange={(next) => changeDate({ from: next })} />
      </FilterGroup>
      <FilterGroup title="Approved To" changed={to !== ''}>
        <DateField aria-label="Approved To" value={to} onChange={(next) => changeDate({ to: next })} />
      </FilterGroup>
      <FilterGroup title="Rule" changed={value.approval_rule.length > 0}>
        <SearchMultiSelect
          aria-label="Rule"
          value={value.approval_rule}
          onChange={(approval_rule) => onChange({ ...value, approval_rule })}
          options={rules.map(({ id, name }) => ({ value: String(id), label: name }))}
          placeholder="All rules"
          allLabel="All rules"
          searchPlaceholder="Search rule..."
        />
      </FilterGroup>
    </>
  );
}

function approvalDetails(approval: TransactionApproval | null, row: TransactionRow): Detail[] {
  const source = approval?.source ?? row.approval_source;
  if (!source) return [];
  return [
    ...(approval
      ? [
          {
            label: row.status === 'ignored' ? 'Ignored' : 'Approved',
            value: <span className="font-numeric">{formatDateTime(approval.approved_at)}</span>,
          },
        ]
      : []),
    {
      label: 'Approval',
      value: <ApprovalSourceLabel source={source} edited={approval?.edited ?? row.approval_edited} />,
    },
    ...(approval && approval.rules.length > 0
      ? [
          {
            label: approval.rules.length === 1 ? 'Rule' : 'Rules',
            value: approval.rules.join(', '),
            longText: true,
          },
        ]
      : []),
  ];
}

export type ReconciliationPageProps = {
  scope: DataScope;
  onWrite: () => void;
};

export function ReconciliationPage({ scope, onWrite }: ReconciliationPageProps) {
  const links = usePageLinks();
  const opened = links.filters?.tab as TransactionStatus | undefined;
  const [tab, setTab] = useState<TransactionStatus>(opened ?? 'pending');
  const query = useMemo(
    () => (filters: PageFilter, scope: Parameters<TableQuery>[1]) => ({
      ...tableQuery(filters, scope),
      status: [tab],
      ...(tab === 'pending' && filters.proposal.length > 0 && { proposal: filters.proposal }),
      ...(tab === 'pending' && filters.level.length > 0 && { level: filters.level }),
      ...(tab !== 'pending' && approvalQuery(filters)),
    }),
    [tab],
  );
  const [startTab] = useState(tab);
  const config = useMemo(
    () => ({
      ...table,
      list: listWithoutSummary,
      query: query as unknown as TableQuery,
      defaultSort: sortOf(startTab),
      filters: {
        ...table.filters,
        defaults: {
          ...table.filters.defaults,
          proposal: [],
          level: [],
          ...noApprovalFilter,
        } as typeof table.filters.defaults,
      },
    }),
    [query, startTab],
  );
  const state = useDataPage(config, scope);

  const [counts, setCounts] = useState<Record<TransactionStatus, number>>();
  const [countsSettled, setCountsSettled] = useState(false);
  const answered = (state.answer !== undefined && countsSettled) || state.error;
  const opening = useLoadingIndicator(!answered);
  const onShown = useContext(ReportShownContext);
  useEffect(() => {
    if (answered || opening) onShown();
  }, [answered, opening, onShown]);

  const [writes, setWrites] = useState(0);
  const { filters, search } = state;
  const { year, currency, currencySymbol } = scope;
  const allColumns = useMemo(
    () => [...table.columns, ...(tab === 'pending' ? proposalColumns : approvalColumns)],
    [tab],
  );
  const columns = useMemo(() => toggledColumns(allColumns, scope.converted), [allColumns, scope.converted]);
  useEffect(() => {
    let current = true;
    const filter = { ...tableQuery(filters, { year, currency, currencySymbol }), search };
    const approval = approvalQuery(filters as PageFilter);
    const count = (more: object = {}) => window.api.transactions.statusCounts({ ...filter, ...more });
    const countCalls = Object.keys(approval).length > 0 ? [count(), count(approval)] : [count()];
    Promise.all(countCalls).then(
      ([all, approved = all]) => {
        if (!current) return;
        setCounts({ ...approved, pending: all.pending });
        setCountsSettled(true);
      },
      () => current && setCountsSettled(true),
    );
    return () => {
      current = false;
    };
  }, [filters, year, currency, currencySymbol, search, writes]);

  const [ruleChoices, setRuleChoices] = useState<{ rules: { id: number; name: string }[]; writes?: number }>({
    rules: [],
  });
  const approvalTab = tab !== 'pending';
  useEffect(() => {
    if (!approvalTab) return;
    let current = true;
    void window.api.approvals.ruleChoices().then(
      (rules) => current && setRuleChoices({ rules, writes }),
      () => {},
    );
    return () => {
      current = false;
    };
  }, [approvalTab, writes]);

  if (approvalTab && ruleChoices.writes === writes) {
    const own = filters as PageFilter;
    const approval_rule = own.approval_rule.filter((id) => ruleChoices.rules.some((rule) => String(rule.id) === id));
    if (approval_rule.length < own.approval_rule.length)
      state.setFilters({ ...own, approval_rule } as typeof state.filters);
  }

  const [detailsId, setDetailsId] = useState<number | null>(links.details ?? null);
  const [own, setOwn] = useState<TransactionRow | null>(null);
  const [firstRowAfterMove, setFirstRowAfterMove] = useState<{ id: number; mayHaveStayed: boolean } | null>(null);
  const [firstRowOfSteppedPage, setFirstRowOfSteppedPage] = useState(false);
  let shownId = detailsId;
  if (firstRowAfterMove !== null && !state.loading) {
    setFirstRowAfterMove(null);
    const { id, mayHaveStayed } = firstRowAfterMove;
    if (!mayHaveStayed || !state.rows.some((row) => row.id === id)) {
      shownId = state.rows.find((row) => row.id !== id)?.id ?? null;
      setDetailsId(shownId);
    }
  }
  if (firstRowOfSteppedPage && !state.loading) {
    setFirstRowOfSteppedPage(false);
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

  const stepPage = (step: -1 | 1) => {
    const next = state.page + step;
    if (next < 1 || next > Math.ceil(state.total / state.pageSize)) return;
    state.setPage(next);
    setFirstRowOfSteppedPage(true);
  };

  const [toast, setToast] = useState<(Moved & { key: number }) | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const { loads, shown, ready } = usePanelReveal(detailsRow !== undefined, detailsRow?.id);
  const panelRow = useHeldRecord(detailsRow, ready);

  const pendingId = detailsRow?.status === 'pending' ? detailsRow.id : undefined;
  const hasMatches =
    detailsRow?.proposal != null && (detailsRow.proposal.level !== 'unmatched' || detailsRow.review === 'bank');
  const doneId =
    detailsRow && (detailsRow.records > 0 || detailsRow.status === 'ignored' || detailsRow.review !== null)
      ? detailsRow.id
      : undefined;
  const { data: loadedApproval } = usePanelLoad(
    doneId,
    async () => ({ id: doneId as number, data: await window.api.approvals.of(doneId as number) }),
    [state.answer],
    loads,
  );
  const approval = panelRow && loadedApproval?.id === panelRow.id ? loadedApproval.data : null;
  const historyId = detailsRow?.id;
  const { data: loadedHistory } = usePanelLoad(
    historyId,
    async () => ({ id: historyId as number, data: await window.api.transactionHistory.of(historyId as number) }),
    [state.answer],
    loads,
  );
  const history =
    panelRow && loadedHistory?.id === panelRow.id ? historyOf(loadedHistory.data, table.columns) : undefined;
  const [runningWrites, setRunningWrites] = useState(0);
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
  const proposalPredatesLastWrite = loadedProposal?.writes !== writes;
  const matchesDisabled = runningWrites > 0 || proposalPredatesLastWrite;
  const approveToRefocus = useRef<Element | null>(null);
  useEffect(() => {
    if (matchesDisabled) return;
    const button = approveToRefocus.current;
    approveToRefocus.current = null;
    const focused = document.activeElement;
    if (button instanceof HTMLElement && (focused === document.body || focused?.closest('[data-row-id]')))
      button.focus();
  }, [matchesDisabled]);

  const run = async <T,>(write: () => Promise<T>): Promise<T> => {
    setRunningWrites((count) => count + 1);
    try {
      return await write();
    } finally {
      setRunningWrites((count) => count - 1);
    }
  };

  const showTab = (next: TransactionStatus, details: number | null = null) => {
    setTab(next);
    const own = state.filters as PageFilter;
    if (next !== 'pending' && (own.proposal.length > 0 || own.level.length > 0))
      state.setFilters({ ...own, proposal: [], level: [] } as typeof state.filters);
    else if (next === 'pending' && approvalFiltersChanged(own)) state.setFilters({ ...own, ...noApprovalFilter });
    state.setSelection(noSelection);
    state.setSort(sortOf(next));
    state.setPage(1);
    setDetailsId(details);
  };

  const written = () => {
    state.reload();
    setWrites((count) => count + 1);
    links.onWrite?.();
    onWrite();
  };

  const moved = (id: number | undefined, toastOf: Moved, mayHaveStayed = false) => {
    written();
    if (id !== undefined && id === detailsId) setFirstRowAfterMove({ id, mayHaveStayed });
    setToast({ ...toastOf, key: Date.now() });
  };

  const ignore = (selection: number[] | object, one?: number) =>
    run(async () => {
      const result = await window.api.transactions.ignore(selection);
      if (!result.ok || result.data.ignored === 0) return;
      state.setSelection(noSelection);
      moved(one ?? detailsId ?? undefined, ignoredToast(result.data.ignored === 1 ? one : undefined));
    });

  const restore = (selection: number[] | object, one?: number) =>
    run(async () => {
      const result = await window.api.transactions.restore(selection);
      if (result.restored === 0) return;
      state.setSelection(noSelection);
      moved(one ?? detailsId ?? undefined, restoredToast(result.restored === 1 ? one : undefined));
    });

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
        config:
          table === 'debt_records'
            ? debtConfig(
                transactionId,
                values.kind === 'repayment' ? 'repayment' : 'opening',
                defaults.data.direction as DebtDirection | undefined,
              )
            : linkConfig(table, transactionId),
        ...(message ? { message } : {}),
      });
  };

  const approveMatch = async (transactionId: number, data: Proposal, match: ProposalMatch) => {
    approveToRefocus.current = document.activeElement;
    const keyed = data.matches.length > 1 || match.target !== undefined;
    const result = await run(async () => {
      const answer = await (keyed
        ? window.api.proposals.approve(transactionId, match.key)
        : window.api.proposals.approve(transactionId));
      if (answer.ok)
        moved(transactionId, {
          ...(answer.data.status === 'ignored'
            ? ignoredToast(transactionId)
            : approvedToast(transactionId, answer.data.approved)),
          approval: answer.data.approval_id ?? undefined,
        });
      return answer;
    });
    if (result.ok) return;
    if (match.target)
      return setToast({
        message: result.issues.map((issue) => issue.message).join('\n'),
        tone: 'warning',
        icon: CircleAlert,
        key: Date.now(),
      });
    if (match.table)
      await newRecord(
        transactionId,
        resultLinkTable(match.table),
        match.record,
        result.issues.map((issue) => issue.message).join('\n'),
      );
  };

  const [sharedProposals, setSharedProposals] = useState<{
    selection: Selection;
    matching: object;
    items: SharedProposal[];
  } | null>(null);
  const shared =
    sharedProposals?.selection === state.selection && sharedProposals.matching === state.matching
      ? sharedProposals.items
      : [];
  const latestMenuOpening = useRef(0);
  const readShared = (selected: number[] | object) => {
    const { selection, matching } = state;
    const own = ++latestMenuOpening.current;
    setSharedProposals(null);
    void window.api.proposals.shared(selected).then(
      (items) => own === latestMenuOpening.current && setSharedProposals({ selection, matching, items }),
      () => {},
    );
  };

  const approve = (selection: number[] | object, key?: string) =>
    run(async () => {
      const result = await (key === undefined
        ? window.api.proposals.batchApprove(selection)
        : window.api.proposals.batchApprove(selection, key));
      if (!result.ok) return;
      state.setSelection(noSelection);
      const { approved, ignored, failed } = result.data;
      const message = approvedText(result.data);
      if (approved === 0 && ignored === 0)
        return setToast({ message, tone: 'warning', icon: CircleAlert, key: Date.now() });
      moved(
        detailsId ?? undefined,
        {
          message,
          tone: failed === 0 ? 'success' : 'warning',
          icon: failed === 0 ? CircleCheck : CircleAlert,
          approval: result.data.approval_id ?? undefined,
        },
        true,
      );
    });

  const askUndo = (selection: number[] | object, one?: number) =>
    run(async () => {
      const counts = await window.api.approvals.undoCounts(selection, { edited: one !== undefined });
      if (counts.undone === 0)
        return setToast({ message: undoneText(counts), tone: 'warning', icon: CircleAlert, key: Date.now() });
      setOpen({ kind: 'undo', selection, one, counts });
    });

  const undo = (selection: number[] | object, one?: number) =>
    run(async () => {
      const result = await window.api.approvals.undo(selection, { edited: one !== undefined });
      if (!result.ok) return result.issues.map((issue) => issue.message).join('\n');
      setOpen(null);
      state.setSelection(noSelection);
      moved(
        one ?? detailsId ?? undefined,
        { message: undoneText(result.data), tone: 'warning', icon: Undo2, tab: result.data.status, id: one },
        true,
      );
      return null;
    });

  const editRecord = async (transactionId: number, record: LinkedRecord, kind: 'edit' | 'split' = 'edit') => {
    const answer = await recordApis()[record.table].list({ transaction_id: [transactionId], size: 100 });
    const row = answer.items.find((item) => item.id === record.id);
    if (row)
      setOpen({
        kind,
        record,
        transactionId,
        row: row,
        config: linkConfig(record.table, transactionId, kind === 'split' ? record.id : undefined),
      });
  };

  const recordWritten = (transactionId: number, change: 'made' | 'saved' | 'deleted' = 'saved') =>
    run(async () => {
      setOpen(null);
      const reviewed = (detailsRow?.id === transactionId ? detailsRow.review : null) !== null;
      const records = await window.api.transactionLinks.records(transactionId);
      const status = records.ok ? records.data.status : tab;
      if (status === tab) return written();
      const pendingToast = change === 'deleted' ? deletedToast : changedToast;
      const offer = change === 'made' && records.ok && records.data.records.length === 1 && !reviewed && offersRule();
      moved(
        transactionId,
        status === 'approved'
          ? { ...approvedToast(transactionId), ...(offer ? { rule: transactionId } : {}) }
          : pendingToast(transactionId),
      );
    });

  const openRule = async (transactionId: number, offered: boolean) => {
    const [listed, records] = await Promise.all([
      window.api.transactions.list({ id: [transactionId], currency: scope.currency, summary: false }),
      window.api.transactionLinks.records(transactionId),
    ]);
    const row = listed.items[0];
    if (!row || !records.ok) return;
    if (row.status === 'ignored')
      return setOpen({ kind: 'rule', transaction: row, result: { action: 'ignore' }, offered });
    const [record] = records.data.records;
    if (!record) return;
    const answer = await recordApis()[record.table].list({ transaction_id: [transactionId], size: 100 });
    const stored = answer.items.find((item) => item.id === record.id);
    if (stored)
      setOpen({
        kind: 'rule',
        transaction: row,
        result: resultOfRecord(record.table, stored),
        offered,
      });
  };

  const ruleSaved = (notice: RuleSaveNotice | null) => {
    setOpen(null);
    written();
    if (!notice || notice.reviews > 0) return;
    const { approved } = notice;
    setToast({
      message: approvedText({ ...approved, left: 0 }),
      ...(approved.failed > 0 ? { tone: 'warning', icon: CircleAlert } : { tone: 'success', icon: CircleCheck }),
      approval: approved.approval_id ?? undefined,
      key: Date.now(),
    });
  };

  const { tab: toastTab, approval: toastApproval, rule: toastRule } = toast ?? {};
  const openToast = toastTab && { label: 'Open', onClick: () => showTab(toastTab, toast?.id ?? null) };
  const toastAction =
    toastRule !== undefined
      ? { label: 'Make a rule', onClick: () => void openRule(toastRule, true) }
      : toastApproval === undefined
        ? openToast
        : { label: 'Undo', onClick: () => void askUndo({ approval_id: [toastApproval] }) };

  const selectedCount = state.selection.all ? state.total - state.selection.except.length : state.selection.ids.length;
  const tabs = (Object.keys(tabViews) as TransactionStatus[]).map((value) => ({
    value,
    label: counts ? `${tabViews[value].label} (${counts[value]})` : tabViews[value].label,
    tone: tabViews[value].tone,
    icon: tabViews[value].icon,
  }));

  const undoButton = panelRow && panelRow.status !== 'ignored' && approval && (
    <Button
      variant="secondary"
      icon={Undo2}
      disabled={runningWrites > 0}
      onClick={() => void askUndo([panelRow.id], panelRow.id)}
    >
      Undo approval
    </Button>
  );
  const ruleButton = panelRow &&
    panelRow.review === null &&
    ((panelRow.status === 'approved' && panelRow.records === 1) || panelRow.status === 'ignored') && (
      <Button variant="secondary" icon={ListPlus} onClick={() => void openRule(panelRow.id, false)}>
        Make a rule
      </Button>
    );
  const parts = panelRow?.review === 'bank' && panelRow.records > 1;
  let actions: ReactNode = (undoButton || ruleButton) && (
    <>
      {undoButton}
      {ruleButton}
    </>
  );
  if (panelRow?.status === 'pending')
    actions = (
      <>
        <ActionMenu
          items={newRecordItems(panelRow.institution_kind)}
          onSelect={(value) => {
            const { table, kind } = itemTable(value);
            void newRecord(panelRow.id, table, kind ? { kind } : {});
          }}
          trigger={
            <Button variant="primary" icon={Plus} disabled={panelRow.review !== null && !parts}>
              New record
              <ChevronDown className="size-4" aria-hidden />
            </Button>
          }
        />
        <Button
          variant="secondary"
          icon={EyeOff}
          disabled={panelRow.records > 0 || panelRow.review !== null}
          onClick={() => void ignore([panelRow.id], panelRow.id)}
        >
          Ignore
        </Button>
        {undoButton}
      </>
    );
  else if (panelRow?.status === 'ignored')
    actions = (
      <>
        <Button variant="secondary" icon={RotateCcw} onClick={() => void restore([panelRow.id], panelRow.id)}>
          Restore
        </Button>
        {ruleButton}
      </>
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
                      {approvalTab &&
                        approvalFilters(
                          state.filters as PageFilter,
                          state.setFilters as (value: PageFilter) => void,
                          ruleChoices.rules,
                        )}
                    </>
                  ),
                  changed: state.filtersChanged,
                  onReset: state.resetFilters,
                },
              }}
              selectionToolbar={{
                selection: state.selection,
                total: state.total,
                onChange: state.setSelection,
                actions:
                  tab === 'pending' ? (
                    <>
                      <ActionMenu
                        items={[
                          { value: sureItem, label: 'Sure proposals' },
                          ...shared.map(({ key, label }) => ({ value: key, label })),
                        ]}
                        onOpen={() => readShared(state.selected())}
                        onSelect={(value) => void approve(state.selected(), value === sureItem ? undefined : value)}
                        trigger={
                          <Button variant="success" toolbar icon={CircleCheck} disabled={runningWrites > 0}>
                            Approve
                            <ChevronDown className="size-4" aria-hidden />
                          </Button>
                        }
                      />
                      <Button variant="secondary" toolbar icon={EyeOff} onClick={() => void ignore(state.selected())}>
                        Ignore
                      </Button>
                    </>
                  ) : tab === 'approved' ? (
                    <Button
                      variant="secondary"
                      toolbar
                      icon={Undo2}
                      disabled={runningWrites > 0}
                      onClick={() => void askUndo(state.selected())}
                    >
                      Undo
                    </Button>
                  ) : (
                    <Button variant="secondary" toolbar icon={RotateCcw} onClick={() => void restore(state.selected())}>
                      {`Restore (${selectedCount})`}
                    </Button>
                  ),
              }}
            />
            <DataTable
              label="Reconciliation"
              columns={columns}
              rows={state.rows}
              sort={state.sort}
              onSortChange={state.setSort}
              total={state.total}
              selection={state.selection}
              onSelectionChange={state.setSelection}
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
              details={[...detailsOf(table.columns, panelRow), ...approvalDetails(approval, panelRow)]}
              relations={null}
              actions={actions}
              history={history}
              onClose={() => setDetailsId(null)}
            >
              {shownProposal && (shownProposal.matches.length > 0 || shownProposal.bank) && (
                <ProposalSection
                  options={shownProposal.matches.length > 1 ? (shownProposal.label ?? undefined) : undefined}
                  change={
                    shownProposal.bank && {
                      time: formatDateTime(shownProposal.bank.at),
                      lines: changeLines(shownProposal.bank.changes, table.columns),
                    }
                  }
                  matches={shownProposal.matches.map((match) =>
                    matchItem(
                      match,
                      (id, status) => (status === tab ? setDetailsId(id) : showTab(status, id)),
                      shownProposal.bank !== undefined,
                    ),
                  )}
                  disabled={matchesDisabled}
                  onApprove={(item) => {
                    const match = matchOf(shownProposal, item);
                    if (match) void approveMatch(panelRow.id, shownProposal, match);
                  }}
                  onEdit={(item) => {
                    const match = matchOf(shownProposal, item);
                    if (match?.table) void newRecord(panelRow.id, resultLinkTable(match.table), match.record);
                  }}
                />
              )}
              <LinkedRecords
                id={detailsRow.id}
                version={state.answer}
                onEdit={(record) => void editRecord(panelRow.id, record)}
                onSplit={(record) => void editRecord(panelRow.id, record, 'split')}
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
          title={`Add ${open.table === 'debt_records' ? open.config.title : recordNames[open.table]}`}
          record={open.defaults}
          locked={lockedOnAdd(open.table, open.defaults, open.config)}
          notice={open.config.lockedOnAdd?.notice ?? newLockedNotice}
          message={open.message}
          onSaved={() => void recordWritten(open.transactionId, 'made')}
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
      {open?.kind === 'split' && (
        <LinkedRecordDialog
          config={open.config}
          mode="split"
          title={`Split ${recordNames[open.record.table]}`}
          record={open.row}
          locked={lockedOnAdd(open.record.table, open.row, open.config)}
          notice={open.config.lockedOnAdd?.notice ?? newLockedNotice}
          onSaved={() => void recordWritten(open.transactionId)}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === 'undo' && (
        <UndoApprovalDialog
          counts={open.counts}
          one={open.one !== undefined}
          onUndo={() => undo(open.selection, open.one)}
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
      {open?.kind === 'rule' && (
        <RuleFromRecordDialog
          transaction={open.transaction}
          result={open.result}
          offered={open.offered}
          onSaved={ruleSaved}
          onClose={() => setOpen(null)}
        />
      )}
      {toast && (
        <Toast
          key={toast.key}
          tone={toast.tone}
          icon={toast.icon}
          message={toast.message}
          action={toastAction}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}
