// Types shared by the parts of the data table and the toolbar.

export type ColumnKind = 'date' | 'amount' | 'text' | 'longText' | 'badge' | 'flag' | 'color';
export type CellValue = string | number | boolean | null | undefined;

export type Column<TRow> = {
  /** Unique; the sort column and the hidden list name it; by default also the field of the row it shows. */
  id: string;
  /** Header text, shown in Overline style. */
  header: string;
  kind: ColumnKind;
  /** The value of the cell when it is not `row[id]`, for example a category name looked up by id. */
  value?: (row: TRow) => CellValue;
  sortable?: boolean;
};

export type Sort = { column: string; order: 'asc' | 'desc' };

/**
 * The selected records of every page: the ids picked one by one, or every matching record but the ids unticked.
 * The same as the backend's `TableSelection`: `ids` is its id list, `except` its `excludeIds`.
 */
export type Selection = { all: false; ids: number[] } | { all: true; except: number[] };
