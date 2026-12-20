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

export const forColumn = <TRow extends { record: FeeRecord | null }>(): Column<TRow> => ({
  id: 'record',
  header: 'For',
  kind: 'longText',
  hidden: true,
  exportColumns: [],
  value: (row) => (row.record ? recordText(row.record) : null),
  detail: () => null,
});

const refundWithoutInheritedRecord = (row: FeeRow) => row.original_amount < 0 && !row.record;

export function feeFor<TRow extends FeeRow = FeeRow>(kind: FeeKind, linkable: (row: TRow) => boolean = () => true) {
  return {
    detailsBadge: (row: TRow) =>
      !linkable(row) ? null : row.record ? (
        <StatusBadge kind="success" variant="soft" icon={Link2} label="Linked" />
      ) : (
        <StatusBadge kind="warning" variant="soft" icon={Unlink2} label="Unlinked" />
      ),
    detailsExtra: (row: TRow, page: { written: () => void }) =>
      linkable(row) && !refundWithoutInheritedRecord(row) ? (
        <FeeFor kind={kind} fee={row} onWritten={page.written} />
      ) : null,
  };
}

export type LinkStatus = 'all' | 'linked' | 'unlinked';

const linkStatusOptions: SelectOption<LinkStatus>[] = [
  { value: 'all', label: 'All' },
  { value: 'linked', label: 'Linked' },
  { value: 'unlinked', label: 'Unlinked' },
];

export const linkedQuery = (status: LinkStatus): boolean | undefined =>
  status === 'all' ? undefined : status === 'linked';

export const linkStatusFilter = (value: LinkStatus, onChange: (value: LinkStatus) => void) => (
  <FilterGroup title="Link Status" changed={value !== 'all'}>
    <ToggleGroup type="single" value={value} onChange={onChange} options={linkStatusOptions} />
  </FilterGroup>
);
