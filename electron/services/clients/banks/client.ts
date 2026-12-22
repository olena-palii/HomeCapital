type UnixSeconds = number;

export type FetchedBankAccount = {
  id: string;
  kind: 'account' | 'jar' | 'multi';
  label: string;
  currency: string | null;
  iban: string | null;
  masked_pans: string[];
};

export type FetchedBankOperation = {
  id: string;
  time: UnixSeconds;
  amount: number;
  currency: string | null;
  description: string;
  pending: boolean;
  status: string | null;
  direction: string | null;
  type: string | null;
  comment: string | null;
  mcc: number | null;
  purchase: { amount: number; currency: string } | null;
  commission: number | null;
  balance_after: number | null;
  counterparty: string | null;
  counterparty_account: string | null;
};

export type FetchedOperations = { operations: FetchedBankOperation[]; unread: number };

export type BankSession = { owner: string; token: string; cancelled?: () => boolean };

export interface BankClient {
  readonly maxWindowSeconds: number;
  client(session: BankSession): Promise<{ name: string; accounts: FetchedBankAccount[] }>;
  operations(session: BankSession, accountId: string, from: UnixSeconds, to: UnixSeconds): Promise<FetchedOperations>;
}

export class BankAnswerIncomplete extends Error {
  constructor() {
    super('The bank gave only a part of the operations');
    this.name = 'BankAnswerIncomplete';
  }
}
