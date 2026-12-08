import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { accountStartBalances, Origin, Repository } from '@db';
import { CurrencyCodeField, DateField, SignedNumberField } from './core';
import type { Issue, Result } from './core';

/** What an account held in one currency before the first operation of a day. */
export type StartBalance = { currency: string; amount: number; date: string };

export type AccountStartBalanceDto = InferSelectModel<typeof accountStartBalances>;
export type AccountStartBalanceInsert = InferInsertModel<typeof accountStartBalances>;

/** Under which key the issues of the start balances of an account are named: `start_balances.<index>.<field>`. */
export const START_BALANCES = 'start_balances';

export const errorStartBalanceCurrency = (currency: string) =>
  `Start balance must be in ${currency}, the currency of its account`;
export const errorStartBalanceDuplicate = (currency: string) => `Duplicate currency: ${currency}`;
export const errorStartBalancesInOtherCurrencies = 'Account has start balances in other currencies';

export const errorStartDateRequired = 'Start Date is required with a start balance';
export const errorStartAmountRequired = 'Start Amount is required with a start balance';
export const errorStartCurrencyRequired = 'Start Currency is required for a multi-currency account';

/** The columns of a file of accounts that hold a start balance, and what each is of it. */
export const START_COLUMNS = { start_date: 'date', start_amount: 'amount', start_currency: 'currency' } as const;
export type StartColumn = keyof typeof START_COLUMNS;

/** Whether two start balances of a currency say the same: the date, and the amount to 2 decimals. */
export function sameStartBalance(a: Omit<StartBalance, 'currency'>, b: Omit<StartBalance, 'currency'>): boolean {
  return a.date === b.date && a.amount.toFixed(2) === b.amount.toFixed(2);
}

const byCurrency = (a: StartBalance, b: StartBalance) => a.currency.localeCompare(b.currency);

/**
 * The start balances of the accounts: one per account and currency. Read and written only by `AccountService`, with
 * the account they belong to.
 */
export class AccountStartBalances {
  readonly fields: { date: DateField; amount: SignedNumberField; currency: CurrencyCodeField };
  /** The columns of a file of accounts: each optional, as an account may have no start balance. */
  readonly fileFields: Record<StartColumn, DateField | SignedNumberField | CurrencyCodeField>;

  /**
   * @param repository - storage of the start balances.
   * @param currencyCodes - the supported currencies.
   */
  constructor(
    private readonly repository: Repository<AccountStartBalanceDto, AccountStartBalanceInsert>,
    currencyCodes: readonly string[],
  ) {
    this.fields = {
      date: new DateField('date'),
      amount: new SignedNumberField('amount'),
      currency: new CurrencyCodeField('currency', currencyCodes),
    };
    this.fileFields = {
      start_date: new DateField('start_date').optional(),
      start_amount: new SignedNumberField('start_amount').optional(),
      start_currency: new CurrencyCodeField('start_currency', currencyCodes).optional(),
    };
  }

  /**
   * The start balances of an account.
   * @param accountId - the account.
   * @returns one per currency, by currency A→Z; empty for an account without them.
   */
  of(accountId: number): StartBalance[] {
    return this.repository
      .find({ account_id: accountId })
      .map(({ currency, amount, date }) => ({ currency, amount, date }))
      .sort(byCurrency);
  }

  /**
   * The start balances of every account, read once.
   * @returns the start balances of an account, by currency A→Z.
   */
  all(): (accountId: number) => StartBalance[] {
    const byAccount = new Map<number, StartBalance[]>();
    for (const { account_id, currency, amount, date } of this.repository.find({}))
      byAccount.set(account_id, [...(byAccount.get(account_id) ?? []), { currency, amount, date }]);
    return (accountId) => [...(byAccount.get(accountId) ?? [])].sort(byCurrency);
  }

  /**
   * Checks the start balances an account is given.
   * @param rows - a date, an amount, and a currency each; a currency once.
   * @param accountCurrency - the currency of the account, the only one its start balances may have; null for a
   * multi-currency account.
   * @returns the start balances, or the issues, each under `start_balances.<index>.<field>`.
   */
  parse(rows: unknown, accountCurrency: string | null): Result<StartBalance[]> {
    if (!Array.isArray(rows)) return { ok: false, issues: [{ field: START_BALANCES, message: 'Must be a list' }] };
    const issues: Issue[] = [];
    const parsed: StartBalance[] = [];
    // Every currency a row before had, whether the rest of that row was right or not.
    const seen = new Set<string>();
    rows.forEach((row: Partial<Record<keyof StartBalance, unknown>> | null, index) => {
      const issue = (field: string, message: string) =>
        issues.push({ field: `${START_BALANCES}.${index}.${field}`, message });
      const date = this.fields.date.schema.safeParse(row?.date ?? '');
      const amount = this.fields.amount.schema.safeParse(row?.amount === '' ? null : (row?.amount ?? null));
      const currency = this.fields.currency.schema.safeParse(row?.currency ?? '');
      if (!date.success) issue('date', date.error.issues[0].message);
      if (!amount.success) issue('amount', amount.error.issues[0].message);
      if (!currency.success) issue('currency', currency.error.issues[0].message);
      else if (accountCurrency && currency.data !== accountCurrency)
        issue('currency', errorStartBalanceCurrency(accountCurrency));
      else if (seen.has(currency.data as string))
        issue('currency', errorStartBalanceDuplicate(currency.data as string));
      else seen.add(currency.data as string);
      if (date.success && amount.success && currency.success)
        parsed.push({ date: date.data as string, amount: amount.data as number, currency: currency.data as string });
    });
    return issues.length > 0 ? { ok: false, issues } : { ok: true, data: parsed };
  }

  /**
   * Replaces the start balances of an account: a currency left out loses its start balance.
   * @param accountId - the account.
   * @param rows - the checked start balances.
   * @param origin - how they came: typed or imported.
   */
  replace(accountId: number, rows: StartBalance[], origin: Origin): void {
    this.repository.delete({ filter: { account_id: accountId } });
    if (rows.length > 0) this.repository.insert(rows.map((row) => ({ ...row, account_id: accountId, origin })));
  }

  /**
   * Stores the start balance of one currency of an account, in place of the one it has.
   * @param accountId - the account.
   * @param balance - the checked start balance.
   * @param origin - how it came: typed or imported.
   */
  set(accountId: number, balance: StartBalance, origin: Origin): void {
    const [stored] = this.repository.find({ account_id: accountId, currency: balance.currency });
    if (stored) this.repository.update([stored.id], { amount: balance.amount, date: balance.date, origin });
    else this.repository.insert([{ ...balance, account_id: accountId, origin }]);
  }
}
