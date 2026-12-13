import type { BuiltInRuleKind } from '@db';

/** The built-in rules that find another transaction: every one but Vacations. */
export type BuiltInKind = Exclude<BuiltInRuleKind, 'vacation'>;

/** What a match of a built-in rule links as: a pair of Opposite side of cash transfer is linked as a transfer. */
export type LinkedKind = Exclude<BuiltInKind, 'cash'>;

/** The values of a built-in rule a new database has, and that Remove All Data gives it back. */
export type BuiltInFirst = {
  enabled: boolean;
  priority: number;
  exact_days: number | null;
  close_days: number | null;
  close_percent: number | null;
};

/** The first values of the six built-in rules; the migration that adds them writes the same. */
export const BUILT_IN_FIRST: Record<BuiltInRuleKind, BuiltInFirst> = {
  transfer: { enabled: true, priority: 80, exact_days: 2, close_days: 10, close_percent: 3 },
  cash: { enabled: true, priority: 80, exact_days: 2, close_days: 10, close_percent: 3 },
  refund: { enabled: true, priority: 70, exact_days: 30, close_days: 90, close_percent: null },
  commission: { enabled: true, priority: 80, exact_days: null, close_days: 0, close_percent: 10 },
  tax: { enabled: true, priority: 80, exact_days: 0, close_days: 3, close_percent: null },
  vacation: { enabled: true, priority: 0, exact_days: null, close_days: null, close_percent: null },
};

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
  /**
   * The file rows the transaction was read from, one per statement that wrote it, with the import of the statement:
   * the statements of the accounts of one file share it.
   */
  rows: { statement_id: number; import_id: number; row: number | null }[];
};

/** A built-in rule as it finds targets: its kind, its limits, and whether it has a condition. */
export type BuiltInRule = {
  kind: BuiltInKind;
  exact_days: number | null;
  close_days: number | null;
  close_percent: number | null;
  /** A close match of Commission of transaction is looked for only with a condition. */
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
function dayNumber(date: string): number {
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
      return transferFinder(rule, () => pool, rate, accounts)(transaction);
    case 'refund':
      return refundTargets(rule, transaction, others);
    case 'commission':
      return commissionTargets(rule, transaction, others);
    case 'tax':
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

/**
 * Commission of transaction: another transaction of the same account whose commission kept equals the money out, of
 * the same row of a statement or of the same date; with a condition, also one of which the money out is not above
 * the close percent within the close days.
 */
function commissionTargets(
  rule: BuiltInRule,
  transaction: BuiltInTransaction,
  others: BuiltInTransaction[],
): FoundTarget[] {
  if (transaction.original_amount >= 0) return [];
  const closeDays = rule.close_days ?? 0;
  const percent = rule.close_percent ?? 0;
  const fee = cents(transaction.original_amount);
  return others.flatMap((other): FoundTarget[] => {
    if (other.account_id !== transaction.account_id) return [];
    const kept = other.bank_commission_amount;
    const keptCurrency = other.bank_commission_currency ?? other.original_currency;
    const equal = kept !== null && keptCurrency === transaction.original_currency && cents(kept) === fee;
    if (equal && sameRow(transaction, other))
      return [{ target: other.id, level: 'sure', same_row: true, line: 'Same row of the statement' }];
    const days = daysBetween(transaction.date, other.date);
    if (equal && days === 0)
      return [{ target: other.id, level: 'sure', same_row: false, line: 'Equals the commission of the operation' }];
    // Without a condition any small payment next to a large one would be proposed as its fee.
    if (!rule.conditioned || Math.abs(days) > closeDays) return [];
    if (other.original_currency !== transaction.original_currency) return [];
    if (fee * 100 > cents(other.original_amount) * percent) return [];
    const line = `Not above ${percent}% of the operation, ${whenOf(days)}`;
    return [{ target: other.id, level: 'suggestion', same_row: false, line }];
  });
}

/**
 * Tax withheld of income: money in of the same account with the same asset, of an amount not below the money out in
 * the same currency, of the same row of a statement or within the days of the rule.
 */
function taxTargets(rule: BuiltInRule, transaction: BuiltInTransaction, others: BuiltInTransaction[]): FoundTarget[] {
  const asset = textKey(transaction.bank_asset);
  if (transaction.original_amount >= 0 || !asset) return [];
  const exactDays = rule.exact_days ?? 0;
  const closeDays = rule.close_days ?? exactDays;
  return others.flatMap((other): FoundTarget[] => {
    if (other.original_amount <= 0 || other.account_id !== transaction.account_id) return [];
    if (textKey(other.bank_asset) !== asset || other.original_currency !== transaction.original_currency) return [];
    if (cents(transaction.original_amount) > cents(other.original_amount)) return [];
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

/** Refund of operation: an earlier purchase on the same account, in the same currency, with a like description. */
function refundTargets(
  rule: BuiltInRule,
  transaction: BuiltInTransaction,
  others: BuiltInTransaction[],
): FoundTarget[] {
  if (transaction.original_amount <= 0) return [];
  const exactDays = rule.exact_days ?? 0;
  const closeDays = rule.close_days ?? exactDays;
  return others.flatMap((other): FoundTarget[] => {
    if (other.original_amount >= 0 || other.account_id !== transaction.account_id) return [];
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
 * Whether a built-in rule can find a target for a transaction at all: never of amount 0; a refund is money in, a
 * commission money out, and a tax money out with an asset.
 */
export function seeks(rule: BuiltInRule, transaction: BuiltInTransaction): boolean {
  if (cents(transaction.original_amount) === 0) return false;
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
 * equal transfer: of the other sign, or equal, for a transfer; a purchase of its account for a refund; a transaction
 * of its account for a commission; money in of its account with its asset for a tax.
 */
export function touches(rule: BuiltInRule, transaction: BuiltInTransaction, other: BuiltInTransaction): boolean {
  if (!seeks(rule, transaction)) return false;
  switch (rule.kind) {
    case 'transfer':
    case 'cash':
      return (
        Math.sign(other.original_amount) !== Math.sign(transaction.original_amount) ||
        equalKey(other) === equalKey(transaction)
      );
    case 'refund':
      return other.account_id === transaction.account_id && other.original_amount < 0;
    case 'commission':
      return other.account_id === transaction.account_id;
    case 'tax':
      return (
        other.account_id === transaction.account_id &&
        other.original_amount > 0 &&
        textKey(other.bank_asset) === textKey(transaction.bank_asset)
      );
  }
}

/**
 * Whether a transaction can change the targets a built-in rule finds for any other transaction: every one of an amount
 * for a transfer and a commission, a purchase for a refund, money in with an asset for a tax.
 */
export function reaches(rule: BuiltInRule, other: BuiltInTransaction): boolean {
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

/** A target of a rule of transfers with its transaction; `exact` by the amount and the days, `named` by an account. */
type TransferPair = FoundTarget & { row: BuiltInTransaction; named?: boolean; exact?: boolean };

/**
 * The pairs of Opposite side of transfer and Opposite side of cash transfer before the time and the place choose
 * among the exact ones: money of the other sign on another account, or on the same one in another currency. A pair with a side on a place of cash is of the rule of cash, every other pair
 * of Opposite side of transfer. A pair of two accounts of one institution is looked for within 1 day at most. A pair
 * read from one row of a file that gave no other transaction is exact, and the only target of
 * both. A side whose counterparty account is the number of an own account has the other side only on that account, and a
 * close target of such a pair is Sure while it is the only target on its account.
 */
function transferPairs(
  rule: BuiltInRule,
  transaction: BuiltInTransaction,
  others: BuiltInTransaction[],
  rate: RateOf,
  { named, cash, institution }: OwnAccounts,
): TransferPair[] {
  const ruleExactDays = rule.exact_days ?? 0;
  const ruleCloseDays = rule.close_days ?? ruleExactDays;
  const percent = rule.close_percent ?? 0;
  const found: TransferPair[] = [];
  const mine = named(transaction.bank_counterparty_account);
  /** Whether two transactions may be the two sides of a transfer of the rule. */
  const sides = (a: BuiltInTransaction, b: BuiltInTransaction) =>
    Math.sign(a.original_amount) !== Math.sign(b.original_amount) &&
    !(a.account_id === b.account_id && a.original_currency === b.original_currency) &&
    (cash(a.account_id) || cash(b.account_id)) === (rule.kind === 'cash');
  // A row of a file pairs its transactions only when it gave nothing else: with a fee or a tax of the same row, the
  // row does not say which two are the sides.
  const ofRow = others.filter((other) => sameFileRow(transaction, other));
  const pairOfRow = ofRow.length === 1 && sides(transaction, ofRow[0]) ? ofRow[0] : null;
  for (const other of others) {
    if (!sides(transaction, other)) continue;
    const sameCurrency = other.original_currency === transaction.original_currency;
    // Two sides one row of a file wrote alone are one transfer, whatever their dates and amounts.
    if (other === pairOfRow) {
      found.push({ target: other.id, level: 'sure', same_row: true, line: 'Same row of the statement', row: other });
      continue;
    }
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
 * once. Among the pairs of `transferPairs`: a target of the same row is the only one, and a transaction that has
 * one takes no part in what follows. Then the time: a transaction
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
 * @param rate - the stored rate of a day.
 * @param accounts - what the rules of transfers read of the own accounts.
 * @returns the targets of a transaction.
 */
export function transferFinder(
  rule: BuiltInRule,
  poolOf: (transaction: BuiltInTransaction) => BuiltInTransaction[],
  rate: RateOf,
  accounts: OwnAccounts,
): (transaction: BuiltInTransaction) => FoundTarget[] {
  const pairs = new Map<number, TransferPair[]>();
  const pairsOf = (transaction: BuiltInTransaction): TransferPair[] => {
    let found = pairs.get(transaction.id);
    if (!found) {
      const others = seeks(rule, transaction)
        ? poolOf(transaction).filter((other) => other.id !== transaction.id && cents(other.original_amount) !== 0)
        : [];
      found = transferPairs(rule, transaction, others, rate, accounts);
      pairs.set(transaction.id, found);
    }
    return found;
  };
  // A transaction with its other side of the same row takes no part in the choice among exact targets.
  const ofRow = (transaction: BuiltInTransaction) => pairsOf(transaction).some((target) => target.same_row);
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
    const found = pairsOf(transaction);
    if (ofRow(transaction)) return targets(found.filter((target) => target.same_row));
    const partner = partnerOf(transaction);
    if (partner) return targets(found.filter((target) => !target.exact || target.target === partner.id));
    const left = found.filter((target) => !target.exact || partnerOf(target.row) === null);
    const free = (row: BuiltInTransaction) => partnerOf(row) === null && !ofRow(row);
    return targets(placed(transaction, left, poolOf(transaction), free));
  };
}

/**
 * The exact targets of a transfer that are equal transfers keep only the one at the place of the transaction among
 * its own equal transfers; a transaction with no target at its place keeps none of them. Other targets all stay.
 * The place is counted among the transactions that are `free`: those with no other side by the row of a file, by
 * the time, or as the only possible pair.
 */
function placed<T extends { target: number; level: string; row: BuiltInTransaction }>(
  transaction: BuiltInTransaction,
  found: T[],
  pool: BuiltInTransaction[],
  free: (row: BuiltInTransaction) => boolean,
): T[] {
  if (!found.some((target) => target.level === 'sure')) return found;
  const mine = pool.filter((row) => equalKey(row) === equalKey(transaction) && free(row)).sort(byPlace);
  const place = mine.findIndex((row) => row.id === transaction.id);
  const groups = new Map<string, T[]>();
  for (const target of found)
    if (target.level === 'sure')
      groups.set(equalKey(target.row), [...(groups.get(equalKey(target.row)) ?? []), target]);
  const kept = new Set<T>(found.filter((target) => target.level !== 'sure'));
  for (const [key, targets] of groups) {
    const theirs = pool.filter((row) => equalKey(row) === key && free(row)).sort(byPlace);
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
