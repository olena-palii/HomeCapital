export const transactionTypes = ['expenses', 'taxes', 'fees'] as const;
export type TransactionType = (typeof transactionTypes)[number];
