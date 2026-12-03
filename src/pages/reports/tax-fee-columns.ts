import type { ReportColumn } from '../../components/reports';
import { chartFallbackPalette, feeTypeColors, taxTypeColors } from '../../styles/chart-colors';
import type { FeeTypeKey, FeeTypeRow, TaxFeeSummaryReport, TaxTypeRow, TaxesDueCategory } from '@services';

export type TaxFeeGroup = 'taxes' | 'due' | 'fees';

const TAX_TYPE_LABELS: Record<TaxTypeRow['type'], string> = {
  tax: 'Tax',
  social: 'Social',
  medical: 'Medical',
  military: 'Military',
  unknown: 'Unknown',
};

const FEE_TYPE_LABELS: Record<FeeTypeKey, string> = {
  atm: 'ATM',
  banking: 'Banking',
  broker: 'Broker',
  unknown: 'Unknown',
  hidden_fee: 'Hidden Fee',
};

/** Display label of a tax type in the Taxes & Fees report. */
export function taxTypeName(type: TaxTypeRow['type']): string {
  return TAX_TYPE_LABELS[type] ?? type;
}

/** Display label of a fee type (commission type or hidden fee) in the Taxes & Fees report. */
export function feeTypeName(type: FeeTypeKey): string {
  return FEE_TYPE_LABELS[type] ?? type;
}

/** Fixed color of a tax type. */
export function taxTypeColor(type: TaxTypeRow['type']): string {
  return taxTypeColors[type];
}

/** Fixed color of a fee type. */
export function feeTypeColor(type: FeeTypeKey): string {
  return feeTypeColors[type];
}

/** Deterministic color of an income category row in Taxes Due. */
export function dueCategoryColor(row: Pick<TaxesDueCategory, 'category_id' | 'color'>): string {
  if (row.color) return row.color;
  return chartFallbackPalette[Math.abs(row.category_id) % chartFallbackPalette.length];
}

/** One row of the Taxes breakdown table (data row or bold Total row). */
export type TaxBreakdownRow = {
  key: string;
  type: TaxTypeRow['type'] | null;
  label: string;
  color: string | null;
  total: number;
  share: number | null;
  direct: number;
  withheld: number;
  count: number;
  countries: TaxTypeRow['countries'];
};

/** One row of the Taxes Due breakdown table (data row or bold Total row). */
export type TaxesDueBreakdownRow = {
  key: string;
  category_id: number | null;
  label: string;
  color: string | null;
  gross: number;
  tax_rate: number | null;
  expected: number;
  paid: number;
  due: number;
};

/** One row of the Fees breakdown table (data row or bold Total row). */
export type FeeBreakdownRow = {
  key: string;
  type: FeeTypeKey | null;
  label: string;
  source: string;
  color: string | null;
  total: number;
  share: number | null;
  count: number;
  institutions: FeeTypeRow['institutions'];
};

export function buildTaxBreakdownRows(summary: TaxFeeSummaryReport): {
  rows: TaxBreakdownRow[];
  total: TaxBreakdownRow;
} {
  const rows: TaxBreakdownRow[] = summary.taxes_by_type.map((row) => ({
    key: `taxes:${row.type}`,
    type: row.type,
    label: taxTypeName(row.type),
    color: taxTypeColor(row.type),
    total: row.total,
    share: row.total_percent,
    direct: row.direct,
    withheld: row.withheld,
    count: row.count,
    countries: row.countries,
  }));
  const count = rows.reduce((sum, row) => sum + row.count, 0);
  const total: TaxBreakdownRow = {
    key: 'total',
    type: null,
    label: 'Total',
    color: null,
    total: summary.taxes,
    share: summary.taxes > 0 ? 100 : null,
    direct: summary.direct_taxes,
    withheld: summary.withheld_taxes,
    count,
    countries: [],
  };
  return { rows, total };
}

export function buildTaxesDueBreakdownRows(summary: TaxFeeSummaryReport): {
  rows: TaxesDueBreakdownRow[];
  total: TaxesDueBreakdownRow;
} {
  const { taxes_due } = summary;
  const rows: TaxesDueBreakdownRow[] = taxes_due.by_category.map((row) => ({
    key: `due:${row.category_id}`,
    category_id: row.category_id,
    label: row.category,
    color: dueCategoryColor(row),
    gross: row.gross,
    tax_rate: row.tax_rate,
    expected: row.expected,
    paid: row.paid,
    due: row.due,
  }));
  const total: TaxesDueBreakdownRow = {
    key: 'total',
    category_id: null,
    label: 'Total',
    color: null,
    gross: taxes_due.gross,
    tax_rate: taxes_due.expected_rate,
    expected: taxes_due.expected,
    paid: taxes_due.paid,
    due: taxes_due.due,
  };
  return { rows, total };
}

export function buildFeeBreakdownRows(summary: TaxFeeSummaryReport): {
  rows: FeeBreakdownRow[];
  total: FeeBreakdownRow;
} {
  const rows: FeeBreakdownRow[] = summary.fees_by_type.map((row) => ({
    key: `fees:${row.type}`,
    type: row.type,
    label: feeTypeName(row.type),
    source: row.type === 'hidden_fee' ? 'Transfers' : 'Commissions',
    color: feeTypeColor(row.type),
    total: row.total,
    share: row.total_percent,
    count: row.count,
    institutions: row.institutions,
  }));
  const count = rows.reduce((sum, row) => sum + row.count, 0);
  const total: FeeBreakdownRow = {
    key: 'total',
    type: null,
    label: 'Total',
    source: '',
    color: null,
    total: summary.fees,
    share: summary.fees > 0 ? 100 : null,
    count,
    institutions: [],
  };
  return { rows, total };
}

/** Columns of the Taxes Breakdown table. */
export function taxBreakdownColumns(currency: string): ReportColumn<TaxBreakdownRow>[] {
  return [
    {
      key: 'type',
      header: 'Tax Type',
      kind: 'text',
      sortable: true,
      color: (row) => row.color,
      value: (row) => row.label,
    },
    {
      key: 'total',
      header: 'Total',
      fileHeader: `Total (${currency})`,
      kind: 'amount',
      sortable: true,
      value: (row) => row.total,
    },
    {
      key: 'share',
      header: 'Share',
      fileHeader: 'Share %',
      kind: 'shareBar',
      sortable: true,
      barColor: (row) => row.color,
      value: (row) => row.share,
    },
    {
      key: 'direct',
      header: 'Direct',
      fileHeader: `Direct (${currency})`,
      kind: 'amount',
      muteZero: true,
      sortable: true,
      value: (row) => row.direct,
    },
    {
      key: 'withheld',
      header: 'Withheld',
      fileHeader: `Withheld (${currency})`,
      kind: 'amount',
      muteZero: true,
      sortable: true,
      value: (row) => row.withheld,
    },
    {
      key: 'count',
      header: 'Count',
      fileHeader: 'Count',
      kind: 'count',
      decimals: 0,
      sortable: true,
      value: (row) => row.count,
    },
  ];
}

/** Columns of the Taxes Due Breakdown table. */
export function taxesDueBreakdownColumns(currency: string): ReportColumn<TaxesDueBreakdownRow>[] {
  return [
    {
      key: 'category',
      header: 'Income Category',
      kind: 'text',
      sortable: true,
      color: (row) => row.color,
      value: (row) => row.label,
    },
    {
      key: 'gross',
      header: 'Gross Income',
      fileHeader: `Gross Income (${currency})`,
      kind: 'amount',
      sortable: true,
      value: (row) => row.gross,
    },
    {
      key: 'tax_rate',
      header: 'Expected Rate',
      fileHeader: 'Expected Rate %',
      kind: 'percent',
      sortable: true,
      value: (row) => row.tax_rate,
    },
    {
      key: 'expected',
      header: 'Expected Tax',
      fileHeader: `Expected Tax (${currency})`,
      kind: 'amount',
      sortable: true,
      value: (row) => row.expected,
    },
    {
      key: 'paid',
      header: 'Paid',
      fileHeader: `Paid (${currency})`,
      kind: 'amount',
      muteZero: true,
      sortable: true,
      value: (row) => row.paid,
    },
    {
      key: 'due',
      header: 'Taxes Due',
      fileHeader: `Taxes Due (${currency})`,
      kind: 'amount',
      zeroLabel: 'Settled',
      sortable: true,
      value: (row) => row.due,
    },
  ];
}

/** Columns of the Fees Breakdown table. */
export function feeBreakdownColumns(currency: string): ReportColumn<FeeBreakdownRow>[] {
  return [
    {
      key: 'type',
      header: 'Fee Type',
      kind: 'text',
      sortable: true,
      color: (row) => row.color,
      value: (row) => row.label,
    },
    {
      key: 'source',
      header: 'Source',
      kind: 'text',
      sortable: true,
      value: (row) => row.source,
    },
    {
      key: 'total',
      header: 'Total',
      fileHeader: `Total (${currency})`,
      kind: 'amount',
      sortable: true,
      value: (row) => row.total,
    },
    {
      key: 'share',
      header: 'Share',
      fileHeader: 'Share %',
      kind: 'shareBar',
      sortable: true,
      barColor: (row) => row.color,
      value: (row) => row.share,
    },
    {
      key: 'count',
      header: 'Count',
      fileHeader: 'Count',
      kind: 'count',
      decimals: 0,
      sortable: true,
      value: (row) => row.count,
    },
  ];
}
