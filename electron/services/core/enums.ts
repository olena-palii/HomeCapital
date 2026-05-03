import type { TransactionType } from '@db';

export const transactionTypeAliases: Record<string, TransactionType> = {
  expense: 'expenses',
  tax: 'taxes',
  fee: 'fees',
};

export const booleanYesTypes = ['yes', 'y', 'true', '1'];
export const booleanNoTypes = ['no', 'n', 'false', '0'];
export const booleanTypes = [...booleanYesTypes, ...booleanNoTypes];
