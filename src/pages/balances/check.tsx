import type { BalanceCheckRow, StatementCoverage } from '@services';
import { StatusBadge } from '../../components/base';
import { formatDifference } from '../../format/formatters';
import { AccountLabel } from '../accounts/AccountLabel';
import { coverageViews } from './coverage';

export function CoverageBadge({
  coverage,
  variant = 'dot',
}: {
  coverage: StatementCoverage | null;
  variant?: 'dot' | 'soft';
}) {
  if (!coverage) return null;
  const { kind, icon, label } = coverageViews[coverage];
  return <StatusBadge kind={kind} icon={icon} label={label} variant={variant} />;
}

export function RowAccount({ row, show }: { row: BalanceCheckRow; show?: 'institution' | 'account' }) {
  return (
    <AccountLabel
      institutionName={row.institution_name}
      institutionKind={row.institution_kind}
      name={row.account_name}
      currency={row.account_currency}
      accountNumber={row.account_number}
      iban={row.iban}
      inline={show !== undefined}
      show={show}
    />
  );
}

export function DifferenceValue({ difference }: { difference: number }) {
  return difference === 0 ? (
    <span className="font-numeric">{formatDifference(difference)}</span>
  ) : (
    <mark className="font-numeric bg-transparent text-warning-text">{formatDifference(difference)}</mark>
  );
}
