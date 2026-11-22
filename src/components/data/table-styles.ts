import type { ColumnKind } from './types';

type KindStyle = {
  /** Text style and alignment of the cells. */
  cell: string;
  /** Alignment of the header: over the values. */
  header: string;
  /** Alignment of the content of a cell in the 24px line every cell has. */
  content?: string;
  /**
   * Least width of the values (16px padding each side), set in the header so the table keeps its shape between pages,
   * with no rows too. In the font of the cells, so `ch` is a character of a value.
   */
  minWidth?: string;
};

/** How the cells and the header of each kind of column look. */
export const kindStyles: Record<ColumnKind, KindStyle> = {
  date: { cell: 'font-numeric', header: 'text-left', minWidth: 'min-w-[10ch]' },
  amount: { cell: 'font-numeric text-right', header: 'text-right', content: 'justify-end', minWidth: 'min-w-[10ch]' },
  // Fits 100,000.000000, so the column keeps its width between pages.
  rate: { cell: 'font-numeric text-right', header: 'text-right', content: 'justify-end', minWidth: 'min-w-[14ch]' },
  text: { cell: 'font-body', header: 'text-left' },
  longText: { cell: 'font-body', header: 'text-left', minWidth: 'min-w-52' },
  badge: { cell: 'font-body', header: 'text-left', minWidth: 'min-w-40' },
  flag: { cell: 'text-center', header: 'text-center', content: 'justify-center' },
  color: { cell: 'font-body', header: 'text-left' },
  // Two 28px row icon buttons side by side, so the column keeps its width in rows without them.
  buttons: { cell: 'font-body', header: 'text-left', minWidth: 'min-w-14' },
  // Dot + short status label ("Outdated" / "Syncing..."), so the column keeps its width when changing or empty.
  status: { cell: 'font-body', header: 'text-left', minWidth: 'min-w-20' },
};
