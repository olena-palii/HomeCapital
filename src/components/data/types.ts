import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export type ColumnKind =
  'date' | 'amount' | 'text' | 'longText' | 'badge' | 'flag' | 'color' | 'buttons' | 'status' | 'rate';
export type CellValue = string | number | boolean | null | undefined;

export type Column<TRow> = {
  id: string;
  header: string;
  shortHeader?: string;
  kind: ColumnKind;
  value?: (row: TRow) => CellValue;
  sortable?: boolean;
  hidden?: boolean;
  headerHidden?: boolean;
  render?: (row: TRow) => ReactNode;
  detail?: (row: TRow) => ReactNode;
  detailLabel?: string;
  detailRows?: (
    { label: string; value: (row: TRow) => ReactNode; longText?: boolean } | { divider: (row: TRow) => boolean }
  )[];
  detailAfter?: { label: (row: TRow) => string; value: (row: TRow) => ReactNode }[];
  sortBy?: string;
  original?: {
    id: string;
    header: string;
    detailLabel?: (row: TRow) => string;
    detailValue?: (row: TRow) => CellValue;
  };
  exportHeader?: string;
  exportColumns?: { id: string; header: string }[];
  color?: (row: TRow) => string | null | undefined;
  icon?: (row: TRow) => LucideIcon | null | undefined;
  minWidth?: string;
};

export type Sort = { column: string; order: 'asc' | 'desc' };

export type Selection = { all: false; ids: number[] } | { all: true; except: number[] };
