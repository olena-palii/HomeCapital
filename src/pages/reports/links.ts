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
  filters: Record<string, unknown>;
  details?: number;
};

export type ReportView = {
  scrollTop: number;
};
