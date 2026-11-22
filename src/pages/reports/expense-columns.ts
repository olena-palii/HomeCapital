import type { ReportColumn } from '../../components/reports';
import type { SummaryRow } from '@services';

/** A field of a summary row that holds an amount or a percentage. */
type NumberField = { [K in keyof SummaryRow]: SummaryRow[K] extends number ? K : never }[keyof SummaryRow];

/**
 * An amount column of a summary and the column of its percentage of the total.
 * @param headers - in the table, and in full for the file.
 * @param currency - of the amounts, in the file header of the amount.
 */
function amountAndPercent(
  amount: NumberField,
  percent: NumberField,
  headers: { amount: string; percent: string; fullAmount: string; fullPercent: string },
  currency: string,
): ReportColumn<SummaryRow>[] {
  return [
    {
      key: amount,
      header: headers.amount,
      fileHeader: `${headers.fullAmount} (${currency})`,
      kind: 'amount',
      value: (row) => row[amount],
    },
    {
      key: percent,
      header: headers.percent,
      fileHeader: headers.fullPercent,
      kind: 'percent',
      value: (row) => row[percent],
    },
  ];
}

/**
 * The columns of Expense Summary and Expense Monthly ([user-interface.md 6.1](../../../docs/design/user-interface.md#expense-summary-table)).
 * @param currency - of the amounts, named in the file headers.
 */
export function expenseColumns(currency: string): ReportColumn<SummaryRow>[] {
  const pair = (amount: NumberField, percent: NumberField, short: [string, string], full: string) =>
    amountAndPercent(
      amount,
      percent,
      { amount: short[0], percent: short[1], fullAmount: full, fullPercent: `${full} %` },
      currency,
    );
  return [
    { key: 'category', header: 'Category', kind: 'text', value: (row) => row.category },
    ...pair('total', 'total_percent', ['Total', 'Total %'], 'Total'),
    ...pair('mandatory', 'mandatory_percent', ['Mandatory', 'Mand. %'], 'Mandatory'),
    ...pair('non_mandatory', 'non_mandatory_percent', ['Non-Mand.', 'Non-M. %'], 'Non-Mandatory'),
    ...pair('regular', 'regular_percent', ['Regular', 'Reg. %'], 'Regular'),
    ...pair('non_regular', 'non_regular_percent', ['Non-Reg.', 'Non-R. %'], 'Non-Regular'),
  ];
}
