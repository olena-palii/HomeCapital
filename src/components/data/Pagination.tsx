import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { formatNumber } from '../../format/formatters';
import { BorderedIconButton, Select } from '../base';

export type PaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
};

const pageSizes = [5, 10, 20, 50, 100].map((size) => ({ value: String(size), label: String(size) }));

const widthSizerDrawnByCss = 'font-numeric invisible col-start-1 row-start-1 before:content-[attr(data-sizer)]';

const count = (value: number) => formatNumber(value, 0);

export function Pagination({ page, pageSize, total, onPageChange, onPageSizeChange }: PaginationProps) {
  const pageCount = Math.ceil(total / pageSize);
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  const range = total === 0 ? '0' : `${count(first)}-${count(last)}`;
  const noPageWithoutRecords = total === 0;
  const current = noPageWithoutRecords ? 0 : page;
  return (
    <div className="font-body flex flex-wrap items-center gap-x-4 gap-y-2 text-text-muted">
      <span className="grid justify-items-end whitespace-nowrap">
        <span className="col-start-1 row-start-1">
          <span className="font-numeric">{range}</span> of <span className="font-numeric">{count(total)}</span>
        </span>
        <span aria-hidden data-sizer={`${count(total)}-${count(total)}`} className={widthSizerDrawnByCss}>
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
        <span className="font-numeric grid justify-items-center whitespace-nowrap">
          <span className="col-start-1 row-start-1">{`${count(current)} / ${count(pageCount)}`}</span>
          <span aria-hidden data-sizer={`${count(pageCount)} / ${count(pageCount)}`} className={widthSizerDrawnByCss} />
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
          className="shrink-0"
        />
      </span>
    </div>
  );
}
