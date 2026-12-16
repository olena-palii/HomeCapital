import type { BuiltInRuleKind } from '@db';

/** The built-in rules that find another transaction: every one but Vacations and Debt repayment. */
export type BuiltInKind = Exclude<BuiltInRuleKind, 'vacation' | 'debt'>;

/** What a match of a built-in rule links as: a pair of Opposite side of cash transfer is linked as a transfer. */
export type LinkedKind = Exclude<BuiltInKind, 'cash'>;

/** The values of a built-in rule a new database has, and that Remove All Data gives it back. */
export type BuiltInFirst = {
  enabled: boolean;
  auto_approve: boolean;
  priority: number;
  exact_days: number | null;
  close_days: number | null;
  close_percent: number | null;
};

/** The first values of the six built-in rules; the migration that adds them writes the same. */
export const BUILT_IN_FIRST: Record<BuiltInRuleKind, BuiltInFirst> = {
  transfer: { enabled: true, auto_approve: false, priority: 80, exact_days: 2, close_days: 10, close_percent: 3 },
  cash: { enabled: true, auto_approve: false, priority: 80, exact_days: 2, close_days: 10, close_percent: 3 },
  refund: { enabled: true, auto_approve: false, priority: 70, exact_days: 30, close_days: 90, close_percent: null },
  commission: { enabled: true, auto_approve: false, priority: 80, exact_days: null, close_days: 0, close_percent: 10 },
  tax: { enabled: true, auto_approve: false, priority: 80, exact_days: 0, close_days: 3, close_percent: null },
  vacation: {
    enabled: true,
    auto_approve: false,
    priority: 0,
    exact_days: null,
    close_days: null,
    close_percent: null,
  },
  // The lowest priority: any other option of a transaction wins.
  debt: { enabled: true, auto_approve: false, priority: -1, exact_days: null, close_days: null, close_percent: 5 },
};

/** An open debt with an opening as Debt repayment reads it: what is left of it in its currency. */
export type OpenDebt = {
  id: number;
  direction: 'lent' | 'borrowed';
  currency: string;
  /** To repay less Repaid, above zero. */
  rest: number;
};

/** A debt Debt repayment found for a transaction: Sure for the exact rest, Suggestion otherwise. */
export type FoundDebt = { debt: number; level: 'sure' | 'suggestion' };

/**
 * The debts a transaction may repay: those of the sign it repays, money in for Lent and money out for Borrowed,
 * whose rest plus the close percent is at least its amount at the stored rate of its date in the currency of the
 * debt. The exact rest at two decimals is Sure; a part of the rest or a close match above it is a Suggestion.
 * @param closePercent - the close percent of the rule.
 * @param transaction - the transaction.
 * @param debts - the open debts with an opening.
 * @param rate - the stored rates.
 * @returns the debts found, in the order given.
 */
export function debtsOf(
  closePercent: number | null,
  transaction: Pick<BuiltInTransaction, 'date' | 'original_amount' | 'original_currency'>,
  debts: OpenDebt[],
  rate: RateOf,
): FoundDebt[] {
  const amount = transaction.original_amount;
  if (amount === 0) return [];
  const round2 = (value: number) => Math.round(value * 100) / 100;
  return debts.flatMap((debt): FoundDebt[] => {
    if ((debt.direction === 'lent') !== amount > 0) return [];
    const found =
      transaction.original_currency === debt.currency
        ? 1
        : rate(transaction.original_currency, debt.currency, transaction.date);
    if (found === null) return [];
    const back = round2(Math.abs(amount) * found);
    if (back === round2(debt.rest)) return [{ debt: debt.id, level: 'sure' }];
    if (back > round2(debt.rest * (1 + (closePercent ?? 0) / 100))) return [];
    return [{ debt: debt.id, level: 'suggestion' }];
  });
}

/** What a built-in rule reads of a transaction: its values and the rows of its statements, never a status or a record. */
export type BuiltInTransaction = {
  id: number;
  /** `YYYY-MM-DD`, the date of the bank. */
  date: string;
  /** The time of the bank; none when the file had no time. */
  time: string | null;
  /** `YYYY-MM-DDTHH:mm:ssZ`, the moment of a row with a time, the same for every time zone; none without one. */
  utc_datetime: string | null;
  original_amount: number;
  original_currency: string;
  account_id: number;
  bank_description: string | null;
  bank_counterparty: string | null;
  bank_counterparty_account: string | null;
  bank_original_amount: number | null;
  bank_original_currency: string | null;
  bank_counterparty_amount: number | null;
  bank_counterparty_currency: string | null;
  bank_commission_amount: number | null;
  bank_commission_currency: string | null;
  bank_asset: string | null;
  bank_quantity: number | null;
  /**
   * The file rows the transaction was read from, one per statement that wrote it, with the import of the statement:
   * the statements of the accounts of one file share it.
   */
  rows: { statement_id: number; import_id: number; row: number | null }[];
};

/** Whether a transaction is a trade: one with a quantity other than 0, a buy for money out and a sale for money in. */
export const isTrade = ({ bank_quantity }: { bank_quantity: number | null }) =>
  bank_quantity !== null && bank_quantity !== 0;

/** A built-in rule as it finds targets: its kind, its limits, and whether it has a condition. */
export type BuiltInRule = {
  kind: BuiltInKind;
  exact_days: number | null;
  close_days: number | null;
  close_percent: number | null;
  /** A close match of Commission of transaction outside the row of a file is looked for only with a condition. */
  conditioned: boolean;
};

/** The stored rate of a day: how much of `to` one unit of `from` is; none without one. */
export type RateOf = (from: string, to: string, date: string) => number | null;

/** What the two rules of transfers read of the own accounts. */
export type OwnAccounts = {
  /**
   * The own accounts a number of a bank names: those whose account number or IBAN is that number; none for a number
   * of no own account.
   */
  named: (number: string | null) => ReadonlySet<number> | null;
  /** Whether an account is a place of cash: of an institution of the kind `cash`. */
  cash: (accountId: number) => boolean;
  /** The institution of an account. */
  institution: (accountId: number) => number | undefined;
};

/** What the rules of transfers read of the rows of files. */
export type FileRows = {
  /** The other transactions the rows of a transaction gave, whatever the conditions of the rule say of them. */
  rowOf: (transaction: BuiltInTransaction) => BuiltInTransaction[];
  /** Whether the conditions of the rule fit a transaction. */
  fits: (transaction: BuiltInTransaction) => boolean;
  /** The close percent of Commission of transaction, enabled or not: it tells the fee of a row. */
  fee_percent: number;
  /**
   * The other rule of transfers with what its conditions fit, while it is enabled: a transaction its row gives a side
   * by that rule is no target outside the row by this one either.
   */
  other?: { rule: BuiltInRule; fits: FileRows['fits'] };
};

/** The days a transfer between two accounts of one institution takes at most. */
const SAME_INSTITUTION_DAYS = 1;

/** The seconds between the two sides of a transfer the time pairs at most. */
const NEAR_SECONDS = 120;

/** The seconds the next nearest exact target is further than the nearest one at least, for the time to pair it. */
const APART_SECONDS = 30;

/** The days between the dates of two sides of an exact transfer at most: a day back counts as one. */
export const exactReach = (rule: Pick<BuiltInRule, 'exact_days'>) => (rule.exact_days ?? 0) + 1;

/** The moment of a transaction in seconds; none without a time. */
const momentOf = (row: BuiltInTransaction) => (row.utc_datetime ? Date.parse(row.utc_datetime) / 1000 : null);

/** Whether a kind is one of the two rules of transfers: Opposite side of transfer and of cash transfer. */
export const ofTransfers = (kind: BuiltInKind): kind is 'transfer' | 'cash' => kind === 'transfer' || kind === 'cash';

/** A target a built-in rule found for a transaction. */
export type FoundTarget = {
  target: number;
  /** Sure for an exact match, Suggestion for a close one. */
  level: 'sure' | 'suggestion';
  /** The target is of the same row of a statement as the transaction. */
  same_row: boolean;
  /** The line of the reason: `Same amount 1 day later`. */
  line: string;
};

/** An amount without its sign at two decimals, as a whole number of cents. */
const cents = (amount: number) => Math.round(Math.abs(amount) * 100);

/** The day numbers of the dates already read, by date. */
const dayNumbers = new Map<string, number>();

/** The number of a day of a `YYYY-MM-DD` date, counted from 1970. */
export function dayNumber(date: string): number {
  const known = dayNumbers.get(date);
  if (known !== undefined) return known;
  const day = Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  dayNumbers.set(date, day);
  return day;
}

/** Days from one `YYYY-MM-DD` to another. */
function daysBetween(from: string, to: string): number {
  return dayNumber(to) - dayNumber(from);
}

/** When the target is, seen from the transaction: `the same day`, `1 day later`, `8 days earlier`. */
function whenOf(days: number): string {
  if (days === 0) return 'the same day';
  const count = Math.abs(days);
  return `${count} ${count === 1 ? 'day' : 'days'} ${days > 0 ? 'later' : 'earlier'}`;
}

/** Text compared ignoring case and the spaces around it; none for an empty one. */
const textKey = (text: string | null) => text?.trim().toLowerCase() || null;

/**
 * The targets a built-in rule finds for a transaction among a pool of transactions: each with its level, whether it
 * is of the same row of a statement, and the line of the reason. A transaction of amount 0 gets none and is no target.
 * The row of a transfer is what the pool has of it, and of the fees of a row only the one kept on an operation is
 * told: `transferFinder` takes the whole row and the limit of the fees.
 * @param rule - the built-in rule with its limits.
 * @param transaction - the transaction the targets are found for.
 * @param pool - the transactions to look among; the transaction itself is skipped. Equal transfers are placed among
 * those of the pool.
 * @param rate - the stored rate of a day.
 * @param accounts - what the rules of transfers read of the own accounts.
 */
export function targetsOf(
  rule: BuiltInRule,
  transaction: BuiltInTransaction,
  pool: BuiltInTransaction[],
  rate: RateOf,
  accounts: OwnAccounts,
): FoundTarget[] {
  if (!seeks(rule, transaction)) return [];
  const others = pool.filter((other) => other.id !== transaction.id && cents(other.original_amount) !== 0);
  switch (rule.kind) {
    case 'transfer':
    case 'cash':
      return transferFinder(
        rule,
        () => pool,
        (row) => pool.filter((each) => equalKey(each) === equalKey(row)),
        rowsOf(pool),
        rate,
        accounts,
      )(transaction);
    case 'refund':
      return refundTargets(rule, transaction, others);
    case 'commission':
      return commissionTargets(rule, transaction, others);
    case 'tax':
      // A transaction of the row of a trade is the fee of the trade, never a tax.
      if (pool.some((other) => isTrade(other) && sameFileRow(transaction, other))) return [];
      return taxTargets(rule, transaction, others);
  }
}

/** Whether two transactions were read from the same row of the same statement. */
function sameRow(a: BuiltInTransaction, b: BuiltInTransaction): boolean {
  return a.rows.some(
    (own) =>
      own.row !== null && b.rows.some((other) => other.statement_id === own.statement_id && other.row === own.row),
  );
}

/** Whether two transactions were read from the same row of the same file, on one account or on two. */
function sameFileRow(a: BuiltInTransaction, b: BuiltInTransaction): boolean {
  return a.rows.some(
    (own) => own.row !== null && b.rows.some((other) => other.import_id === own.import_id && other.row === own.row),
  );
}

/** What a pool of transactions has of the rows of files. */
const rowsOf = (pool: BuiltInTransaction[]): FileRows => ({
  rowOf: (transaction) =>
    pool.filter(
      (other) => other.id !== transaction.id && cents(other.original_amount) !== 0 && sameFileRow(transaction, other),
    ),
  fits: () => true,
  fee_percent: 0,
});

/** Whether money out equals the commission kept on another transaction. */
function equalsKept(fee: BuiltInTransaction, operation: BuiltInTransaction): boolean {
  const kept = operation.bank_commission_amount;
  const currency = operation.bank_commission_currency ?? operation.original_currency;
  return kept !== null && currency === fee.original_currency && cents(kept) === cents(fee.original_amount);
}

/** Whether money out is not above a percent of another transaction of the same currency. */
function withinPercent(fee: BuiltInTransaction, operation: BuiltInTransaction, percent: number): boolean {
  if (operation.original_currency !== fee.original_currency) return false;
  return cents(fee.original_amount) * 100 <= cents(operation.original_amount) * percent;
}

/** Whether money out may be the tax of money in, by the account, the asset, the currency, and the amount; never of a trade. */
function taxFits(tax: BuiltInTransaction, income: BuiltInTransaction): boolean {
  if (isTrade(income) || income.original_amount <= 0 || income.account_id !== tax.account_id) return false;
  if (textKey(income.bank_asset) !== textKey(tax.bank_asset)) return false;
  if (income.original_currency !== tax.original_currency) return false;
  return cents(tax.original_amount) <= cents(income.original_amount);
}

/**
 * Whether a transaction is the fee or the tax of its row: money out that Commission of transaction or Tax withheld of
 * income matches to another transaction of the row by its own amount limit; never the tax of a row with a trade.
 * @param transaction - the transaction.
 * @param row - the other transactions of its row.
 * @param percent - the close percent of Commission of transaction.
 */
function isFeeOfRow(transaction: BuiltInTransaction, row: BuiltInTransaction[], percent: number): boolean {
  if (transaction.original_amount >= 0) return false;
  const taxed = textKey(transaction.bank_asset) !== null && !row.some(isTrade);
  return row.some(
    (other) =>
      other.account_id === transaction.account_id &&
      (equalsKept(transaction, other) ||
        withinPercent(transaction, other, percent) ||
        (taxed && taxFits(transaction, other))),
  );
}

/**
 * Whether a transaction takes no part in the transfers: a trade, or the fee or the tax of its row, as `isFeeOfRow` tells
 * it, each worked out once.
 */
function noSideOf({ rowOf, fee_percent: percent }: FileRows): (transaction: BuiltInTransaction) => boolean {
  const known = new Map<number, boolean>();
  return (transaction) => {
    if (isTrade(transaction)) return true;
    if (transaction.original_amount >= 0) return false;
    let fee = known.get(transaction.id);
    if (fee === undefined) {
      fee = isFeeOfRow(transaction, rowOf(transaction), percent);
      known.set(transaction.id, fee);
    }
    return fee;
  };
}

/**
 * Commission of transaction: another transaction of the same account whose commission kept equals the money out, of
 * the same row of a statement or of the same date. Without one in its row, also those of the row of which the money
 * out is not above the close percent; with a condition, those of other rows too, within the close days.
 */
function commissionTargets(
  rule: BuiltInRule,
  transaction: BuiltInTransaction,
  others: BuiltInTransaction[],
): FoundTarget[] {
  if (transaction.original_amount >= 0) return [];
  const closeDays = rule.close_days ?? 0;
  const percent = rule.close_percent ?? 0;
  const own = others.filter((other) => other.account_id === transaction.account_id);
  const ofRow = new Set(own.filter((other) => sameRow(transaction, other)));
  const keptInRow = [...ofRow].some((other) => equalsKept(transaction, other));
  return own.flatMap((other): FoundTarget[] => {
    const equal = equalsKept(transaction, other);
    if (ofRow.has(other)) {
      const line = 'Same row of the statement';
      if (equal) return [{ target: other.id, level: 'sure', same_row: true, line }];
      if (keptInRow || !withinPercent(transaction, other, percent)) return [];
      const close = `${line}, not above ${percent}% of the operation`;
      return [{ target: other.id, level: 'suggestion', same_row: true, line: close }];
    }
    const days = daysBetween(transaction.date, other.date);
    if (equal && days === 0)
      return [{ target: other.id, level: 'sure', same_row: false, line: 'Equals the commission of the operation' }];
    // Without a condition any small payment next to a large one would be proposed as its fee.
    if (!rule.conditioned || Math.abs(days) > closeDays) return [];
    if (!withinPercent(transaction, other, percent)) return [];
    const line = `Not above ${percent}% of the operation, ${whenOf(days)}`;
    return [{ target: other.id, level: 'suggestion', same_row: false, line }];
  });
}

/**
 * Tax withheld of income: money in of the same account with the same asset, of an amount not below the money out in
 * the same currency, of the same row of a statement or within the days of the rule; none for a transaction read from a
 * row of a file together with a trade (`targetsOf`).
 */
function taxTargets(rule: BuiltInRule, transaction: BuiltInTransaction, others: BuiltInTransaction[]): FoundTarget[] {
  if (transaction.original_amount >= 0 || textKey(transaction.bank_asset) === null) return [];
  const exactDays = rule.exact_days ?? 0;
  const closeDays = rule.close_days ?? exactDays;
  return others.flatMap((other): FoundTarget[] => {
    if (!taxFits(transaction, other)) return [];
    if (sameRow(transaction, other))
      return [{ target: other.id, level: 'sure', same_row: true, line: 'Same row of the statement' }];
    const days = daysBetween(transaction.date, other.date);
    const line = `Same asset, ${whenOf(days)}`;
    if (Math.abs(days) <= exactDays) return [{ target: other.id, level: 'sure', same_row: false, line }];
    if (Math.abs(days) <= closeDays) return [{ target: other.id, level: 'suggestion', same_row: false, line }];
    return [];
  });
}

/**
 * Whether two transactions have a like description: the same counterparty when both have one; else the same
 * description, or one inside the other when the shorter one has 4 characters or more.
 */
function alike(a: BuiltInTransaction, b: BuiltInTransaction): boolean {
  const [partyA, partyB] = [textKey(a.bank_counterparty), textKey(b.bank_counterparty)];
  if (partyA && partyB) return partyA === partyB;
  const [one, two] = [textKey(a.bank_description), textKey(b.bank_description)];
  if (!one || !two) return false;
  if (one === two) return true;
  const [shorter, longer] = one.length <= two.length ? [one, two] : [two, one];
  return shorter.length >= 4 && longer.includes(shorter);
}

/**
 * Refund of operation: an earlier purchase on the same account, in the same currency, with a like description; never a
 * trade.
 */
function refundTargets(
  rule: BuiltInRule,
  transaction: BuiltInTransaction,
  others: BuiltInTransaction[],
): FoundTarget[] {
  if (transaction.original_amount <= 0) return [];
  const exactDays = rule.exact_days ?? 0;
  const closeDays = rule.close_days ?? exactDays;
  return others.flatMap((other): FoundTarget[] => {
    if (isTrade(other) || other.original_amount >= 0 || other.account_id !== transaction.account_id) return [];
    if (other.original_currency !== transaction.original_currency || !alike(transaction, other)) return [];
    const days = daysBetween(other.date, transaction.date);
    if (days < 0) return [];
    const [refunded, bought] = [cents(transaction.original_amount), cents(other.original_amount)];
    const line = `Same description ${whenOf(-days)}`;
    if (days <= exactDays && refunded === bought) return [{ target: other.id, level: 'sure', same_row: false, line }];
    if (days <= closeDays && refunded <= bought)
      return [{ target: other.id, level: 'suggestion', same_row: false, line }];
    return [];
  });
}

/**
 * Whether a built-in rule can find a target for a transaction at all: never of amount 0 and never for a trade; a refund
 * is money in, a commission money out, and a tax money out with an asset.
 */
export function seeks(rule: BuiltInRule, transaction: BuiltInTransaction): boolean {
  if (cents(transaction.original_amount) === 0 || isTrade(transaction)) return false;
  switch (rule.kind) {
    case 'transfer':
    case 'cash':
      return true;
    case 'refund':
      return transaction.original_amount > 0;
    case 'commission':
      return transaction.original_amount < 0;
    case 'tax':
      return transaction.original_amount < 0 && textKey(transaction.bank_asset) !== null;
  }
}

/**
 * Whether another transaction can change the targets a built-in rule finds for a transaction, as a target or as an
 * equal transfer: of the other sign, equal, or of its row for a transfer; a purchase of its account for a refund; a transaction
 * of its account for a commission; money in of its account with its asset, or one of its row, which may be a trade, for a
 * tax. A trade counts as any other: an
 * import may have given the quantity to a transaction that was a target before.
 */
export function touches(rule: BuiltInRule, transaction: BuiltInTransaction, other: BuiltInTransaction): boolean {
  if (!seeks(rule, transaction)) return false;
  switch (rule.kind) {
    case 'transfer':
    case 'cash':
      return (
        Math.sign(other.original_amount) !== Math.sign(transaction.original_amount) ||
        equalKey(other) === equalKey(transaction) ||
        sameFileRow(transaction, other)
      );
    case 'refund':
      return other.account_id === transaction.account_id && other.original_amount < 0;
    case 'commission':
      return other.account_id === transaction.account_id;
    case 'tax':
      return (
        sameFileRow(transaction, other) ||
        (other.account_id === transaction.account_id &&
          other.original_amount > 0 &&
          textKey(other.bank_asset) === textKey(transaction.bank_asset))
      );
  }
}

/**
 * Whether a transaction can change the targets a built-in rule finds for any other transaction: every one of an amount
 * for a transfer and a commission, a purchase for a refund, money in with an asset or any one of a row of a file for a
 * tax.
 */
export function reaches(rule: BuiltInRule, other: BuiltInTransaction): boolean {
  if (rule.kind === 'tax' && other.rows.some(({ row }) => row !== null)) return true;
  if (cents(other.original_amount) === 0) return ofTransfers(rule.kind);
  switch (rule.kind) {
    case 'transfer':
    case 'cash':
    case 'commission':
      return true;
    case 'refund':
      return other.original_amount < 0;
    case 'tax':
      return other.original_amount > 0 && textKey(other.bank_asset) !== null;
  }
}

/**
 * The group of a transaction by a built-in rule: all transactions of a group can change the targets of the same
 * transactions (`touches`), besides those of their rows of files. It follows what `touches` compares and what the pools
 * of `ProposalService` are read by, so it changes together with them.
 * @param rule - the rule.
 * @param transaction - a transaction that `reaches`.
 * @returns the key of its group: of the date and the sign for a transfer; of the date and the account for a refund and
 * a commission, and of the sign and the asset too for a tax.
 */
export function neighborGroup(rule: BuiltInRule, transaction: BuiltInTransaction): string {
  switch (rule.kind) {
    case 'transfer':
    case 'cash':
      return `${transaction.date}|${Math.sign(transaction.original_amount)}`;
    case 'refund':
    case 'commission':
      return `${transaction.date}|${transaction.account_id}`;
    case 'tax':
      return `${transaction.date}|${transaction.account_id}|${Math.sign(transaction.original_amount)}|${textKey(transaction.bank_asset)}`;
  }
}

/** The keys of equal transfers already worked out, by transaction. */
const equalKeys = new WeakMap<BuiltInTransaction, string>();

/** The key of equal transfers: one account, one date, one amount, and one currency. */
export const equalKey = (row: BuiltInTransaction) => {
  const known = equalKeys.get(row);
  if (known !== undefined) return known;
  const key = keyOfEqual(row);
  equalKeys.set(row, key);
  return key;
};

const keyOfEqual = (row: BuiltInTransaction) =>
  JSON.stringify([
    row.account_id,
    row.date,
    Math.sign(row.original_amount) * cents(row.original_amount),
    row.original_currency,
  ]);

/** Equal transfers in their order: by the time, then by the order they were stored. */
const byPlace = (a: BuiltInTransaction, b: BuiltInTransaction) =>
  (a.time ?? '').localeCompare(b.time ?? '') || a.id - b.id;

/**
 * Whether one side names the amount and the currency of the other, by its counterparty amount or its original amount.
 */
function names(side: BuiltInTransaction, other: BuiltInTransaction): boolean {
  const named = (amount: number | null, currency: string | null) =>
    amount !== null && currency === other.original_currency && cents(amount) === cents(other.original_amount);
  return (
    named(side.bank_counterparty_amount, side.bank_counterparty_currency) ||
    named(side.bank_original_amount, side.bank_original_currency)
  );
}

/**
 * How much the two sides of a transfer differ, in percent of the amount sent: 0 when one names the amount of the
 * other; an amount in another currency is read by the stored rate of the date of the money in, none without one.
 */
function deviationOf(a: BuiltInTransaction, b: BuiltInTransaction, rate: RateOf): number | null {
  if (names(a, b) || names(b, a)) return 0;
  const [out, into] = a.original_amount < 0 ? [a, b] : [b, a];
  const same = out.original_currency === into.original_currency;
  const factor = same ? 1 : rate(into.original_currency, out.original_currency, into.date);
  if (factor === null) return null;
  const sent = cents(out.original_amount);
  return (Math.abs(sent - Math.round(cents(into.original_amount) * factor)) * 100) / sent;
}

/**
 * The line of the reason of two sides of a transfer read from one row of a file.
 * @param transaction - one side.
 * @param other - the other side.
 * @param rate - the stored rate of a day.
 */
export function rowLine(transaction: BuiltInTransaction, other: BuiltInTransaction, rate: RateOf): string {
  const deviation = deviationOf(transaction, other, rate);
  // A difference too small to read is left out.
  const shown = deviation === null ? 0 : Number(deviation.toFixed(2));
  return shown === 0 ? 'Same row of the statement' : `Same row of the statement, amount differs by ${shown}%`;
}

/** Whether two transactions may be the two sides of a transfer of a rule of transfers. */
function maySides(rule: BuiltInRule, a: BuiltInTransaction, b: BuiltInTransaction, { cash }: OwnAccounts): boolean {
  return (
    Math.sign(a.original_amount) !== Math.sign(b.original_amount) &&
    !(a.account_id === b.account_id && a.original_currency === b.original_currency) &&
    (cash(a.account_id) || cash(b.account_id)) === (rule.kind === 'cash')
  );
}

/** A side the row of a transaction gives it, and how much the two amounts differ. */
type RowSide = { row: BuiltInTransaction; deviation: number | null };

/**
 * The targets a rule of transfers finds for a transaction in the rows of its files, the closest amount first. Two
 * transactions that are the only ones of their row are one transfer, whatever their amounts. In a row that gave more,
 * the sides of a transaction are those of the opposite sign on another account, but for the fee and the tax of the
 * row. Two sides that are each the only one within the close percent for the other are one transfer, Sure, and no
 * side of another transaction; of the sides left those within the close percent are a Suggestion, or all of them when
 * none is within it.
 * @param rule - the rule of transfers with its limits.
 * @param rows - what the rule reads of the rows of files.
 * @param noSide - whether a transaction takes no part: a trade, or the fee or the tax of its row.
 * @param rate - the stored rate of a day.
 * @param accounts - what the rules of transfers read of the own accounts.
 * @returns the targets of a transaction; none when its row gives it no side.
 */
function rowFinder(
  rule: BuiltInRule,
  { rowOf, fits }: FileRows,
  noSide: (transaction: BuiltInTransaction) => boolean,
  rate: RateOf,
  accounts: OwnAccounts,
): (transaction: BuiltInTransaction) => FoundTarget[] {
  const isWithin = (side: RowSide) => side.deviation !== null && side.deviation <= (rule.close_percent ?? 0);
  const known = new Map<number, { pair: BuiltInTransaction | null; sides: RowSide[] }>();
  /** The sides of a transaction before any is taken, or the other side of a row that gave only the two. */
  const readOf = (transaction: BuiltInTransaction) => {
    let read = known.get(transaction.id);
    if (!read) {
      read = { pair: null, sides: [] };
      known.set(transaction.id, read);
      const own = fits(transaction) && !noSide(transaction) ? rowOf(transaction).filter(fits) : [];
      if (own.length === 1)
        read.pair = maySides(rule, transaction, own[0], accounts) && !noSide(own[0]) ? own[0] : null;
      else if (own.length > 1)
        read.sides = own
          .filter(
            (other) =>
              other.account_id !== transaction.account_id &&
              maySides(rule, transaction, other, accounts) &&
              !noSide(other),
          )
          .map((other) => ({ row: other, deviation: deviationOf(transaction, other, rate) }))
          .sort((a, b) => (a.deviation ?? Infinity) - (b.deviation ?? Infinity) || a.row.id - b.row.id);
    }
    return read;
  };
  /** The only side within the close percent; none without one, or with several. */
  const onlyOf = (transaction: BuiltInTransaction): BuiltInTransaction | null => {
    const within = readOf(transaction).sides.filter(isWithin);
    return within.length === 1 ? within[0].row : null;
  };
  /** The other side of a Sure pair: each is the only one of the other. */
  const pairOf = (transaction: BuiltInTransaction): BuiltInTransaction | null => {
    const { pair } = readOf(transaction);
    if (pair) return pair;
    const only = onlyOf(transaction);
    return only && onlyOf(only)?.id === transaction.id ? only : null;
  };
  return (transaction) => {
    if (!seeks(rule, transaction)) return [];
    const found = (other: BuiltInTransaction, level: FoundTarget['level']): FoundTarget => ({
      target: other.id,
      level,
      same_row: true,
      line: rowLine(transaction, other, rate),
    });
    const pair = pairOf(transaction);
    if (pair) return [found(pair, 'sure')];
    const left = readOf(transaction).sides.filter((side) => pairOf(side.row) === null);
    const within = left.filter(isWithin);
    return (within.length > 0 ? within : left).map((side) => found(side.row, 'suggestion'));
  };
}

/** A target of a rule of transfers with its transaction; `exact` by the amount and the days, `named` by an account. */
type TransferPair = FoundTarget & { row: BuiltInTransaction; named?: boolean; exact?: boolean };

/**
 * The pairs of Opposite side of transfer and Opposite side of cash transfer outside the rows of files, before the time and the place choose
 * among the exact ones: money of the other sign on another account, or on the same one in another currency. A pair with a side on a place of cash is of the rule of cash, every other pair
 * of Opposite side of transfer. A pair of two accounts of one institution is looked for within 1 day at most. A side whose counterparty account is the number of an own account has the other side only on that account, and a
 * close target of such a pair is Sure while it is the only target on its account.
 */
function transferPairs(
  rule: BuiltInRule,
  transaction: BuiltInTransaction,
  others: BuiltInTransaction[],
  rate: RateOf,
  accounts: OwnAccounts,
): TransferPair[] {
  const { named, institution } = accounts;
  const ruleExactDays = rule.exact_days ?? 0;
  const ruleCloseDays = rule.close_days ?? ruleExactDays;
  const percent = rule.close_percent ?? 0;
  const found: TransferPair[] = [];
  const mine = named(transaction.bank_counterparty_account);
  for (const other of others) {
    if (!maySides(rule, transaction, other, accounts)) continue;
    const sameCurrency = other.original_currency === transaction.original_currency;
    if (mine && !mine.has(other.account_id)) continue;
    const theirs = named(other.bank_counterparty_account);
    if (theirs && !theirs.has(transaction.account_id)) continue;
    const [out, into] = transaction.original_amount < 0 ? [transaction, other] : [other, transaction];
    // Money moved inside one institution arrives within a day: a later one is another operation.
    const inside = institution(transaction.account_id) === institution(other.account_id);
    const exactDays = inside ? Math.min(ruleExactDays, SAME_INSTITUTION_DAYS) : ruleExactDays;
    const closeDays = inside ? Math.min(ruleCloseDays, SAME_INSTITUTION_DAYS) : ruleCloseDays;
    const days = daysBetween(out.date, into.date);
    // A day back: with a time on one side only, money in may be dated a day before money out.
    const earliest = (out.time === null) !== (into.time === null) ? -1 : 0;
    if (days < earliest || days > Math.max(exactDays, closeDays)) continue;
    const when = whenOf(daysBetween(transaction.date, other.date));
    if (days <= exactDays) {
      if (sameCurrency && cents(out.original_amount) === cents(into.original_amount)) {
        const line = `Same amount ${when}`;
        found.push({ target: other.id, level: 'sure', same_row: false, line, row: other, exact: true });
        continue;
      }
      if (!sameCurrency && (names(out, into) || names(into, out))) {
        const line = names(out, into) ? 'Names the amount received' : 'Names the amount sent';
        found.push({ target: other.id, level: 'sure', same_row: false, line, row: other, exact: true });
        continue;
      }
    }
    if (days > closeDays) continue;
    const sent = cents(out.original_amount);
    const factor = sameCurrency ? 1 : rate(into.original_currency, out.original_currency, into.date);
    if (factor === null) continue;
    const received = Math.round(cents(into.original_amount) * factor);
    if (sameCurrency && received > sent) continue;
    if (Math.abs(sent - received) * 100 > sent * percent) continue;
    found.push({
      target: other.id,
      level: 'suggestion',
      same_row: false,
      line: `Amount within ${percent}%, ${when}`,
      row: other,
      named: mine !== null || theirs !== null,
    });
  }
  // A close target on a named account is as good as an exact one while it is the only target on that account.
  for (const target of found) {
    if (!target.named || found.some((each) => each !== target && each.row.account_id === target.row.account_id))
      continue;
    target.level = 'sure';
    target.line = `Account named, ${target.line.charAt(0).toLowerCase()}${target.line.slice(1)}`;
  }
  return found;
}

/**
 * The targets of one rule of transfers for the transactions of one refresh; the pairs of a transaction are found
 * once. A transaction its row gives a side (`rowFinder`), by this rule or by the other rule of transfers, has only the
 * targets of its row, and takes no part in what follows; what its row gave on other accounts is no target of it found
 * another way. A trade and the fee and the tax of a row take no part at all: they have no target and are none, in the
 * row or outside it.
 * Among the pairs of `transferPairs` then the time: a transaction
 * and its exact target with a moment each, within 2 minutes of each other, are a pair when, seen from both, the
 * next nearest exact target with a moment is 30 seconds or more further; the two keep each other as their only
 * exact target, and every other transaction loses its exact pairs with them. The pairs are found in one pass: a
 * pair lost to them makes no new pair by the time. Then the only possible pair: a transaction with several exact
 * targets left by the time, exactly one of which has no other exact pair left, takes that one; the two keep each
 * other as their only exact target, and the other targets of the transaction lose their pair with it. It is found
 * in one pass too, from what the time left. The exact targets left are paired by the place.
 * @param rule - the rule of transfers with its limits.
 * @param poolOf - the transactions the rule looks among for a transaction, its equal transfers included; none for
 * a transaction the rule does not look for.
 * @param equalOf - the equal transfers of a transaction the rule looks among, itself included.
 * @param rows - what the rule reads of the rows of files.
 * @param rate - the stored rate of a day.
 * @param accounts - what the rules of transfers read of the own accounts.
 * @returns the targets of a transaction.
 */
export function transferFinder(
  rule: BuiltInRule,
  poolOf: (transaction: BuiltInTransaction) => BuiltInTransaction[],
  equalOf: (transaction: BuiltInTransaction) => BuiltInTransaction[],
  rows: FileRows,
  rate: RateOf,
  accounts: OwnAccounts,
): (transaction: BuiltInTransaction) => FoundTarget[] {
  const noSide = noSideOf(rows);
  const findInRow = rowFinder(rule, rows, noSide, rate, accounts);
  const findByOther = rows.other
    ? rowFinder(rows.other.rule, { ...rows, fits: rows.other.fits }, noSide, rate, accounts)
    : () => [];
  const inRow = new Map<number, FoundTarget[]>();
  /** The targets the row of a transaction gives it. */
  const rowTargets = (transaction: BuiltInTransaction): FoundTarget[] => {
    let found = inRow.get(transaction.id);
    if (!found) {
      found = findInRow(transaction);
      inRow.set(transaction.id, found);
    }
    return found;
  };
  /**
   * The pool of a transaction without the trades and the fees and the taxes of rows: none is a side, or takes a place
   * among equals.
   */
  const sidesOf = (transaction: BuiltInTransaction): BuiltInTransaction[] =>
    noSide(transaction) ? [] : poolOf(transaction).filter((other) => !noSide(other));
  const pairs = new Map<number, TransferPair[]>();
  const pairsOf = (transaction: BuiltInTransaction): TransferPair[] => {
    let found = pairs.get(transaction.id);
    if (!found) {
      // What the row of a transaction gave on other accounts only the row makes a target of it.
      const decided = new Set(
        rows
          .rowOf(transaction)
          .filter((other) => other.account_id !== transaction.account_id)
          .map((other) => other.id),
      );
      const others =
        seeks(rule, transaction) && !ofRow(transaction)
          ? sidesOf(transaction).filter(
              (other) => other.id !== transaction.id && cents(other.original_amount) !== 0 && !decided.has(other.id),
            )
          : [];
      found = transferPairs(rule, transaction, others, rate, accounts);
      pairs.set(transaction.id, found);
    }
    return found;
  };
  const sided = new Map<number, boolean>();
  // A transaction with a side of its row, by this rule of transfers or by the other one, takes no part in the choice among exact targets.
  const ofRow = (transaction: BuiltInTransaction): boolean => {
    let has = sided.get(transaction.id);
    if (has === undefined) {
      has = rowTargets(transaction).length > 0 || findByOther(transaction).length > 0;
      sided.set(transaction.id, has);
    }
    return has;
  };
  const exacts = new Map<number, BuiltInTransaction[]>();
  /** The exact targets of a transaction the time and the only possible pair choose among. */
  const exactOf = (transaction: BuiltInTransaction): BuiltInTransaction[] => {
    let exact = exacts.get(transaction.id);
    if (!exact) {
      exact = ofRow(transaction)
        ? []
        : pairsOf(transaction).flatMap((target) => (target.exact && !ofRow(target.row) ? [target.row] : []));
      exacts.set(transaction.id, exact);
    }
    return exact;
  };
  // The exact target the time gives a transaction seen from it alone.
  const nearest = new Map<number, BuiltInTransaction | null>();
  const nearestOf = (transaction: BuiltInTransaction): BuiltInTransaction | null => {
    const known = nearest.get(transaction.id);
    if (known !== undefined) return known;
    const moment = momentOf(transaction);
    let [best, gap, next] = [null as BuiltInTransaction | null, Infinity, Infinity];
    if (moment !== null)
      for (const row of exactOf(transaction)) {
        const other = momentOf(row);
        if (other === null) continue;
        const between = Math.abs(other - moment);
        if (between < gap) [best, gap, next] = [row, between, gap];
        else if (between < next) next = between;
      }
    const answer = best && gap <= NEAR_SECONDS && next - gap >= APART_SECONDS ? best : null;
    nearest.set(transaction.id, answer);
    return answer;
  };
  /** The other side the time pairs a transaction with: each is the nearest of the other. */
  const pairedWith = (transaction: BuiltInTransaction): BuiltInTransaction | null => {
    const other = nearestOf(transaction);
    return other && nearestOf(other)?.id === transaction.id ? other : null;
  };
  // The exact targets the time leaves a transaction: its pair, or those the time paired with no other.
  const lefts = new Map<number, BuiltInTransaction[]>();
  const leftOf = (transaction: BuiltInTransaction): BuiltInTransaction[] => {
    let left = lefts.get(transaction.id);
    if (!left) {
      const pair = pairedWith(transaction);
      left = pair ? [pair] : exactOf(transaction).filter((row) => pairedWith(row) === null);
      lefts.set(transaction.id, left);
    }
    return left;
  };
  /** The only possible pair of a transaction with several exact targets left: the one target with no other pair. */
  const onlyOf = (transaction: BuiltInTransaction): BuiltInTransaction | null => {
    const left = leftOf(transaction);
    if (left.length < 2) return null;
    const single = left.filter((row) => leftOf(row).length === 1);
    return single.length === 1 ? single[0] : null;
  };
  /** The other side of a transaction by the time, or as the only possible pair, seen from either of the two. */
  const partners = new Map<number, BuiltInTransaction | null>();
  const partnerOf = (transaction: BuiltInTransaction): BuiltInTransaction | null => {
    let partner = partners.get(transaction.id);
    if (partner === undefined) {
      const left = leftOf(transaction);
      const taken = left.length === 1 && onlyOf(left[0])?.id === transaction.id ? left[0] : null;
      partner = pairedWith(transaction) ?? onlyOf(transaction) ?? taken;
      partners.set(transaction.id, partner);
    }
    return partner;
  };
  const targets = (found: TransferPair[]): FoundTarget[] =>
    found.map(({ target, level, same_row, line }) => ({ target, level, same_row, line }));
  return (transaction) => {
    if (ofRow(transaction)) return rowTargets(transaction);
    const found = pairsOf(transaction);
    const partner = partnerOf(transaction);
    if (partner) return targets(found.filter((target) => !target.exact || target.target === partner.id));
    const left = found.filter((target) => !target.exact || partnerOf(target.row) === null);
    const free = (row: BuiltInTransaction) => !noSide(row) && partnerOf(row) === null && !ofRow(row);
    return targets(placed(transaction, left, (row) => equalOf(row).filter(free)));
  };
}

/**
 * The exact targets of a transfer that are equal transfers keep only the one at the place of the transaction among
 * its own equal transfers; a transaction with no target at its place keeps none of them. Other targets all stay.
 * The place is counted among the transactions `freeEqualOf` gives: the equal transfers of one that are no trade and no fee or
 * tax of a row, and have no other side by the row of a file, by the time, or as the only possible pair.
 */
function placed<T extends { target: number; level: string; row: BuiltInTransaction }>(
  transaction: BuiltInTransaction,
  found: T[],
  freeEqualOf: (row: BuiltInTransaction) => BuiltInTransaction[],
): T[] {
  if (!found.some((target) => target.level === 'sure')) return found;
  const mine = freeEqualOf(transaction).sort(byPlace);
  const place = mine.findIndex((row) => row.id === transaction.id);
  const groups = new Map<string, T[]>();
  for (const target of found)
    if (target.level === 'sure')
      groups.set(equalKey(target.row), [...(groups.get(equalKey(target.row)) ?? []), target]);
  const kept = new Set<T>(found.filter((target) => target.level !== 'sure'));
  for (const targets of groups.values()) {
    const theirs = freeEqualOf(targets[0].row).sort(byPlace);
    if (mine.length <= 1 && theirs.length <= 1) {
      for (const target of targets) kept.add(target);
      continue;
    }
    const atPlace = theirs[place];
    const target = atPlace && targets.find((each) => each.target === atPlace.id);
    if (target) kept.add(target);
  }
  return found.filter((target) => kept.has(target));
}
