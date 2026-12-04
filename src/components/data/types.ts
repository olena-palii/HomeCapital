// Types shared by the parts of the data table and the toolbar.

import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/** `buttons` is a column of row icon buttons drawn by `render`, as the order buttons of Currencies. */
export type ColumnKind =
  'date' | 'amount' | 'text' | 'longText' | 'badge' | 'flag' | 'color' | 'buttons' | 'status' | 'rate';
export type CellValue = string | number | boolean | null | undefined;

export type Column<TRow> = {
  /** Unique; the sort column and the hidden list name it; by default also the field of the row it shows. */
  id: string;
  /** Header text, shown in Overline style; also the name in Columns and the header in an exported file. */
  header: string;
  /** A shorter header the table shows in place of `header`: "Ccy" for Currency. */
  shortHeader?: string;
  kind: ColumnKind;
  /** The value of the cell when it is not `row[id]`, for example a category name looked up by id. */
  value?: (row: TRow) => CellValue;
  sortable?: boolean;
  /** Not shown until the user ticks it in Columns. */
  hidden?: boolean;
  /** The header is read by screen readers and named in Columns, but not shown, for example over a column of bookmarks. */
  headerHidden?: boolean;
  /**
   * Own content of the cell in place of the format of its kind, for example a button. `undefined` for a row leaves
   * that cell to the format of its kind.
   */
  render?: (row: TRow) => ReactNode;
  /**
   * What the details panel shows for this column when it is not the cell: the icon of a kind with its name. `null`
   * leaves the column out of the panel for that row, such as the number of an account of Cash.
   */
  detail?: (row: TRow) => ReactNode;
  /** The name of the column in the details panel when it is not `header`: "Last Four Digits" for Number. */
  detailLabel?: string;
  /**
   * The rows the details panel has in place of this column, when the column shows several values: the institution
   * and the account of a balance. A `null` value leaves the row out for that record. A divider is a line between
   * two groups of rows, drawn for the records it says so for.
   */
  detailRows?: (
    { label: string; value: (row: TRow) => ReactNode; longText?: boolean } | { divider: (row: TRow) => boolean }
  )[];
  /**
   * Rows the details panel adds after this column, for values the table does not show: the taxes expected from an
   * income, under its category. The name may say something of the record, such as the tax rate. A `null` value
   * leaves the row out for that record.
   */
  detailAfter?: { label: (row: TRow) => string; value: (row: TRow) => ReactNode }[];
  /** The field the backend sorts by when it is not `id`: `category_id` for the Category column, which shows `category`. */
  sortBy?: string;
  /**
   * The field this column shows while the page shows original amounts, and the header of that field in an exported
   * file: Amount shows `original_amount`, Currency `original_currency`. The details panel names the field by
   * `detailLabel` and shows `detailValue` for the records a page gives them for: Return Amount, without its minus.
   */
  original?: {
    id: string;
    header: string;
    detailLabel?: (row: TRow) => string;
    detailValue?: (row: TRow) => CellValue;
  };
  /** The header in an exported file when it is not `header`: "Converted Amount" for Amount. */
  exportHeader?: string;
  /**
   * The columns an exported file has in place of this one, when the column shows several fields: the institution,
   * name, type, and number of an account. `id` is the backend's export column.
   */
  exportColumns?: { id: string; header: string }[];
  /**
   * A badge's color, such as the color of a category: a dot before its text, or its icon in that color; none for a
   * grey badge.
   */
  color?: (row: TRow) => string | null | undefined;
  /**
   * A badge's icon, shown before its text: in the badge's color, such as the icon of a category, or `text-muted` on a
   * grey badge, for a value of a fixed list such as the type of a tax; none for no icon.
   */
  icon?: (row: TRow) => LucideIcon | null | undefined;
  /**
   * The least width of the values when it is not the one of the kind, as a width class: `min-w-24` for a badge of a
   * fixed list, which fits its longest name and needs no room for the names a user gives.
   */
  minWidth?: string;
};

export type Sort = { column: string; order: 'asc' | 'desc' };

/**
 * The selected records of every page: the ids picked one by one, or every matching record but the ids unticked.
 * The same as the backend's `TableSelection`: `ids` is its id list, `except` its `excludeIds`.
 */
export type Selection = { all: false; ids: number[] } | { all: true; except: number[] };
