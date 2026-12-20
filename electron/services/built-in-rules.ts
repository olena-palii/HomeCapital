import type { BuiltInRuleKind } from '@db';

export type BuiltInKind = Exclude<BuiltInRuleKind, 'vacation' | 'debt'>;

export type LinkedKind = Exclude<BuiltInKind, 'cash'>;

const BELOW_DEFAULT_PRIORITY = -1;

export type BuiltInFirst = {
  enabled: boolean;
  auto_approve: boolean;
  priority: number;
  exact_days: number | null;
  close_days: number | null;
  close_percent: number | null;
};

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
  debt: {
    enabled: true,
    auto_approve: false,
    priority: BELOW_DEFAULT_PRIORITY,
    exact_days: null,
    close_days: null,
    close_percent: 5,
  },
};

export type OpenDebt = {
  id: number;
  direction: 'lent' | 'borrowed';
  currency: string;
  rest: number;
};

export type FoundDebt = { debt: number; level: 'sure' | 'suggestion' };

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

export type BuiltInTransaction = {
  id: number;
  date: string;
  time: string | null;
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
  rows: { statement_id: number; import_id: number; row: number | null }[];
};

export const isTrade = ({ bank_quantity }: { bank_quantity: number | null }) =>
  bank_quantity !== null && bank_quantity !== 0;

export type BuiltInRule = {
  kind: BuiltInKind;
  exact_days: number | null;
  close_days: number | null;
  close_percent: number | null;
  conditioned: boolean;
};

export type RateOf = (from: string, to: string, date: string) => number | null;

export type OwnAccounts = {
  named: (number: string | null) => ReadonlySet<number> | null;
  cash: (accountId: number) => boolean;
  institution: (accountId: number) => number | undefined;
};

export type FileRows = {
  rowOf: (transaction: BuiltInTransaction) => BuiltInTransaction[];
  fits: (transaction: BuiltInTransaction) => boolean;
  fee_percent: number;
  other?: { rule: BuiltInRule; fits: FileRows['fits'] };
};

const SAME_INSTITUTION_DAYS = 1;

const NEAR_SECONDS = 120;

const APART_SECONDS = 30;

const DAY_BACK_WITH_ONE_SIDE_TIMED = 1;

const MIN_CONTAINED_DESCRIPTION = 4;

export const exactReach = (rule: Pick<BuiltInRule, 'exact_days'>) =>
  (rule.exact_days ?? 0) + DAY_BACK_WITH_ONE_SIDE_TIMED;

const momentSecondsOf = (row: BuiltInTransaction) => (row.utc_datetime ? Date.parse(row.utc_datetime) / 1000 : null);

export const ofTransfers = (kind: BuiltInKind): kind is 'transfer' | 'cash' => kind === 'transfer' || kind === 'cash';

export type FoundTarget = {
  target: number;
  level: 'sure' | 'suggestion';
  same_row: boolean;
  line: string;
};

const cents = (amount: number) => Math.round(Math.abs(amount) * 100);

const dayNumbers = new Map<string, number>();

export function dayNumber(date: string): number {
  const known = dayNumbers.get(date);
  if (known !== undefined) return known;
  const day = Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  dayNumbers.set(date, day);
  return day;
}

function daysBetween(from: string, to: string): number {
  return dayNumber(to) - dayNumber(from);
}

function whenOf(days: number): string {
  if (days === 0) return 'the same day';
  const count = Math.abs(days);
  return `${count} ${count === 1 ? 'day' : 'days'} ${days > 0 ? 'later' : 'earlier'}`;
}

const textKey = (text: string | null) => text?.trim().toLowerCase() || null;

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
    case 'tax': {
      const isFeeOfTrade = pool.some((other) => isTrade(other) && sameFileRow(transaction, other));
      return isFeeOfTrade ? [] : taxTargets(rule, transaction, others);
    }
  }
}

function sameStatementRow(a: BuiltInTransaction, b: BuiltInTransaction): boolean {
  return a.rows.some(
    (own) =>
      own.row !== null && b.rows.some((other) => other.statement_id === own.statement_id && other.row === own.row),
  );
}

function sameFileRow(a: BuiltInTransaction, b: BuiltInTransaction): boolean {
  return a.rows.some(
    (own) => own.row !== null && b.rows.some((other) => other.import_id === own.import_id && other.row === own.row),
  );
}

const rowsOf = (pool: BuiltInTransaction[]): FileRows => ({
  rowOf: (transaction) =>
    pool.filter(
      (other) => other.id !== transaction.id && cents(other.original_amount) !== 0 && sameFileRow(transaction, other),
    ),
  fits: () => true,
  fee_percent: 0,
});

function equalsKept(fee: BuiltInTransaction, operation: BuiltInTransaction): boolean {
  const kept = operation.bank_commission_amount;
  const currency = operation.bank_commission_currency ?? operation.original_currency;
  return kept !== null && currency === fee.original_currency && cents(kept) === cents(fee.original_amount);
}

function withinPercent(fee: BuiltInTransaction, operation: BuiltInTransaction, percent: number): boolean {
  if (operation.original_currency !== fee.original_currency) return false;
  return cents(fee.original_amount) * 100 <= cents(operation.original_amount) * percent;
}

function taxFits(tax: BuiltInTransaction, income: BuiltInTransaction): boolean {
  if (isTrade(income) || income.original_amount <= 0 || income.account_id !== tax.account_id) return false;
  if (textKey(income.bank_asset) !== textKey(tax.bank_asset)) return false;
  if (income.original_currency !== tax.original_currency) return false;
  return cents(tax.original_amount) <= cents(income.original_amount);
}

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

function commissionTargets(
  rule: BuiltInRule,
  transaction: BuiltInTransaction,
  others: BuiltInTransaction[],
): FoundTarget[] {
  if (transaction.original_amount >= 0) return [];
  const closeDays = rule.close_days ?? 0;
  const percent = rule.close_percent ?? 0;
  const own = others.filter((other) => other.account_id === transaction.account_id);
  const ofRow = new Set(own.filter((other) => sameStatementRow(transaction, other)));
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
    const mayGuessFeeOutsideRow = rule.conditioned;
    if (!mayGuessFeeOutsideRow || Math.abs(days) > closeDays) return [];
    if (!withinPercent(transaction, other, percent)) return [];
    const line = `Not above ${percent}% of the operation, ${whenOf(days)}`;
    return [{ target: other.id, level: 'suggestion', same_row: false, line }];
  });
}

function taxTargets(rule: BuiltInRule, transaction: BuiltInTransaction, others: BuiltInTransaction[]): FoundTarget[] {
  if (transaction.original_amount >= 0 || textKey(transaction.bank_asset) === null) return [];
  const exactDays = rule.exact_days ?? 0;
  const closeDays = rule.close_days ?? exactDays;
  return others.flatMap((other): FoundTarget[] => {
    if (!taxFits(transaction, other)) return [];
    if (sameStatementRow(transaction, other))
      return [{ target: other.id, level: 'sure', same_row: true, line: 'Same row of the statement' }];
    const days = daysBetween(transaction.date, other.date);
    const line = `Same asset, ${whenOf(days)}`;
    if (Math.abs(days) <= exactDays) return [{ target: other.id, level: 'sure', same_row: false, line }];
    if (Math.abs(days) <= closeDays) return [{ target: other.id, level: 'suggestion', same_row: false, line }];
    return [];
  });
}

function haveLikeDescriptions(a: BuiltInTransaction, b: BuiltInTransaction): boolean {
  const [partyA, partyB] = [textKey(a.bank_counterparty), textKey(b.bank_counterparty)];
  if (partyA && partyB) return partyA === partyB;
  const [one, two] = [textKey(a.bank_description), textKey(b.bank_description)];
  if (!one || !two) return false;
  if (one === two) return true;
  const [shorter, longer] = one.length <= two.length ? [one, two] : [two, one];
  return shorter.length >= MIN_CONTAINED_DESCRIPTION && longer.includes(shorter);
}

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
    if (other.original_currency !== transaction.original_currency || !haveLikeDescriptions(transaction, other))
      return [];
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

const equalKeys = new WeakMap<BuiltInTransaction, string>();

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

const byPlace = (a: BuiltInTransaction, b: BuiltInTransaction) =>
  (a.time ?? '').localeCompare(b.time ?? '') || a.id - b.id;

function namesAmountOf(side: BuiltInTransaction, other: BuiltInTransaction): boolean {
  const named = (amount: number | null, currency: string | null) =>
    amount !== null && currency === other.original_currency && cents(amount) === cents(other.original_amount);
  return (
    named(side.bank_counterparty_amount, side.bank_counterparty_currency) ||
    named(side.bank_original_amount, side.bank_original_currency)
  );
}

function deviationOf(a: BuiltInTransaction, b: BuiltInTransaction, rate: RateOf): number | null {
  if (namesAmountOf(a, b) || namesAmountOf(b, a)) return 0;
  const [out, into] = a.original_amount < 0 ? [a, b] : [b, a];
  const same = out.original_currency === into.original_currency;
  const factor = same ? 1 : rate(into.original_currency, out.original_currency, into.date);
  if (factor === null) return null;
  const sent = cents(out.original_amount);
  return (Math.abs(sent - Math.round(cents(into.original_amount) * factor)) * 100) / sent;
}

export function rowLine(transaction: BuiltInTransaction, other: BuiltInTransaction, rate: RateOf): string {
  const deviation = deviationOf(transaction, other, rate);
  const readableDeviation = deviation === null ? 0 : Number(deviation.toFixed(2));
  return readableDeviation === 0
    ? 'Same row of the statement'
    : `Same row of the statement, amount differs by ${readableDeviation}%`;
}

function maySides(rule: BuiltInRule, a: BuiltInTransaction, b: BuiltInTransaction, { cash }: OwnAccounts): boolean {
  return (
    Math.sign(a.original_amount) !== Math.sign(b.original_amount) &&
    !(a.account_id === b.account_id && a.original_currency === b.original_currency) &&
    (cash(a.account_id) || cash(b.account_id)) === (rule.kind === 'cash')
  );
}

type RowSide = { row: BuiltInTransaction; deviation: number | null };

function rowFinder(
  rule: BuiltInRule,
  { rowOf, fits }: FileRows,
  noSide: (transaction: BuiltInTransaction) => boolean,
  rate: RateOf,
  accounts: OwnAccounts,
): (transaction: BuiltInTransaction) => FoundTarget[] {
  const isWithin = (side: RowSide) => side.deviation !== null && side.deviation <= (rule.close_percent ?? 0);
  const known = new Map<number, { pair: BuiltInTransaction | null; sides: RowSide[] }>();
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
  const onlyOf = (transaction: BuiltInTransaction): BuiltInTransaction | null => {
    const within = readOf(transaction).sides.filter(isWithin);
    return within.length === 1 ? within[0].row : null;
  };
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

type TransferPair = FoundTarget & { row: BuiltInTransaction; named?: boolean; exact?: boolean };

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
    const sameInstitution = institution(transaction.account_id) === institution(other.account_id);
    const exactDays = sameInstitution ? Math.min(ruleExactDays, SAME_INSTITUTION_DAYS) : ruleExactDays;
    const closeDays = sameInstitution ? Math.min(ruleCloseDays, SAME_INSTITUTION_DAYS) : ruleCloseDays;
    const days = daysBetween(out.date, into.date);
    const oneSideTimed = (out.time === null) !== (into.time === null);
    const earliest = oneSideTimed ? -DAY_BACK_WITH_ONE_SIDE_TIMED : 0;
    if (days < earliest || days > Math.max(exactDays, closeDays)) continue;
    const when = whenOf(daysBetween(transaction.date, other.date));
    if (days <= exactDays) {
      if (sameCurrency && cents(out.original_amount) === cents(into.original_amount)) {
        const line = `Same amount ${when}`;
        found.push({ target: other.id, level: 'sure', same_row: false, line, row: other, exact: true });
        continue;
      }
      if (!sameCurrency && (namesAmountOf(out, into) || namesAmountOf(into, out))) {
        const line = namesAmountOf(out, into) ? 'Names the amount received' : 'Names the amount sent';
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
  for (const target of found) {
    const onlyTargetOnNamedAccount =
      target.named && !found.some((each) => each !== target && each.row.account_id === target.row.account_id);
    if (!onlyTargetOnNamedAccount) continue;
    target.level = 'sure';
    target.line = `Account named, ${target.line.charAt(0).toLowerCase()}${target.line.slice(1)}`;
  }
  return found;
}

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
  const rowTargets = (transaction: BuiltInTransaction): FoundTarget[] => {
    let found = inRow.get(transaction.id);
    if (!found) {
      found = findInRow(transaction);
      inRow.set(transaction.id, found);
    }
    return found;
  };
  const sidesOf = (transaction: BuiltInTransaction): BuiltInTransaction[] =>
    noSide(transaction) ? [] : poolOf(transaction).filter((other) => !noSide(other));
  const pairs = new Map<number, TransferPair[]>();
  const pairsOf = (transaction: BuiltInTransaction): TransferPair[] => {
    let found = pairs.get(transaction.id);
    if (!found) {
      const givenByRow = new Set(
        rows
          .rowOf(transaction)
          .filter((other) => other.account_id !== transaction.account_id)
          .map((other) => other.id),
      );
      const others =
        seeks(rule, transaction) && !hasRowSide(transaction)
          ? sidesOf(transaction).filter(
              (other) => other.id !== transaction.id && cents(other.original_amount) !== 0 && !givenByRow.has(other.id),
            )
          : [];
      found = transferPairs(rule, transaction, others, rate, accounts);
      pairs.set(transaction.id, found);
    }
    return found;
  };
  const sided = new Map<number, boolean>();
  const hasRowSide = (transaction: BuiltInTransaction): boolean => {
    let has = sided.get(transaction.id);
    if (has === undefined) {
      has = rowTargets(transaction).length > 0 || findByOther(transaction).length > 0;
      sided.set(transaction.id, has);
    }
    return has;
  };
  const exacts = new Map<number, BuiltInTransaction[]>();
  const exactOf = (transaction: BuiltInTransaction): BuiltInTransaction[] => {
    let exact = exacts.get(transaction.id);
    if (!exact) {
      exact = hasRowSide(transaction)
        ? []
        : pairsOf(transaction).flatMap((target) => (target.exact && !hasRowSide(target.row) ? [target.row] : []));
      exacts.set(transaction.id, exact);
    }
    return exact;
  };
  const nearest = new Map<number, BuiltInTransaction | null>();
  const nearestOf = (transaction: BuiltInTransaction): BuiltInTransaction | null => {
    const known = nearest.get(transaction.id);
    if (known !== undefined) return known;
    const moment = momentSecondsOf(transaction);
    let [best, gap, next] = [null as BuiltInTransaction | null, Infinity, Infinity];
    if (moment !== null)
      for (const row of exactOf(transaction)) {
        const other = momentSecondsOf(row);
        if (other === null) continue;
        const between = Math.abs(other - moment);
        if (between < gap) [best, gap, next] = [row, between, gap];
        else if (between < next) next = between;
      }
    const answer = best && gap <= NEAR_SECONDS && next - gap >= APART_SECONDS ? best : null;
    nearest.set(transaction.id, answer);
    return answer;
  };
  const pairedWith = (transaction: BuiltInTransaction): BuiltInTransaction | null => {
    const other = nearestOf(transaction);
    return other && nearestOf(other)?.id === transaction.id ? other : null;
  };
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
  const onlyOf = (transaction: BuiltInTransaction): BuiltInTransaction | null => {
    const left = leftOf(transaction);
    if (left.length < 2) return null;
    const single = left.filter((row) => leftOf(row).length === 1);
    return single.length === 1 ? single[0] : null;
  };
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
    if (hasRowSide(transaction)) return rowTargets(transaction);
    const found = pairsOf(transaction);
    const partner = partnerOf(transaction);
    if (partner) return targets(found.filter((target) => !target.exact || target.target === partner.id));
    const left = found.filter((target) => !target.exact || partnerOf(target.row) === null);
    const free = (row: BuiltInTransaction) => !noSide(row) && partnerOf(row) === null && !hasRowSide(row);
    return targets(placed(transaction, left, (row) => equalOf(row).filter(free)));
  };
}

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
