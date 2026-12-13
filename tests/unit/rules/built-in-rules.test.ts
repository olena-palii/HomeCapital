import { describe, expect, it } from 'vitest';
import { BUILT_IN_FIRST, targetsOf } from '@services/built-in-rules';
import type { BuiltInKind, BuiltInRule, BuiltInTransaction, OwnAccounts, RateOf } from '@services/built-in-rules';

let nextId = 0;

/**
 * A transaction of the pool: by default `-100.00 EUR` on the account 1 on 2026-03-03, without a time, a description, or
 * a statement row.
 */
function tx(values: Partial<BuiltInTransaction> = {}): BuiltInTransaction {
  return {
    id: ++nextId,
    date: values.date ?? '2026-03-03',
    time: null,
    utc_datetime: null,
    original_amount: -100,
    original_currency: 'EUR',
    account_id: 1,
    bank_description: null,
    bank_counterparty: null,
    bank_counterparty_account: null,
    bank_original_amount: null,
    bank_original_currency: null,
    bank_counterparty_amount: null,
    bank_counterparty_currency: null,
    bank_commission_amount: null,
    bank_commission_currency: null,
    bank_asset: null,
    bank_quantity: null,
    rows: [],
    ...values,
  };
}

/** A built-in rule of a kind with its first limits; with a condition when `conditioned`. */
function ruleOf(kind: BuiltInKind, values: Partial<BuiltInRule> = {}): BuiltInRule {
  const { exact_days, close_days, close_percent } = BUILT_IN_FIRST[kind];
  return { kind, exact_days, close_days, close_percent, conditioned: false, ...values };
}

/** No stored rate. */
const noRate: RateOf = () => null;

/** No number names an own account, no account is a place of cash, and every account is of its own institution. */
const noAccount: OwnAccounts = { named: () => null, cash: () => false, institution: (accountId) => accountId };

/** The targets of a transaction among the pool as `[target, level]`. */
function found(
  rule: BuiltInRule,
  transaction: BuiltInTransaction,
  pool: BuiltInTransaction[],
  rate = noRate,
  accounts = noAccount,
) {
  return targetsOf(rule, transaction, pool, rate, accounts).map((target) => [target.target, target.level]);
}

describe('built-in rules: Opposite side of transfer', () => {
  it('money in on another account with the same amount in one currency within the exact days is an exact target', () => {
    const out = tx();
    const next = tx({ account_id: 2, original_amount: 100, date: '2026-03-05' });
    const late = tx({ account_id: 2, original_amount: 100, date: '2026-03-20' });

    expect(found(ruleOf('transfer'), out, [out, next, late])).toEqual([[next.id, 'sure']]);
  });

  it('money in on the same account in another currency is a target, and one in the same currency is none', () => {
    const out = tx({ bank_counterparty_amount: 2480, bank_counterparty_currency: 'CZK' });
    const czk = tx({ original_amount: 2480, original_currency: 'CZK' });
    const eur = tx({ original_amount: 100 });

    expect(found(ruleOf('transfer'), out, [out, czk, eur])).toEqual([[czk.id, 'sure']]);
  });

  it('a pair in two currencies is an exact target when one side names the amount and the currency of the other, by its counterparty amount or its original amount', () => {
    const rule = ruleOf('transfer');
    const byCounterparty = tx({ bank_counterparty_amount: -2480, bank_counterparty_currency: 'CZK' });
    const received = tx({ account_id: 2, original_amount: 2480, original_currency: 'CZK' });
    const plain = tx();
    const naming = tx({
      account_id: 2,
      original_amount: 2480,
      original_currency: 'CZK',
      bank_original_amount: 100,
      bank_original_currency: 'EUR',
    });

    expect(found(rule, byCounterparty, [byCounterparty, received])).toEqual([[received.id, 'sure']]);
    expect(found(rule, plain, [plain, naming])).toEqual([[naming.id, 'sure']]);
    expect(found(rule, naming, [plain, naming])).toEqual([[plain.id, 'sure']]);
  });

  it('a pair in two currencies where no side names the other is never an exact target', () => {
    const out = tx({ bank_counterparty_amount: 2400, bank_counterparty_currency: 'CZK' });
    const received = tx({ account_id: 2, original_amount: 2480, original_currency: 'CZK' });

    expect(found(ruleOf('transfer'), out, [out, received])).toEqual([]);
    expect(found(ruleOf('transfer'), out, [out, received], () => 0.04)).toEqual([[received.id, 'suggestion']]);
  });

  it('money in after the exact days and within the close days is a close target', () => {
    const out = tx();
    const close = tx({ account_id: 2, original_amount: 100, date: '2026-03-09' });
    const far = tx({ account_id: 2, original_amount: 100, date: '2026-03-14' });

    expect(found(ruleOf('transfer'), out, [out, close, far])).toEqual([[close.id, 'suggestion']]);
  });

  it('money in within the close percent below the money out is a close target, and one above the money out in one currency is none', () => {
    const out = tx();
    const below = tx({ account_id: 2, original_amount: 97 });
    const under = tx({ account_id: 2, original_amount: 96.99 });
    const above = tx({ account_id: 2, original_amount: 101 });

    expect(found(ruleOf('transfer'), out, [out, below, under, above])).toEqual([[below.id, 'suggestion']]);
  });

  it('money in dated before the money out is no target when both transactions have a time, or none has, and the same holds seen from the money in', () => {
    const out = tx();
    const before = tx({ account_id: 2, original_amount: 100, date: '2026-03-02' });
    const timedOut = tx({ time: '10:00:00' });
    const timedBefore = tx({ account_id: 2, original_amount: 100, date: '2026-03-02', time: '23:00:00' });

    expect(found(ruleOf('transfer'), out, [out, before])).toEqual([]);
    expect(found(ruleOf('transfer'), before, [out, before])).toEqual([]);
    expect(found(ruleOf('transfer'), timedOut, [timedOut, timedBefore])).toEqual([]);
    expect(found(ruleOf('transfer'), timedBefore, [timedOut, timedBefore])).toEqual([]);
  });

  it('money in dated 1 day before the money out is a target when one of the two has a time and the other has none: exact with the same amount, close by the close limits, and 2 days before is none', () => {
    const out = tx({ time: '00:30:00' });
    const exact = tx({ account_id: 2, original_amount: 100, date: '2026-03-02' });
    const close = tx({ account_id: 3, original_amount: 98, date: '2026-03-02' });
    const far = tx({ account_id: 4, original_amount: 100, date: '2026-03-01' });

    expect(found(ruleOf('transfer'), out, [out, exact, close, far])).toEqual([
      [exact.id, 'sure'],
      [close.id, 'suggestion'],
    ]);
    expect(found(ruleOf('transfer'), exact, [out, exact])).toEqual([[out.id, 'sure']]);
  });

  it('a transaction of the same sign, or of amount 0, is no target', () => {
    const out = tx();
    const same = tx({ account_id: 2 });
    const zero = tx({ account_id: 2, original_amount: 0 });
    const nothing = tx({ original_amount: 0 });

    expect(found(ruleOf('transfer'), out, [out, same, zero])).toEqual([]);
    expect(found(ruleOf('transfer'), nothing, [nothing, out, tx({ account_id: 2, original_amount: 100 })])).toEqual([]);
  });

  it('an amount in another currency is compared by the stored rate of the date of the money in, and is no close target without a rate', () => {
    const out = tx();
    const received = tx({ account_id: 2, original_amount: 2480, original_currency: 'CZK', date: '2026-03-09' });
    const dates: string[] = [];
    const rate: RateOf = (from, to, date) => {
      dates.push(`${from}>${to} ${date}`);
      return 0.04;
    };

    expect(found(ruleOf('transfer'), out, [out, received], rate)).toEqual([[received.id, 'suggestion']]);
    expect(dates).toEqual(['CZK>EUR 2026-03-09']);
    expect(found(ruleOf('transfer'), out, [out, received], () => 0.03)).toEqual([]);
    expect(found(ruleOf('transfer'), out, [out, received])).toEqual([]);
  });

  it('of equal transfers the first of one side keeps the first of the other and the second the second, by the time and then by the order they were stored', () => {
    const first = tx({ time: '09:00:00' });
    const second = tx({ time: '08:00:00' });
    const third = tx({ time: '08:00:00' });
    const a = tx({ account_id: 2, original_amount: 100 });
    const b = tx({ account_id: 2, original_amount: 100 });
    const c = tx({ account_id: 2, original_amount: 100 });
    const pool = [first, second, third, a, b, c];

    expect(found(ruleOf('transfer'), second, pool)).toEqual([[a.id, 'sure']]);
    expect(found(ruleOf('transfer'), third, pool)).toEqual([[b.id, 'sure']]);
    expect(found(ruleOf('transfer'), first, pool)).toEqual([[c.id, 'sure']]);
    expect(found(ruleOf('transfer'), b, pool)).toEqual([[third.id, 'sure']]);
  });

  it('an equal transfer with no target at its place keeps none of them', () => {
    const first = tx();
    const second = tx();
    const received = tx({ account_id: 2, original_amount: 100 });
    const pool = [first, second, received];

    expect(found(ruleOf('transfer'), first, pool)).toEqual([[received.id, 'sure']]);
    expect(found(ruleOf('transfer'), second, pool)).toEqual([]);
  });

  it('exact targets on two accounts, or of two dates, all stay', () => {
    const out = tx();
    const privat = tx({ account_id: 2, original_amount: 100 });
    const revolut = tx({ account_id: 3, original_amount: 100 });
    const later = tx({ account_id: 2, original_amount: 100, date: '2026-03-04' });

    expect(found(ruleOf('transfer'), out, [out, privat, revolut, later])).toEqual([
      [privat.id, 'sure'],
      [revolut.id, 'sure'],
      [later.id, 'sure'],
    ]);
  });
});

describe('built-in rules: transfers paired by the time', () => {
  /** A transaction at a time of 2026-03-03 in UTC. */
  const at = (time: string, values: Partial<BuiltInTransaction> = {}) =>
    tx({ time, utc_datetime: `2026-03-03T${time}Z`, ...values });
  const targets = (transaction: BuiltInTransaction, pool: BuiltInTransaction[]) =>
    found(ruleOf('transfer'), transaction, pool).map(([target]) => target);

  it('an exact target 120 seconds away is the only exact one, a target without a time is ignored by the time, and at 121 seconds both stay', () => {
    const out = at('10:00:00');
    const near = at('10:02:00', { account_id: 2, original_amount: 100 });
    const far = at('10:02:01', { account_id: 2, original_amount: 100 });
    const untimed = tx({ account_id: 3, original_amount: 100 });

    expect(targets(out, [out, near, untimed])).toEqual([near.id]);
    expect(targets(untimed, [out, near, untimed])).toEqual([]);
    expect(targets(out, [out, far, untimed])).toEqual([far.id, untimed.id]);
  });

  it('the nearest target is taken when the next nearest is 30 seconds further, and not when it is 29', () => {
    const out = at('10:00:00');
    const nearest = at('10:00:10', { account_id: 2, original_amount: 100 });
    const apart = at('10:00:40', { account_id: 3, original_amount: 100 });
    const close = at('10:00:39', { account_id: 3, original_amount: 100 });

    expect(targets(out, [out, nearest, apart])).toEqual([nearest.id]);
    expect(targets(apart, [out, nearest, apart])).toEqual([]);
    expect(targets(out, [out, nearest, close])).toEqual([nearest.id, close.id]);
  });

  it('a pair is taken only when the target has no other transaction as near: a rival 20 seconds further from the target leaves all pairs', () => {
    const out = at('10:00:00');
    const into = at('10:00:10', { account_id: 2, original_amount: 100 });
    const untimed = tx({ account_id: 4, original_amount: 100 });
    const rival = at('10:00:30', { account_id: 3 });
    const later = at('10:00:50', { account_id: 3 });

    expect(targets(out, [out, into, untimed, rival])).toEqual([into.id, untimed.id]);
    expect(targets(out, [out, into, untimed, later])).toEqual([into.id]);
    expect(targets(later, [out, into, untimed, later])).toEqual([untimed.id]);
  });

  it('the time between two sides is that of their moments: of two time zones, and over midnight', () => {
    const out = tx({ time: '23:59:50', utc_datetime: '2026-03-03T23:59:50Z' });
    const zoned = tx({
      account_id: 2,
      original_amount: 100,
      date: '2026-03-04',
      time: '02:00:10',
      utc_datetime: '2026-03-04T00:00:10Z',
    });
    const sameClock = tx({
      account_id: 3,
      original_amount: 100,
      time: '23:59:50',
      utc_datetime: '2026-03-03T21:59:50Z',
    });

    expect(targets(out, [out, zoned, sameClock])).toEqual([zoned.id]);
  });

  it('a close target of a transaction the time paired stays', () => {
    const out = at('10:00:00');
    const into = at('10:00:05', { account_id: 2, original_amount: 100 });
    const less = tx({ account_id: 3, original_amount: 99 });

    expect(found(ruleOf('transfer'), out, [out, into, less])).toEqual([
      [into.id, 'sure'],
      [less.id, 'suggestion'],
    ]);
  });
});

describe('built-in rules: the only possible pair of a transfer', () => {
  const targets = (transaction: BuiltInTransaction, pool: BuiltInTransaction[]) =>
    found(ruleOf('transfer'), transaction, pool).map(([target]) => target);

  it('a transaction with two exact targets takes the one that has no other exact pair, and the other target loses it', () => {
    const out = tx();
    const single = tx({ account_id: 2, original_amount: 100 });
    const shared = tx({ account_id: 3, original_amount: 100, date: '2026-03-05' });
    const rival = tx({ account_id: 4, date: '2026-03-05' });
    const pool = [out, single, shared, rival];

    expect(targets(out, pool)).toEqual([single.id]);
    expect(targets(single, pool)).toEqual([out.id]);
    expect(targets(shared, pool)).toEqual([rival.id]);
    expect(targets(rival, pool)).toEqual([shared.id]);
  });

  it('with two targets that have no other exact pair, and with two that both have one, all targets stay', () => {
    const out = tx();
    const one = tx({ account_id: 2, original_amount: 100 });
    const two = tx({ account_id: 3, original_amount: 100 });
    const rival = tx({ account_id: 4 });

    expect(targets(out, [out, one, two])).toEqual([one.id, two.id]);
    expect(targets(out, [out, one, two, rival])).toEqual([one.id, two.id]);
    expect(targets(one, [out, one, two, rival])).toEqual([out.id, rival.id]);
  });

  it('a pair of the time is not counted: a transaction left with two targets takes the one whose other pair the time took', () => {
    const at = (time: string, values: Partial<BuiltInTransaction>) =>
      tx({ time, utc_datetime: `2026-03-03T${time}Z`, ...values });
    const out = tx();
    const freed = tx({ account_id: 2, original_amount: 100 });
    const shared = tx({ account_id: 3, original_amount: 100, date: '2026-03-05' });
    const rival = tx({ account_id: 4, date: '2026-03-05' });
    const timed = at('10:00:00', { account_id: 5 });
    const timedIn = at('10:00:05', { account_id: 6, original_amount: 100 });
    const pool = [out, freed, shared, rival, timed, timedIn];

    expect(targets(timed, pool)).toEqual([timedIn.id]);
    expect(targets(out, pool)).toEqual([freed.id]);
    expect(targets(freed, pool)).toEqual([out.id]);
  });
});

describe('built-in rules: Opposite side of cash transfer', () => {
  /** The account 9 is a place of cash. */
  const cashAt9: OwnAccounts = { ...noAccount, cash: (accountId) => accountId === 9 };
  const cashTargets = (kind: BuiltInKind, transaction: BuiltInTransaction, pool: BuiltInTransaction[]) =>
    targetsOf(ruleOf(kind), transaction, pool, noRate, cashAt9).map(({ target, level, same_row, line }) => [
      target,
      level,
      same_row,
      line,
    ]);

  it('a pair with a side on a place of cash is a target of the rule of cash only, and a pair of two other accounts of Opposite side of transfer only', () => {
    const out = tx();
    const cash = tx({ account_id: 9, original_amount: 100 });
    const bank = tx({ account_id: 2, original_amount: 100 });
    const pool = [out, cash, bank];

    expect(cashTargets('cash', out, pool).map(([target]) => target)).toEqual([cash.id]);
    expect(cashTargets('transfer', out, pool).map(([target]) => target)).toEqual([bank.id]);
  });

  it('a withdrawal and the cash of the same row of one file, on two accounts, are the only target of each other, whatever their dates and amounts', () => {
    const atm = tx({ original_amount: -105, rows: [{ statement_id: 1, import_id: 1, row: 3 }] });
    const cash = tx({
      account_id: 9,
      original_amount: 2500,
      original_currency: 'CZK',
      date: '2026-03-20',
      rows: [{ statement_id: 2, import_id: 1, row: 3 }],
    });
    const equal = tx({ account_id: 9, original_amount: 105 });
    const otherFile = tx({ account_id: 9, original_amount: 105, rows: [{ statement_id: 3, import_id: 2, row: 3 }] });
    const pool = [atm, cash, equal, otherFile];

    expect(cashTargets('cash', atm, pool)).toEqual([[cash.id, 'sure', true, 'Same row of the statement']]);
    expect(cashTargets('cash', cash, pool)).toEqual([[atm.id, 'sure', true, 'Same row of the statement']]);
  });
  it('two sides of the same row of one file on two accounts that are no place of cash are the only target of each other, whatever their dates and amounts', () => {
    const sent = tx({ original_amount: -105, rows: [{ statement_id: 1, import_id: 1, row: 3 }] });
    const received = tx({
      account_id: 2,
      original_amount: 2500,
      original_currency: 'CZK',
      date: '2026-03-20',
      rows: [{ statement_id: 2, import_id: 1, row: 3 }],
    });
    const equal = tx({ account_id: 2, original_amount: 105 });
    const otherFile = tx({ account_id: 2, original_amount: 105, rows: [{ statement_id: 3, import_id: 2, row: 3 }] });
    const pool = [sent, received, equal, otherFile];

    expect(cashTargets('transfer', sent, pool)).toEqual([[received.id, 'sure', true, 'Same row of the statement']]);
    expect(cashTargets('transfer', received, pool)).toEqual([[sent.id, 'sure', true, 'Same row of the statement']]);
    expect(cashTargets('transfer', equal, pool).map(([target]) => target)).toEqual([]);
  });

  it('a row of a file that gave a fee and a tax too pairs its two sides by the row, and the fee and the tax are no side', () => {
    const row = [{ statement_id: 1, import_id: 1, row: 3 }];
    const sent = tx({ rows: row });
    const received = tx({ account_id: 2, original_amount: 100, rows: [{ statement_id: 2, import_id: 1, row: 3 }] });
    const fee = tx({ original_amount: -2, rows: row });
    const tax = tx({ original_amount: -5, rows: row });
    const pool = [sent, received, fee, tax];

    expect(cashTargets('transfer', sent, pool)).toEqual([[received.id, 'sure', true, 'Same row of the statement']]);
    expect(cashTargets('transfer', received, pool)).toEqual([[sent.id, 'sure', true, 'Same row of the statement']]);
    expect(cashTargets('transfer', fee, pool)).toEqual([]);
    expect(cashTargets('transfer', tax, pool)).toEqual([]);
  });

  it('a transaction with its other side of the same row takes no part in the only possible pair: another target of it keeps its other targets', () => {
    const atm = tx({ rows: [{ statement_id: 1, import_id: 1, row: 3 }] });
    const cash = tx({ account_id: 9, original_amount: 100, rows: [{ statement_id: 2, import_id: 1, row: 3 }] });
    const put = tx({ account_id: 9, original_amount: 100 });
    const other = tx({ account_id: 2 });
    const pool = [atm, cash, put, other];

    expect(cashTargets('cash', atm, pool).map(([target]) => target)).toEqual([cash.id]);
    expect(cashTargets('cash', put, pool).map(([target]) => target)).toEqual([atm.id, other.id]);
    expect(cashTargets('cash', other, pool).map(([target]) => target)).toEqual([cash.id, put.id]);
  });
});

describe('built-in rules: Refund of operation', () => {
  /** A purchase of `45.00 UAH` at `SILPO 123` on 2026-03-02. */
  const purchase = (values: Partial<BuiltInTransaction> = {}) =>
    tx({
      original_amount: -45,
      original_currency: 'UAH',
      date: '2026-03-02',
      bank_description: 'SILPO 123',
      ...values,
    });
  /** A refund of `45.00 UAH` at `SILPO 123` on 2026-03-10. */
  const refund = (values: Partial<BuiltInTransaction> = {}) =>
    tx({ original_amount: 45, original_currency: 'UAH', date: '2026-03-10', bank_description: 'SILPO 123', ...values });

  it('money in with the same description as an earlier money out on the same account, of its amount, within the exact days, is an exact target', () => {
    const bought = purchase();
    const back = refund();
    const other = purchase({ bank_description: 'ATB' });

    expect(found(ruleOf('refund'), back, [bought, back, other])).toEqual([[bought.id, 'sure']]);
    expect(found(ruleOf('refund'), bought, [bought, back])).toEqual([]);
  });

  it('money in not above the purchase within the close days is a close target, and one above it is none', () => {
    const bought = purchase();
    const part = refund({ original_amount: 12 });
    const late = refund({ date: '2026-05-01' });
    const above = refund({ original_amount: 46 });
    const tooLate = refund({ date: '2026-06-02' });

    expect(found(ruleOf('refund'), part, [bought, part])).toEqual([[bought.id, 'suggestion']]);
    expect(found(ruleOf('refund'), late, [bought, late])).toEqual([[bought.id, 'suggestion']]);
    expect(found(ruleOf('refund'), above, [bought, above])).toEqual([]);
    expect(found(ruleOf('refund'), tooLate, [bought, tooLate])).toEqual([]);
  });

  it('the counterparty is compared when both transactions have one, else the description, ignoring case and the spaces around it', () => {
    const bought = purchase({ bank_counterparty: 'Silpo LLC', bank_description: 'Card 1234' });
    const sameParty = refund({ bank_counterparty: ' SILPO llc ', bank_description: 'Return' });
    const otherParty = refund({ bank_counterparty: 'ATB', bank_description: 'Card 1234' });
    const noParty = refund({ bank_description: ' card 1234 ' });

    expect(found(ruleOf('refund'), sameParty, [bought, sameParty])).toEqual([[bought.id, 'sure']]);
    expect(found(ruleOf('refund'), otherParty, [bought, otherParty])).toEqual([]);
    expect(found(ruleOf('refund'), noParty, [bought, noParty])).toEqual([[bought.id, 'sure']]);
  });

  it('a description inside the other is like it when the shorter one has 4 characters or more, and is not with 3', () => {
    const spotify = purchase({ bank_description: 'SPOTIFY' });
    const cancelled = refund({ bank_description: 'Cancellation. SPOTIFY' });
    const short = purchase({ bank_description: 'ATB' });
    const atb = refund({ bank_description: 'ATB Market' });

    expect(found(ruleOf('refund'), cancelled, [spotify, cancelled])).toEqual([[spotify.id, 'sure']]);
    expect(found(ruleOf('refund'), atb, [short, atb])).toEqual([]);
  });

  it('a purchase on another account, in another currency, or dated after the money in is no target', () => {
    const back = refund();
    const pool = [
      back,
      purchase({ account_id: 2 }),
      purchase({ original_currency: 'EUR' }),
      purchase({ date: '2026-03-11' }),
    ];

    expect(found(ruleOf('refund'), back, pool)).toEqual([]);
  });
});

describe('built-in rules: Commission of transaction', () => {
  /** A trade of `-1000.00 USD` on 2026-03-07 with the commission `2.00` kept on it, of the row 4 of the statement 1. */
  const trade = (values: Partial<BuiltInTransaction> = {}) =>
    tx({
      original_amount: -1000,
      original_currency: 'USD',
      date: '2026-03-07',
      bank_commission_amount: 2,
      rows: [{ statement_id: 1, import_id: 1, row: 4 }],
      ...values,
    });
  /** A fee of `-2.00 USD` on 2026-03-08 of the row 4 of the statement 1. */
  const fee = (values: Partial<BuiltInTransaction> = {}) =>
    tx({
      original_amount: -2,
      original_currency: 'USD',
      date: '2026-03-08',
      rows: [{ statement_id: 1, import_id: 1, row: 4 }],
      ...values,
    });
  const targets = (rule: BuiltInRule, transaction: BuiltInTransaction, pool: BuiltInTransaction[]) =>
    targetsOf(rule, transaction, pool, noRate, noAccount).map(({ target, level, same_row }) => [
      target,
      level,
      same_row,
    ]);

  it('money out equal to the commission kept on a transaction of the same row of the same statement is an exact target, marked as of the same row', () => {
    const operation = trade();
    const charged = fee();

    expect(targets(ruleOf('commission'), charged, [operation, charged])).toEqual([[operation.id, 'sure', true]]);
  });

  it('the same row of another statement is no target by the row, and the same row with another amount is one only within the close percent', () => {
    const operation = trade();

    expect(
      found(ruleOf('commission'), fee({ rows: [{ statement_id: 2, import_id: 2, row: 4 }] }), [operation]),
    ).toEqual([]);
    expect(found(ruleOf('commission'), fee({ original_amount: -3 }), [operation])).toEqual([
      [operation.id, 'suggestion'],
    ]);
    expect(found(ruleOf('commission'), fee({ original_amount: -100.01 }), [operation])).toEqual([]);
  });

  it('money out equal to the commission kept on a transaction of the same account and bank date is an exact target', () => {
    const operation = trade({ rows: [] });
    const charged = fee({ rows: [], date: '2026-03-07' });
    const otherAccount = fee({ rows: [], date: '2026-03-07', account_id: 2 });

    expect(targets(ruleOf('commission'), charged, [operation, charged])).toEqual([[operation.id, 'sure', false]]);
    expect(found(ruleOf('commission'), otherAccount, [operation, otherAccount])).toEqual([]);
  });

  it('a commission kept in another currency than the money out is no exact target', () => {
    const operation = trade({ bank_commission_currency: 'EUR' });

    expect(found(ruleOf('commission'), fee(), [operation])).toEqual([[operation.id, 'suggestion']]);
    expect(found(ruleOf('commission'), fee({ rows: [], date: '2026-03-07' }), [operation])).toEqual([]);
  });

  it('with a condition, money out not above the close percent of a transaction of the same account within the close days before or after it is a close target', () => {
    const rule = ruleOf('commission', { close_days: 1, conditioned: true });
    const operation = trade({ bank_commission_amount: null, rows: [] });
    const small = fee({ original_amount: -100, rows: [], date: '2026-03-06' });
    const large = fee({ original_amount: -100.01, rows: [], date: '2026-03-06' });
    const far = fee({ original_amount: -4, rows: [], date: '2026-03-09' });

    expect(found(rule, small, [operation, small])).toEqual([[operation.id, 'suggestion']]);
    expect(found(rule, large, [operation, large])).toEqual([]);
    expect(found(rule, far, [operation, far])).toEqual([]);
  });

  it('without a condition the rule finds no close target outside the row of the statement', () => {
    const operation = trade({ bank_commission_amount: null, rows: [] });
    const small = fee({ original_amount: -4, rows: [], date: '2026-03-07' });

    expect(found(ruleOf('commission'), small, [operation, small])).toEqual([]);
    expect(found(ruleOf('commission', { conditioned: true }), small, [operation, small])).toEqual([
      [operation.id, 'suggestion'],
    ]);
  });
});

describe('built-in rules: Tax withheld of income', () => {
  /** A dividend of `+10.00 USD` of `AAPL` on 2026-03-08. */
  const dividend = (values: Partial<BuiltInTransaction> = {}) =>
    tx({ original_amount: 10, original_currency: 'USD', date: '2026-03-08', bank_asset: 'AAPL', ...values });
  /** A tax of `-1.50 USD` of `AAPL` on 2026-03-08. */
  const tax = (values: Partial<BuiltInTransaction> = {}) =>
    tx({ original_amount: -1.5, original_currency: 'USD', date: '2026-03-08', bank_asset: 'AAPL', ...values });

  it('money out with the asset of a money in of the same account and bank date is an exact target', () => {
    const paid = dividend();
    const withheld = tax();

    expect(found(ruleOf('tax'), withheld, [paid, withheld])).toEqual([[paid.id, 'sure']]);
    expect(found(ruleOf('tax'), paid, [paid, withheld])).toEqual([]);
  });

  it('a transaction without an asset, another asset, or another account gives no target', () => {
    const paid = dividend();

    expect(found(ruleOf('tax'), tax({ bank_asset: null }), [paid])).toEqual([]);
    expect(found(ruleOf('tax'), tax({ bank_asset: 'MSFT' }), [paid])).toEqual([]);
    expect(found(ruleOf('tax'), tax({ account_id: 2 }), [paid])).toEqual([]);
    expect(found(ruleOf('tax'), tax(), [dividend({ bank_asset: null })])).toEqual([]);
  });

  it('money out with the asset of a money in of the same account within the exact days before or after it is an exact target, within the close days a close one, and after them none', () => {
    const rule = ruleOf('tax', { exact_days: 1, close_days: 2 });
    const paid = dividend();

    expect(found(rule, tax({ date: '2026-03-07' }), [paid])).toEqual([[paid.id, 'sure']]);
    expect(found(rule, tax({ date: '2026-03-09' }), [paid])).toEqual([[paid.id, 'sure']]);
    expect(found(rule, tax({ date: '2026-03-10' }), [paid])).toEqual([[paid.id, 'suggestion']]);
    expect(found(rule, tax({ date: '2026-03-06' }), [paid])).toEqual([[paid.id, 'suggestion']]);
    expect(found(rule, tax({ date: '2026-03-11' }), [paid])).toEqual([]);
  });

  it('with the first limits a tax of the next bank date is a close target, and with exact days of 1 an exact one', () => {
    const paid = dividend();
    const next = tax({ date: '2026-03-09' });

    expect(found(ruleOf('tax'), next, [paid])).toEqual([[paid.id, 'suggestion']]);
    expect(found(ruleOf('tax', { exact_days: 1 }), next, [paid])).toEqual([[paid.id, 'sure']]);
  });

  it('money out above the money in, or in another currency, is no target', () => {
    const paid = dividend();

    expect(found(ruleOf('tax'), tax({ original_amount: -10.01 }), [paid])).toEqual([]);
    expect(found(ruleOf('tax'), tax({ original_amount: -10 }), [paid])).toEqual([[paid.id, 'sure']]);
    expect(found(ruleOf('tax'), tax({ original_currency: 'EUR' }), [paid])).toEqual([]);
  });
});

describe('built-in rules: common', () => {
  it('a rule keeps the exact and the close targets of a transaction', () => {
    const out = tx();
    const exact = tx({ account_id: 2, original_amount: 100 });
    const close = tx({ account_id: 3, original_amount: 99 });

    expect(found(ruleOf('transfer'), out, [out, exact, close])).toEqual([
      [exact.id, 'sure'],
      [close.id, 'suggestion'],
    ]);
  });

  it('amounts are compared without their sign, and a commission kept without a currency is in the currency of the target', () => {
    const operation = tx({ original_amount: -1000, original_currency: 'USD', bank_commission_amount: -2 });
    const fee = tx({ original_amount: -2, original_currency: 'USD' });
    const euroFee = tx({ original_amount: -2, original_currency: 'EUR' });

    expect(found(ruleOf('commission'), fee, [operation, fee])).toEqual([[operation.id, 'sure']]);
    expect(found(ruleOf('commission'), euroFee, [operation, euroFee])).toEqual([]);
  });

  it('an ignored transaction is found as a target and keeps its place among equal transfers', () => {
    const first = tx();
    const second = tx();
    const ignored = { ...tx({ account_id: 2, original_amount: 100 }), ignored_at: 1796000000 };
    const kept = tx({ account_id: 2, original_amount: 100 });
    const pool = [first, second, ignored, kept];

    expect(found(ruleOf('transfer'), first, pool)).toEqual([[ignored.id, 'sure']]);
    expect(found(ruleOf('transfer'), second, pool)).toEqual([[kept.id, 'sure']]);
  });

  it('the line of a reason says the match: Same amount 1 day later, Same amount 1 day earlier, Names the amount received, Amount within 3%, 6 days later, Same description 8 days earlier, Same row of the statement, Equals the commission of the operation, Same asset, 1 day later, Same asset, the same day', () => {
    const lineOf = (rule: BuiltInRule, transaction: BuiltInTransaction, target: BuiltInTransaction) =>
      targetsOf(rule, transaction, [transaction, target], noRate, noAccount).map((each) => each.line);
    const out = tx({ date: '2026-03-03' });
    const operation = tx({
      original_amount: -1000,
      bank_commission_amount: 2,
      rows: [{ statement_id: 1, import_id: 1, row: 3 }],
    });

    expect(lineOf(ruleOf('transfer'), out, tx({ account_id: 2, original_amount: 100, date: '2026-03-04' }))).toEqual([
      'Same amount 1 day later',
    ]);
    expect(lineOf(ruleOf('transfer'), tx({ account_id: 2, original_amount: 100, date: '2026-03-04' }), out)).toEqual([
      'Same amount 1 day earlier',
    ]);
    expect(
      lineOf(
        ruleOf('transfer'),
        tx({ bank_counterparty_amount: 2480, bank_counterparty_currency: 'CZK' }),
        tx({ account_id: 2, original_amount: 2480, original_currency: 'CZK' }),
      ),
    ).toEqual(['Names the amount received']);
    expect(lineOf(ruleOf('transfer'), out, tx({ account_id: 2, original_amount: 98, date: '2026-03-09' }))).toEqual([
      'Amount within 3%, 6 days later',
    ]);
    expect(
      lineOf(
        ruleOf('refund'),
        tx({ original_amount: 100, date: '2026-03-10', bank_description: 'SILPO' }),
        tx({ date: '2026-03-02', bank_description: 'SILPO' }),
      ),
    ).toEqual(['Same description 8 days earlier']);
    expect(
      lineOf(
        ruleOf('commission'),
        tx({ original_amount: -2, rows: [{ statement_id: 1, import_id: 1, row: 3 }] }),
        operation,
      ),
    ).toEqual(['Same row of the statement']);
    expect(lineOf(ruleOf('commission'), tx({ original_amount: -2 }), operation)).toEqual([
      'Equals the commission of the operation',
    ]);
    const dividend = tx({ original_amount: 10, date: '2026-03-08', bank_asset: 'AAPL' });
    expect(
      lineOf(
        ruleOf('tax', { exact_days: 1 }),
        tx({ original_amount: -1, date: '2026-03-07', bank_asset: 'AAPL' }),
        dividend,
      ),
    ).toEqual(['Same asset, 1 day later']);
    expect(
      lineOf(ruleOf('tax'), tx({ original_amount: -1, date: '2026-03-08', bank_asset: 'AAPL' }), dividend),
    ).toEqual(['Same asset, the same day']);
  });
});

describe('built-in rules: trades', () => {
  const ROW = [{ statement_id: 1, import_id: 1, row: 3 }];
  /** A buy of `10 VWCE` for `-1000.00 USD` on 2026-03-07 of the row 3 of the statement 1. */
  const buy = (values: Partial<BuiltInTransaction> = {}) =>
    tx({
      original_amount: -1000,
      original_currency: 'USD',
      date: '2026-03-07',
      bank_description: 'VWCE order',
      bank_asset: 'VWCE',
      bank_quantity: 10,
      rows: ROW,
      ...values,
    });
  /** A sale of `10 VWCE` for `+1000.00 USD`, the rest as `buy`. */
  const sale = (values: Partial<BuiltInTransaction> = {}) => buy({ original_amount: 1000, ...values });
  /** Money that is no trade, the rest as `buy`, of no row. */
  const money = (amount: number, values: Partial<BuiltInTransaction> = {}) =>
    buy({ original_amount: amount, bank_quantity: null, rows: [], ...values });

  it('a trade has no target of a transfer, a refund, a commission, or a tax, and is no target of a transfer, a refund, or a tax', () => {
    const deposit = money(1000, { account_id: 2 });
    const otherRow = money(1000, { account_id: 2, rows: [{ statement_id: 2, import_id: 1, row: 3 }] });
    for (const side of [deposit, otherRow]) {
      const bought = buy();
      expect(found(ruleOf('transfer'), bought, [bought, side])).toEqual([]);
      expect(found(ruleOf('transfer'), side, [bought, side])).toEqual([]);
    }

    const purchase = money(-1000);
    const sold = sale();
    const bought = buy();
    const back = money(1000);
    expect(found(ruleOf('refund'), sold, [sold, purchase])).toEqual([]);
    expect(found(ruleOf('refund'), back, [back, bought])).toEqual([]);
    expect(found(ruleOf('refund'), back, [back, purchase])).toEqual([[purchase.id, 'sure']]);

    const large = money(-9000, { bank_commission_amount: 1000, rows: ROW });
    expect(found(ruleOf('commission'), bought, [bought, large])).toEqual([]);

    const dividend = money(1000);
    expect(found(ruleOf('tax'), bought, [bought, dividend])).toEqual([]);
    expect(found(ruleOf('tax'), purchase, [purchase, sold])).toEqual([]);
    expect(found(ruleOf('tax'), purchase, [purchase, dividend])).toEqual([[dividend.id, 'sure']]);
  });

  it('a transaction with a quantity of 0 is no trade: it has its target of a transfer', () => {
    const sent = buy({ bank_quantity: 0, rows: [] });
    const received = money(1000, { account_id: 2 });
    expect(found(ruleOf('transfer'), sent, [sent, received])).toEqual([[received.id, 'sure']]);
  });

  it('a trade takes no place among equal transfers, and its fee is no side of one', () => {
    const bought = buy({ rows: [] });
    const sent = money(-1000);
    const received = money(1000, { account_id: 2 });
    const pool = [bought, sent, received];
    expect(found(ruleOf('transfer'), sent, pool)).toEqual([[received.id, 'sure']]);
    expect(found(ruleOf('transfer'), received, pool)).toEqual([[sent.id, 'sure']]);

    const operation = buy({ bank_commission_amount: 2 });
    const fee = money(-2, { rows: ROW });
    const small = money(2, { account_id: 2 });
    expect(found(ruleOf('transfer'), small, [operation, fee, small])).toEqual([]);
  });

  it('a trade stays the operation of a commission, of its row and of its date', () => {
    const operation = buy({ bank_commission_amount: 2 });
    const ofRow = money(-2, { rows: ROW });
    const close = money(-3, { rows: ROW });
    const ofDate = money(-2);

    expect(found(ruleOf('commission'), ofRow, [operation, ofRow])).toEqual([[operation.id, 'sure']]);
    expect(found(ruleOf('commission'), close, [operation, close])).toEqual([[operation.id, 'suggestion']]);
    expect(found(ruleOf('commission'), ofDate, [operation, ofDate])).toEqual([[operation.id, 'sure']]);
  });

  it('a transaction of the row of a trade has no target of a tax, in the row or outside it, and a tax of another row keeps its target', () => {
    const operation = buy({ original_amount: -8 });
    const dividend = money(10);
    const paidInRow = money(10, { rows: ROW });
    const fee = money(-0.05, { rows: ROW });
    const ofOtherStatement = money(-0.05, { account_id: 1, rows: [{ statement_id: 2, import_id: 1, row: 3 }] });
    const tax = money(-1.5, { rows: [{ statement_id: 1, import_id: 1, row: 4 }] });
    const pool = [operation, dividend, paidInRow, fee, ofOtherStatement, tax];

    expect(found(ruleOf('tax'), fee, pool)).toEqual([]);
    expect(found(ruleOf('tax'), ofOtherStatement, pool)).toEqual([]);
    expect(found(ruleOf('tax'), tax, pool)).toEqual([
      [dividend.id, 'sure'],
      [paidInRow.id, 'sure'],
    ]);
    expect(found(ruleOf('commission'), fee, pool).map(([target]) => target)).toContain(operation.id);
  });
});
