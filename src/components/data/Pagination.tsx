import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { formatNumber } from '../../format/formatters';
import { BorderedIconButton, Select } from '../base';

export type PaginationProps = {
  /** 1-based. */
  page: number;
  pageSize: number;
  /** Number of matching records. */
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
};

/** The choices of "Rows per page". */
const pageSizes = [5, 10, 20, 50, 100].map((size) => ({ value: String(size), label: String(size) }));

/** A count as the pagination row shows it, with grouped digits. */
const count = (value: number) => formatNumber(value, 0);

/** Pagination row under a data table ([user-interface.md 4.1](../../../docs/design/user-interface.md#pagination)). */
export function Pagination({ page, pageSize, total, onPageChange, onPageSizeChange }: PaginationProps) {
  const pageCount = Math.ceil(total / pageSize);
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  const range = total === 0 ? '0' : `${count(first)}-${count(last)}`;
  // With no records there is no page to be on: "0 / 0".
  const current = total === 0 ? 0 : page;
  return (
    // On a narrow page the parts wrap as wholes: the range, Rows per page, and the buttons with the page between them.
    <div className="font-body flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-text-muted">
      <span className="whitespace-nowrap">
        Showing <span className="font-numeric">{range}</span> of <span className="font-numeric">{count(total)}</span>
      </span>
      <span className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
        <span className="flex items-center gap-2">
          <span className="whitespace-nowrap">Rows per page</span>
          <Select
            aria-label="Rows per page"
            value={String(pageSize)}
            onChange={(size) => onPageSizeChange(Number(size))}
            options={pageSizes}
            // Never narrower than its longest choice, so 100 is never cut.
            className="shrink-0"
          />
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <BorderedIconButton
            icon={ChevronsLeft}
            label="First page"
            disabled={page <= 1}
            onClick={() => onPageChange(1)}
          />
          <BorderedIconButton
            icon={ChevronLeft}
            label="Previous page"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          />
          <span className="font-numeric whitespace-nowrap">{`${count(current)} / ${count(pageCount)}`}</span>
          <BorderedIconButton
            icon={ChevronRight}
            label="Next page"
            disabled={page >= pageCount}
            onClick={() => onPageChange(page + 1)}
          />
          <BorderedIconButton
            icon={ChevronsRight}
            label="Last page"
            disabled={page >= pageCount}
            onClick={() => onPageChange(pageCount)}
          />
        </span>
      </span>
    </div>
  );
}
