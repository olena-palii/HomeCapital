export const transactionTypes = ['expenses', 'taxes', 'commissions'] as const;
export type TransactionType = (typeof transactionTypes)[number];

export const origins = ['manual', 'fetched', 'imported', 'preloaded'] as const;
export type Origin = (typeof origins)[number];
