// What Commissions and Taxes share for the record a fee is for: the For section and the status badge of the details
// panel, the For column, and the Link Status filter.

import { Link2, Unlink2 } from 'lucide-react';
import type { FeeRecord } from '@services';
import { StatusBadge, ToggleGroup } from '../../components/base';
import type { SelectOption } from '../../components/base';
import { FilterGroup } from '../../components/data';
import type { Column } from '../../components/data';
import { FeeFor } from './FeeFor';
import type { FeeRow } from './FeeFor';
import { recordText } from './feeTypes';
import type { FeeKind } from './feeTypes';

/**
 * The For column: the record of a fee as one line, hidden until ticked in Columns. A file does not have it, and the
 * details panel shows the record in its For section.
 */
export const forColumn = <TRow extends { record: FeeRecord | null }>(): Column<TRow> => ({
  id: 'record',
  header: 'For',
  kind: 'longText',
  hidden: true,
  exportColumns: [],
  value: (row) => (row.record ? recordText(row.record) : null),
  detail: () => null,
});

/**
 * What the details panel of a commission or a tax adds for its record: Linked or Unlinked after the title, as a
 * transfer has, and the For section at the end.
 * @param kind - commissions or taxes.
 * @param linkable - the fees that are linked to records at all; every fee by default. The panel of any other fee
 * has neither the badge nor the section.
 */
export function feeFor<TRow extends FeeRow = FeeRow>(kind: FeeKind, linkable: (row: TRow) => boolean = () => true) {
  return {
    detailsBadge: (row: TRow) =>
      !linkable(row) ? null : row.record ? (
        <StatusBadge kind="success" variant="soft" icon={Link2} label="Linked" />
      ) : (
        <StatusBadge kind="warning" variant="soft" icon={Unlink2} label="Unlinked" />
      ),
    // A refund of a fee is charged on the record of the fee it gives back, and takes that record with its link to
    // the fee: its section shows a record it has, and is never an empty one to link from.
    detailsExtra: (row: TRow, page: { written: () => void }) =>
      linkable(row) && (row.original_amount >= 0 || row.record) ? (
        <FeeFor kind={kind} fee={row} onWritten={page.written} />
      ) : null,
  };
}

/** The Link Status filter as its toggle holds it. */
export type LinkStatus = 'all' | 'linked' | 'unlinked';

/** The choices of the Link Status filter, as on Transfers. */
const linkStatusOptions: SelectOption<LinkStatus>[] = [
  { value: 'all', label: 'All' },
  { value: 'linked', label: 'Linked' },
  { value: 'unlinked', label: 'Unlinked' },
];

/** The Link Status filter as the backend takes it: nothing for All. */
export const linkedQuery = (status: LinkStatus): boolean | undefined =>
  status === 'all' ? undefined : status === 'linked';

/** The Link Status group of the filter panel: the fees with a record, or without one. */
export const linkStatusFilter = (value: LinkStatus, onChange: (value: LinkStatus) => void) => (
  <FilterGroup title="Link Status" changed={value !== 'all'}>
    <ToggleGroup type="single" value={value} onChange={onChange} options={linkStatusOptions} />
  </FilterGroup>
);
