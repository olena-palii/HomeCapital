import type { BalanceCheckDetails, BalanceCheckRow, WrittenBalanceLine } from '@services';
import { DetailsPanel } from '../../components/data';
import type { Detail, DetailDivider } from '../../components/data';
import { formatAmount, formatDate } from '../../format/formatters';
import { statusColors, statusName } from '../accounts/accounts';
import { CoverageBadge, DifferenceValue, RowAccount } from './check';
import { CoverageSection } from './CoverageSection';
import type { CoverageSectionProps } from './CoverageSection';
import { WrittenBalancesSection } from './WrittenBalancesSection';

export type BalanceCheckDetailsPanelProps = {
  row: BalanceCheckRow;
  /** The coverage and the written balances; none while they load. */
  details: BalanceCheckDetails | undefined;
  /** The selected year; none with all years selected. */
  year?: number;
  /** Keeps the panel unseen while it loads. */
  waiting?: boolean;
  onAddWritten: () => void;
  onDeleteWritten: (line: WrittenBalanceLine) => void;
  onOpenImports: CoverageSectionProps['onOpenImports'];
  onClose: () => void;
};

const number = (text: string) => <span className="font-numeric">{text}</span>;

/** Balance Check Details (user-interface.md 5.7): the values of a row, its coverage, and its written balances. */
export function BalanceCheckDetailsPanel({
  row,
  details,
  year,
  waiting,
  onAddWritten,
  onDeleteWritten,
  onOpenImports,
  onClose,
}: BalanceCheckDetailsPanelProps) {
  const written: (Detail | DetailDivider)[] =
    row.written === null
      ? []
      : [
          { divider: true },
          { label: 'Written', value: number(formatAmount(row.written)) },
          { label: 'Written On', value: number(formatDate(row.written_on!)) },
          { label: 'On That Day', value: number(formatAmount(row.on_that_day!)) },
          { label: 'Difference', value: <DifferenceValue difference={row.difference!} /> },
        ];
  const items: (Detail | DetailDivider)[] = [
    { label: 'Institution', value: <RowAccount row={row} show="institution" /> },
    { label: 'Account', value: <RowAccount row={row} show="account" /> },
    {
      label: 'Status',
      value: (
        <span className="inline-flex items-center gap-1.5">
          <span
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: statusColors[row.account_status] }}
            aria-hidden
          />
          {statusName(row.account_status)}
        </span>
      ),
    },
    { label: 'Currency', value: row.currency },
    { divider: true },
    { label: 'Balance', value: number(formatAmount(row.balance)) },
    {
      label: 'Last Transaction',
      // An empty value as the details panels of the other pages show it.
      value: row.last_transaction ? (
        number(formatDate(row.last_transaction))
      ) : (
        <span className="text-text-faint">{'\u2014'}</span>
      ),
    },
    ...written,
  ];
  return (
    <DetailsPanel
      title="Balance Check Details"
      badge={row.coverage ? <CoverageBadge coverage={row.coverage} variant="soft" /> : undefined}
      details={items}
      relations={null}
      waiting={waiting}
      onClose={onClose}
    >
      {details && (
        <>
          <CoverageSection
            year={year}
            coverage={details.coverage}
            stretches={details.stretches}
            onOpenImports={onOpenImports}
          />
          <WrittenBalancesSection
            currency={row.currency}
            lines={details.written}
            onAdd={onAddWritten}
            onDelete={onDeleteWritten}
          />
        </>
      )}
    </DetailsPanel>
  );
}
