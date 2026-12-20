import type { createServices, StatementImportOptions } from '@services';
import { unwrap } from '../helpers';

type Services = ReturnType<typeof createServices>;

export type Operation = { date: string; amount: number; currency?: string; values?: Record<string, string> };

let lastUniqueBankTransactionId = 0;

export function importOperations(
  services: Services,
  accountId: number,
  rows: Operation[],
  options: Partial<StatementImportOptions> = {},
): number {
  const account = services.accounts.get(accountId);
  if (!account) throw new Error(`No account ${accountId}`);
  const extra = [...new Set(rows.flatMap((row) => Object.keys(row.values ?? {})))];
  const header = ['date', 'original_amount', 'original_currency', 'bank_transaction_id', ...extra];
  const data = rows.map((row) => {
    lastUniqueBankTransactionId += 1;
    return [
      row.date,
      String(row.amount),
      row.currency ?? 'EUR',
      `op-${lastUniqueBankTransactionId}`,
      ...extra.map((key) => row.values?.[key] ?? ''),
    ];
  });
  const result = unwrap(
    services.transactions.importStatement(
      [
        {
          name: 'Transactions',
          rows: [header, ...data],
          columns: Object.fromEntries(header.map((column) => [column, column])),
        },
      ],
      { institution_id: account.institution_id, account_id: accountId, file_name: 'statement.csv', ...options },
    ),
  );
  if (result.imported !== rows.length) throw new Error(`Import failed: ${JSON.stringify(result.failedRows)}`);
  return result.statement_import_id as number;
}

export function setStartBalance(
  services: Services,
  accountId: number,
  { date, amount, currency }: { date: string; amount: number; currency: string },
) {
  const account = services.accounts.list({ size: 1000 }).items.find((item) => item.id === accountId);
  const others = account?.start_balances.filter((balance) => balance.currency !== currency) ?? [];
  unwrap(services.accounts.update(accountId, { start_balances: [...others, { date, amount, currency }] }));
}

export function accountHolder(services: Services) {
  const amountsSaidByDate = new Map<string, Map<string, number>>();
  const holdsFromDateUntilTheNextDateSaid = (accountId: number, date: string, amount: number, currency = 'EUR') => {
    const key = `${accountId} ${currency}`;
    const dates = amountsSaidByDate.get(key) ?? new Map<string, number>();
    amountsSaidByDate.set(key, dates);
    dates.set(date, (dates.get(date) ?? 0) + amount);
    const ids = services.transactions
      .list({ size: 1000, account_id: [accountId], original_currency: [currency] })
      .items.map((item) => item.id);
    if (ids.length > 0) unwrap(services.transactions.batchDelete(ids));
    const [first, ...later] = [...dates].sort(([a], [b]) => a.localeCompare(b));
    setStartBalance(services, accountId, { date: first[0], amount: first[1], currency });
    let before = first[1];
    const rows = later.map(([on, held]) => {
      const row = { date: on, amount: Math.round((held - before) * 100) / 100, currency };
      before = held;
      return row;
    });
    if (rows.length > 0) importOperations(services, accountId, rows);
  };
  return holdsFromDateUntilTheNextDateSaid;
}
