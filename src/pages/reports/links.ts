/** A page of Data a report opens, with the filters and the sort it opens with. */
export type ReportLink = {
  page:
    | 'data/expenses'
    | 'data/incomes'
    | 'data/dividends'
    | 'data/investments'
    | 'data/taxes'
    | 'data/commissions'
    | 'data/balances'
    | 'data/transfers'
    | 'data/income-categories'
    | 'data/debts';
  /** The initial filters of that page; the report that builds the link types them. */
  filters: Record<string, unknown>;
  /** The record whose details the page opens with. */
  details?: number;
};

/**
 * Where the user was on a report when a link was clicked: `App` keeps the report mounted and restores `WorkingArea`
 * to `scrollTop` on Back (user-interface.md 4.7).
 */
export type ReportView = {
  /** How far the working area was scrolled. */
  scrollTop: number;
};
