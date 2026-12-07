import { formatRunway, formatRunwayDelta } from '../../components/reports';
import type { ReportColumn } from '../../components/reports';
import { formatAmount, withSymbol } from '../../format/formatters';
import { chartFallbackPalette } from '../../styles/chart-colors';
import { shownNumber } from '../shared/shown-number';
import type { CapitalAccountRow, CapitalAccountsReport, RunwayScenariosReport } from '@services';

export type AccountFilter = 'all' | 'bank' | 'cash';
export type RunwayBasis = 'net_worth' | 'liquid_cash';

export const SCENARIO_META: Record<
  'minimum' | 'baseline' | 'stress',
  { title: string; badge: string; badgeTone: 'success' | 'info' | 'warning' }
> = {
  minimum: { title: 'Minimum', badge: 'Mandatory only', badgeTone: 'success' },
  baseline: { title: 'Current Baseline', badge: 'Average', badgeTone: 'info' },
  stress: { title: 'Stress Test', badge: '+30% Spend', badgeTone: 'warning' },
};

export type CapitalAccountTableRow = {
  key: string;
  institution: string;
  account: string;
  currency: string;
  amount: number;
  percent: number | null;
  color: string | null;
  isDeduction?: boolean;
  source: CapitalAccountRow | null;
};

export type CapitalAccountCurrencyRow = {
  key: string;
  currency: string;
  original_amount: number;
  amount: number;
  percent: number | null;
  date: string;
};

export type RunwayScenarioTableRow = {
  key: string;
  scenario: string;
  monthly_spend: number;
  without_passive: string;
  with_passive: string;
  passive_boost: string;
  passive_coverage: number | null;
};

function amountTone(value: number, isDeduction = false): 'danger' | null {
  if (isDeduction || value < 0) return 'danger';
  return null;
}

/** Builds rows, tax-due footer rows, and Total/Net Total row for Accounts & Cash Balances. */
export function buildCapitalAccountsTable(
  report: CapitalAccountsReport,
  taxesDueByYear: { tax_year: number; due: number }[],
  filter: AccountFilter,
): {
  rows: CapitalAccountTableRow[];
  footerRows: CapitalAccountTableRow[];
  total: CapitalAccountTableRow;
} {
  const filtered = report.rows.filter((row) => filter === 'all' || row.kind === filter);
  const positiveBase = filtered.reduce((sum, row) => (row.amount > 0 ? sum + row.amount : sum), 0);

  const rows: CapitalAccountTableRow[] = filtered.map((row, rank) => {
    const percent =
      filter === 'all' ? row.percent : row.amount > 0 && positiveBase > 0 ? (row.amount / positiveBase) * 100 : null;
    const accountName = [row.account, shownNumber(row)].filter(Boolean).join(' ');
    return {
      key: String(row.account_id),
      institution: row.institution,
      account: accountName,
      currency: row.currency ?? 'Multi-currency',
      amount: row.amount,
      percent,
      color: chartFallbackPalette[rank % chartFallbackPalette.length],
      source: row,
    };
  });

  const filteredTotal = filter === 'all' ? report.total : filter === 'bank' ? report.banks : report.cash;
  const showTaxes = filter === 'all' && report.taxes_due > 0;

  const footerRows: CapitalAccountTableRow[] = showTaxes
    ? taxesDueByYear.length > 0
      ? taxesDueByYear.map((item) => ({
          key: `tax-due-${item.tax_year}`,
          institution: taxesDueByYear.length > 1 ? `Taxes Due (${item.tax_year})` : 'Taxes Due',
          account: '',
          currency: '',
          amount: -item.due,
          percent: null,
          color: null,
          isDeduction: true,
          source: null,
        }))
      : [
          {
            key: 'tax-due',
            institution: 'Taxes Due',
            account: '',
            currency: '',
            amount: -report.taxes_due,
            percent: null,
            color: null,
            isDeduction: true,
            source: null,
          },
        ]
    : [];

  const totalAmount = showTaxes ? report.net_total : filteredTotal;
  const total: CapitalAccountTableRow = {
    key: 'total',
    institution: showTaxes ? 'Net Total' : 'Total',
    account: '',
    currency: '',
    amount: totalAmount,
    percent: positiveBase > 0 ? 100 : null,
    color: null,
    source: null,
  };

  return { rows, footerRows, total };
}

/** Columns for Accounts & Cash Balances table. */
export function capitalAccountsColumns(currency: string): ReportColumn<CapitalAccountTableRow>[] {
  return [
    {
      key: 'institution',
      header: 'Institution',
      kind: 'text',
      minWidth: 'min-w-[11rem]',
      sortable: true,
      value: (row) => row.institution,
    },
    {
      key: 'account',
      header: 'Account',
      kind: 'text',
      minWidth: 'min-w-[12rem]',
      sortable: true,
      value: (row) => row.account,
    },
    {
      key: 'currency',
      header: 'Currency',
      kind: 'text',
      sortable: true,
      value: (row) => row.currency,
    },
    {
      key: 'amount',
      header: 'Balance',
      fileHeader: `Balance (${currency})`,
      kind: 'amount',
      sortable: true,
      tone: (row) => amountTone(row.amount, row.isDeduction),
      value: (row) => row.amount,
    },
    {
      key: 'percent',
      header: 'Share',
      fileHeader: 'Share %',
      kind: 'shareBar',
      sortable: true,
      barColor: (row) => row.color,
      value: (row) => row.percent,
    },
  ];
}

/** Builds rows for the original-currency drill-down of one account. */
export function buildAccountDrilldownRows(row: CapitalAccountRow): CapitalAccountCurrencyRow[] {
  return row.currencies.map((item) => ({
    key: `${row.account_id}-${item.currency}`,
    currency: item.currency,
    original_amount: item.original_amount,
    amount: item.amount,
    percent: item.percent,
    date: item.date,
  }));
}

/** Columns for the original-currency drill-down table of an account. */
export function accountDrilldownColumns(): ReportColumn<CapitalAccountCurrencyRow>[] {
  return [
    {
      key: 'original_amount',
      header: 'Original Balance',
      kind: 'text',
      value: (row) => withSymbol(formatAmount(row.original_amount), row.currency),
    },
    {
      key: 'amount',
      header: 'Converted',
      kind: 'amount',
      value: (row) => row.amount,
    },
    {
      key: 'percent',
      header: 'Share of Account',
      kind: 'shareBar',
      value: (row) => row.percent,
    },
  ];
}

/** Builds rows for Capital Runway Scenarios table and CSV export. */
export function buildRunwayScenarioRows(report: RunwayScenariosReport, basis: RunwayBasis): RunwayScenarioTableRow[] {
  return report.scenarios.map((scenario) => {
    const withoutPassive = scenario.without_passive[basis];
    const withPassive = scenario.with_passive[basis];
    const gainMonths = scenario.gain_months[basis];
    const passiveBoost = scenario.covered ? 'No end' : gainMonths !== null ? formatRunwayDelta(gainMonths) : '—';
    return {
      key: scenario.key,
      scenario: SCENARIO_META[scenario.key].title,
      monthly_spend: scenario.monthly_spend,
      without_passive: formatRunway(withoutPassive),
      with_passive: formatRunway(withPassive, scenario.covered),
      passive_boost: passiveBoost,
      passive_coverage: scenario.passive_coverage_percent,
    };
  });
}

/** Columns for Capital Runway Scenarios table and CSV export. */
export function runwayScenarioColumns(currency: string): ReportColumn<RunwayScenarioTableRow>[] {
  return [
    {
      key: 'scenario',
      header: 'Scenario',
      kind: 'text',
      minWidth: 'min-w-[14rem]',
      value: (row) => row.scenario,
    },
    {
      key: 'monthly_spend',
      header: 'Monthly Spend',
      fileHeader: `Monthly Spend (${currency})`,
      kind: 'amount',
      value: (row) => row.monthly_spend,
    },
    {
      key: 'without_passive',
      header: 'Without Passive',
      kind: 'text',
      value: (row) => row.without_passive,
    },
    {
      key: 'with_passive',
      header: 'With Net Passive',
      kind: 'text',
      value: (row) => row.with_passive,
    },
    {
      key: 'passive_boost',
      header: 'Passive Boost',
      kind: 'text',
      value: (row) => row.passive_boost,
    },
    {
      key: 'passive_coverage',
      header: 'Passive Coverage',
      fileHeader: 'Passive Coverage %',
      kind: 'percent',
      value: (row) => row.passive_coverage,
    },
  ];
}
