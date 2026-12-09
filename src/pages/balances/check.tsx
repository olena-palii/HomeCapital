// What the table and the details of Balance Check share (user-interface.md 5.7): the coverage of an account, the
// account of a row, and the mark of a difference. Drawn from props alone, so the gallery shows them too.

import type { BalanceCheckRow, StatementCoverage } from '@services';
import { StatusBadge } from '../../components/base';
import { formatDifference } from '../../format/formatters';
import { AccountLabel } from '../accounts/AccountLabel';
import { coverageViews } from './coverage';

/** The coverage as a badge: a dot in a table cell, soft in the details panel; nothing without coverage. */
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

/** The account of a row as the table shows it; in the details panel one part of it, laid out as text. */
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

/** A difference as a row shows it: one other than 0.00 is marked as a warning. */
export function DifferenceValue({ difference }: { difference: number }) {
  return difference === 0 ? (
    <span className="font-numeric">{formatDifference(difference)}</span>
  ) : (
    <mark className="font-numeric bg-transparent text-warning-text">{formatDifference(difference)}</mark>
  );
}
