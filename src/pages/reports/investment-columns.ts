import type { ReportColumn } from '../../components/reports';
import { assetClassColors, chartFallbackPalette } from '../../styles/chart-colors';
import type { HoldingGroup, HoldingPart, HoldingRow, HoldingsReport, InvestmentAllTimeReport } from '@services';

type AllTimeRow = InvestmentAllTimeReport['rows'][number];

const ASSET_CLASS_LABELS: Record<string, string> = {
  equities: 'Equities',
  bonds: 'Bonds',
  reit: 'REIT',
  commodities: 'Commodities',
  unknown: 'Unknown',
};

export const HOLDING_GROUP_LABELS: Record<HoldingGroup, string> = {
  asset_class: 'Asset Class',
  stock: 'Stock',
  broker: 'Broker',
};

/** Display label of an asset class key (`'equities'` → `'Equities'`, `'unknown'` → `'Unknown'`). */
export function assetClassLabel(key: string): string {
  return ASSET_CLASS_LABELS[key] ?? key;
}

/** Fixed color for an asset class key, falling back to `unknown` gray. */
export function assetClassColor(key: string): string {
  if (key in assetClassColors) return assetClassColors[key as keyof typeof assetClassColors];
  return assetClassColors.unknown;
}

/** Display name for a holding or all-time row by group. */
export function holdingDisplayName(group: HoldingGroup, name: string): string {
  return group === 'asset_class' ? assetClassLabel(name) : name;
}

/** Display color for a holding or all-time row: fixed for asset classes, fallback palette by rank for stocks/brokers. */
export function holdingColor(group: HoldingGroup, key: string, rank: number): string {
  if (group === 'asset_class') return assetClassColor(key);
  return chartFallbackPalette[rank % chartFallbackPalette.length];
}

function gainTone(value: number | null): 'success' | 'danger' | null {
  if (value === null || Math.abs(value) < 0.005) return null;
  return value > 0 ? 'success' : 'danger';
}

function costTone(value: number | null): 'danger' | null {
  if (value === null || Math.abs(value) < 0.005) return null;
  return value > 0 ? 'danger' : null;
}

/** One row of the Holdings Breakdown table with resolved display name and color. */
export type HoldingsTableRow = {
  key: string;
  group: HoldingGroup;
  name: string;
  color: string | null;
  quantity: number | null;
  cost_basis: number;
  market_value: number;
  weight: number | null;
  unrealized: number;
  return_percent: number | null;
  dividends_gross: number;
  /** Original backend row; `null` on the Total row. */
  source: HoldingRow | null;
};

/** Builds the Holdings Breakdown rows and bold Total row from a backend `HoldingsReport`. */
export function buildHoldingsTable(report: HoldingsReport): {
  rows: HoldingsTableRow[];
  total: HoldingsTableRow;
  colors: ReadonlyMap<string, string>;
} {
  const colors = new Map<string, string>();
  const rows: HoldingsTableRow[] = report.rows.map((row, rank) => {
    const color = holdingColor(report.group_by, row.key, rank);
    colors.set(row.key, color);
    return {
      key: row.key,
      group: report.group_by,
      name: holdingDisplayName(report.group_by, row.name),
      color,
      quantity: row.quantity,
      cost_basis: row.cost_basis,
      market_value: row.market_value,
      weight: row.weight,
      unrealized: row.unrealized.gain,
      return_percent: row.return_percent,
      dividends_gross: row.dividends.gross,
      source: row,
    };
  });

  const total: HoldingsTableRow = {
    key: 'total',
    group: report.group_by,
    name: 'Total',
    color: null,
    quantity: null,
    cost_basis: report.totals.cost_basis,
    market_value: report.totals.market_value,
    weight: report.totals.market_value > 0 ? 100 : null,
    unrealized: report.totals.unrealized.gain,
    return_percent: report.totals.return_percent,
    dividends_gross: report.totals.dividends.gross,
    source: null,
  };

  return { rows, total, colors };
}

/** Columns of the Holdings Breakdown table (user-interface.md). */
export function holdingsColumns({
  group,
  currency,
  isLoss,
}: {
  group: HoldingGroup;
  currency: string;
  isLoss: boolean;
}): ReportColumn<HoldingsTableRow>[] {
  const cols: ReportColumn<HoldingsTableRow>[] = [
    {
      key: 'name',
      header: HOLDING_GROUP_LABELS[group],
      kind: 'text',
      minWidth: 'min-w-[13rem]',
      sortable: true,
      color: (row) => row.color,
      value: (row) => row.name,
    },
  ];
  if (group === 'stock') {
    cols.push({
      key: 'quantity',
      header: 'Quantity',
      kind: 'count',
      decimals: 4,
      minDecimals: 0,
      sortable: true,
      value: (row) => row.quantity,
    });
  }
  const unrealizedLabel = isLoss ? 'Unrealized Loss' : 'Unrealized Gain';
  cols.push(
    {
      key: 'cost_basis',
      header: 'Cost Basis',
      fileHeader: `Cost Basis (${currency})`,
      kind: 'amount',
      sortable: true,
      value: (row) => row.cost_basis,
    },
    {
      key: 'market_value',
      header: 'Market Value',
      fileHeader: `Market Value (${currency})`,
      kind: 'amount',
      sortable: true,
      value: (row) => row.market_value,
    },
    {
      key: 'weight',
      header: 'Weight',
      fileHeader: 'Weight %',
      kind: 'shareBar',
      sortable: true,
      barColor: (row) => row.color,
      value: (row) => row.weight,
    },
    {
      key: 'unrealized',
      header: unrealizedLabel,
      fileHeader: `${unrealizedLabel} (${currency})`,
      kind: 'amount',
      sortable: true,
      tone: (row) => gainTone(row.unrealized),
      value: (row) => row.unrealized,
    },
    {
      key: 'return_percent',
      header: 'Return %',
      fileHeader: 'Return %',
      kind: 'percent',
      sortable: true,
      tone: (row) => gainTone(row.return_percent),
      value: (row) => row.return_percent,
    },
    {
      key: 'dividends',
      header: 'Dividends',
      fileHeader: `Dividends (${currency})`,
      kind: 'amount',
      muteZero: true,
      sortable: true,
      value: (row) => row.dividends_gross,
    },
  );
  return cols;
}

/** Columns for the drill-down table inside an expanded Holdings row. */
export function holdingDrilldownColumns(group: HoldingGroup): ReportColumn<HoldingPart>[] {
  if (group === 'stock') {
    return [
      { key: 'name', header: 'Broker', kind: 'text', value: (part) => part.name },
      {
        key: 'quantity',
        header: 'Quantity',
        kind: 'count',
        decimals: 4,
        minDecimals: 0,
        value: (part) => part.quantity,
      },
      { key: 'cost_basis', header: 'Cost Basis', kind: 'amount', value: (part) => part.cost_basis },
      { key: 'market_value', header: 'Market Value', kind: 'amount', value: (part) => part.market_value },
      { key: 'percent', header: 'Share', kind: 'percent', value: (part) => part.percent },
    ];
  }
  return [
    { key: 'name', header: 'Stock', kind: 'text', value: (part) => part.name },
    { key: 'quantity', header: 'Quantity', kind: 'count', decimals: 4, minDecimals: 0, value: (part) => part.quantity },
    { key: 'market_value', header: 'Market Value', kind: 'amount', value: (part) => part.market_value },
    { key: 'percent', header: 'Share', kind: 'percent', value: (part) => part.percent },
    {
      key: 'return_percent',
      header: 'Return %',
      kind: 'percent',
      tone: (part) => gainTone(part.return_percent),
      value: (part) => part.return_percent,
    },
  ];
}

/** One row of the All-Time Return Breakdown table with resolved display name and color. */
export type AllTimeTableRow = {
  key: string;
  name: string;
  color: string | null;
  closed: boolean;
  invested: number;
  cost_basis: number;
  unrealized: number;
  realized: number;
  dividends: number;
  taxes: number;
  commissions: number;
  net_return: number;
  return_percent: number | null;
  source: AllTimeRow | null;
};

/** Builds the All-Time Return Breakdown rows and bold Total row from a backend `InvestmentAllTimeReport`. */
export function buildAllTimeTable(report: InvestmentAllTimeReport): {
  rows: AllTimeTableRow[];
  total: AllTimeTableRow;
} {
  const rows: AllTimeTableRow[] = report.rows.map((row, rank) => ({
    key: row.key,
    name: holdingDisplayName(report.group_by, row.name),
    color: holdingColor(report.group_by, row.key, rank),
    closed: row.closed,
    invested: row.invested,
    cost_basis: row.cost_basis,
    unrealized: row.unrealized,
    realized: row.realized,
    dividends: row.dividends,
    taxes: row.taxes,
    commissions: row.commissions,
    net_return: row.net_return,
    return_percent: row.return_percent,
    source: row,
  }));

  const total: AllTimeTableRow = {
    key: 'total',
    name: 'Total',
    color: null,
    closed: false,
    invested: report.totals.invested,
    cost_basis: report.totals.cost_basis,
    unrealized: report.totals.unrealized,
    realized: report.totals.realized,
    dividends: report.totals.dividends,
    taxes: report.totals.taxes,
    commissions: report.totals.commissions,
    net_return: report.totals.net_return,
    return_percent: report.totals.return_percent,
    source: null,
  };

  return { rows, total };
}

/** Columns of the All-Time Return Breakdown table. */
export function allTimeColumns({
  group,
  currency,
}: {
  group: HoldingGroup;
  currency: string;
}): ReportColumn<AllTimeTableRow>[] {
  return [
    {
      key: 'name',
      header: HOLDING_GROUP_LABELS[group],
      kind: 'text',
      minWidth: 'min-w-[13rem]',
      sortable: true,
      color: (row) => row.color,
      badge: (row) => (row.closed ? 'Closed' : null),
      value: (row) => row.name,
    },
    {
      key: 'invested',
      header: 'Invested',
      fileHeader: `Invested (${currency})`,
      kind: 'amount',
      sortable: true,
      value: (row) => row.invested,
    },
    {
      key: 'cost_basis',
      header: 'Cost Basis',
      fileHeader: `Cost Basis (${currency})`,
      kind: 'amount',
      muteZero: true,
      sortable: true,
      value: (row) => row.cost_basis,
    },
    {
      key: 'unrealized',
      header: 'Unrealized Gain',
      fileHeader: `Unrealized Gain (${currency})`,
      kind: 'amount',
      muteZero: true,
      sortable: true,
      tone: (row) => gainTone(row.unrealized),
      value: (row) => row.unrealized,
    },
    {
      key: 'realized',
      header: 'Realized Gain',
      fileHeader: `Realized Gain (${currency})`,
      kind: 'amount',
      muteZero: true,
      sortable: true,
      tone: (row) => gainTone(row.realized),
      value: (row) => row.realized,
    },
    {
      key: 'dividends',
      header: 'Dividends',
      fileHeader: `Dividends (${currency})`,
      kind: 'amount',
      muteZero: true,
      sortable: true,
      value: (row) => row.dividends,
    },
    {
      key: 'taxes',
      header: 'Taxes',
      fileHeader: `Taxes (${currency})`,
      kind: 'amount',
      muteZero: true,
      sortable: true,
      tone: (row) => costTone(row.taxes),
      value: (row) => row.taxes,
    },
    {
      key: 'commissions',
      header: 'Commissions',
      fileHeader: `Commissions (${currency})`,
      kind: 'amount',
      muteZero: true,
      sortable: true,
      tone: (row) => costTone(row.commissions),
      value: (row) => row.commissions,
    },
    {
      key: 'net_return',
      header: 'Net Return',
      fileHeader: `Net Return (${currency})`,
      kind: 'amount',
      sortable: true,
      tone: (row) => gainTone(row.net_return),
      value: (row) => row.net_return,
    },
    {
      key: 'return_percent',
      header: 'Return %',
      fileHeader: 'Return %',
      kind: 'percent',
      sortable: true,
      tone: (row) => gainTone(row.return_percent),
      value: (row) => row.return_percent,
    },
  ];
}
