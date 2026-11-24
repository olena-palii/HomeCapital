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

/**
 * An unseen text in the cell of a shown one, which keeps the cell as wide as the longest text it will show. The
 * text is drawn by CSS from `data-sizer`, so it is not in the page for a reader or a search.
 */
const sizer = 'font-numeric invisible col-start-1 row-start-1 before:content-[attr(data-sizer)]';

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
    // Everything keeps to the left, so nothing moves when the details panel takes the right side of the page. On a
    // narrow page the parts wrap as wholes: the range, the buttons with the page between them, and Rows per page.
    <div className="font-body flex flex-wrap items-center gap-x-4 gap-y-2 text-text-muted">
      {/*
        As wide as the longest range of these records, so the buttons stay in place from page to page; the range
        ends at the buttons, so the gap between them is always the same.
      */}
      <span className="grid justify-items-end whitespace-nowrap">
        <span className="col-start-1 row-start-1">
          <span className="font-numeric">{range}</span> of <span className="font-numeric">{count(total)}</span>
        </span>
        {/* The longest range, in the fonts of the shown one, so it takes exactly its room. */}
        <span aria-hidden data-sizer={`${count(total)}-${count(total)}`} className={sizer}>
          <span data-sizer=" of " className="font-sans before:content-[attr(data-sizer)]" />
          <span data-sizer={count(total)} className="before:content-[attr(data-sizer)]" />
        </span>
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
        {/* As wide as the last page, so Next and Last stay in place too. */}
        <span className="font-numeric grid justify-items-center whitespace-nowrap">
          <span className="col-start-1 row-start-1">{`${count(current)} / ${count(pageCount)}`}</span>
          <span aria-hidden data-sizer={`${count(pageCount)} / ${count(pageCount)}`} className={sizer} />
        </span>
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
    </div>
  );
}
