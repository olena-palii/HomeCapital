import dayjs from 'dayjs';
import type { FormatStep, Result, Services, StatementStep } from '@services';
import { CASH_INSTITUTION_ID } from '@services';
import { log } from '@logger';
import * as story from './story';
import type { AccountKey } from './story';

/** One line of a statement of the demo, on an account of the story. */
type Line = {
  account: AccountKey;
  date: string;
  amount: number;
  description: string;
  counterparty?: string;
  counterpartyAccount?: string;
  /** The amount in another currency the bank names: the other side of a transfer, or a payment abroad. */
  original?: { amount: number; currency: string };
  trade?: { symbol: string; quantity: number; price: number; commission: number };
  asset?: string;
};

/** The default currencies, each worth so many US dollars on the first day, with how much it moves a year. */
const CURRENCIES = {
  USD: { start: 1, drift: 0 },
  EUR: { start: 1.07, drift: 0.01 },
  CZK: { start: 0.0445, drift: 0.005 },
  UAH: { start: 0.0272, drift: -0.035 },
} as const;
type Currency = keyof typeof CURRENCIES;
const CODES = Object.keys(CURRENCIES) as Currency[];

/** The seed of the numbers of the demo: the same demo on the same day. */
const SEED = 20230101;

/** A generator of numbers from 0 to 1 that gives the same ones for the same seed (mulberry32). */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (value: number, decimals = 2) => Math.round(value * 10 ** decimals) / 10 ** decimals;

/** Fails with the issues of a result: the demo is made of values the services accept. */
function unwrap<T>(result: Result<T>, what: string): T {
  if (!result.ok) throw new Error(`Demo: ${what}: ${result.issues.map((issue) => issue.message).join('; ')}`);
  return result.data;
}

/**
 * Fills an empty database, with its seeds loaded, with the demo: the story of Alex from January 1 three years before
 * `today` to the day before it. Everything is written through the services, as the user would: the accounts, the
 * statement formats, the rules, the rates and stock prices of every day, and the statements, imported by
 * `importStatement`, so the rules propose and approve as for a real import. The transactions of the last days keep
 * their proposals on Pending.
 * @param services - the services of the database.
 * @param today - calendar date `YYYY-MM-DD`.
 */
export function generateDemo(services: Services, today: string): void {
  const started = Date.now();
  // How long each step took, for the log: the demo is generated while the app waits.
  const steps: string[] = [];
  let stepStart = started;
  const step = (name: string) => {
    const now = Date.now();
    steps.push(`${name} ${now - stepStart} ms`);
    stepStart = now;
  };
  const first = dayjs(today).subtract(3, 'year').startOf('year');
  const yesterday = dayjs(today).subtract(1, 'day').format('YYYY-MM-DD');
  const months = dayjs(yesterday).diff(first, 'month') + 1;
  const rand = random(SEED);
  const between = (min: number, max: number) => min + (max - min) * rand();
  const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length)];
  /** The date of a day of a month of the story; a day past the end of the month is its last day. */
  const dateOf = (month: number, day: number) => {
    const start = first.add(month, 'month');
    return start.date(Math.min(day, start.daysInMonth())).format('YYYY-MM-DD');
  };

  // Rates: the worth of each currency in USD on each day, a walk of its own from a fixed start.
  const days = dayjs(yesterday).diff(first, 'day') + 1;
  const worth = new Map<Currency, number[]>();
  for (const code of CODES) {
    const { start, drift } = CURRENCIES[code];
    const walk: number[] = [];
    let value = start;
    for (let day = 0; day < days; day++) {
      walk.push(value);
      if (code !== 'USD') value *= 1 + drift / 365 + (rand() - 0.5) * 0.006;
    }
    worth.set(code, walk);
  }
  const dayIndex = (date: string) => dayjs(date).diff(first, 'day');
  const rateOf = (from: Currency, to: Currency, date: string) => {
    const i = Math.min(Math.max(dayIndex(date), 0), days - 1);
    return worth.get(from)![i] / worth.get(to)![i];
  };

  // Categories: those of the seeds, and the ones the story needs that are missing.
  const categoryIds = new Map(services.categories.choices().map((c) => [c.name, c.id]));
  const category = (name: string) => {
    const known = categoryIds.get(name);
    if (known !== undefined) return known;
    // A color far from those stored, as the dialog of a new category gives it.
    const id = unwrap(
      services.categories.create({ name, color: services.categories.randomColor() }),
      `category ${name}`,
    ).id;
    categoryIds.set(name, id);
    return id;
  };
  const incomeIds = new Map<string, number>();
  const income = (name: string) => {
    const known = incomeIds.get(name);
    if (known !== undefined) return known;
    const id = unwrap(
      services.incomeCategories.create({
        name,
        passive: name === 'Interest',
        // A color far from those stored, as the dialog of a new category gives it.
        color: services.incomeCategories.randomColor(),
        icon: name === 'Interest' ? 'piggy-bank' : 'briefcase',
      }),
      `income category ${name}`,
    ).id;
    incomeIds.set(name, id);
    return id;
  };

  // Institutions and accounts.
  const institutionIds = new Map<string, number>([['cash', CASH_INSTITUTION_ID]]);
  for (const institution of story.INSTITUTIONS) {
    if (!('name' in institution)) continue;
    const { key, ...values } = institution;
    institutionIds.set(key, unwrap(services.institutions.create(values), `institution ${values.name}`).id);
  }
  const accounts = new Map(story.ACCOUNTS.map((account) => [account.key, account]));
  const accountIds = new Map<AccountKey, number>();
  for (const account of story.ACCOUNTS) {
    // What the account held when its first statement starts.
    const opened = first.add(account.opened, 'month').format('YYYY-MM-DD');
    const created = services.accounts.create({
      institution_id: institutionIds.get(account.institution),
      name: account.name,
      currency: account.currency,
      ...(account.number === undefined ? {} : { account_number: account.number }),
      ...(account.start === undefined
        ? {}
        : { start_balances: [{ currency: account.currency, amount: account.start, date: opened }] }),
    });
    accountIds.set(account.key, unwrap(created, `account ${account.name}`).id);
  }
  const currencyOf = (key: AccountKey) => accounts.get(key)!.currency as Currency;
  const numberOf = (key: AccountKey) => accounts.get(key)!.number;

  // Rules: those of the story, and the built-in rules approve what they are sure of.
  for (const rule of story.demoRules({ category, income })) unwrap(services.rules.create(rule), `rule ${rule.name}`);
  for (const builtIn of services.rules.list({ kind: ['builtin'], size: 100 }).items)
    if (['transfer', 'cash', 'refund', 'commission', 'tax'].includes(builtIn.kind))
      unwrap(services.rules.update(builtIn.id, { auto_approve: true }), `built-in rule ${builtIn.name}`);

  for (const stock of story.STOCKS)
    unwrap(
      services.stocks.create({
        ticker: stock.symbol,
        asset_class: stock.assetClass,
        currency: 'USD',
        description: stock.name,
      }),
      `stock ${stock.symbol}`,
    );

  step('accounts, rules, and stocks');

  // The lines of the story.
  const lines: Line[] = [];
  const add = (line: Line) => {
    if (line.date <= yesterday) lines.push({ ...line, amount: round(line.amount) });
  };
  /** What an account held at the end of a day: its start balance and its lines up to it, as a bank writes it. */
  const heldOn = (key: AccountKey, date: string) =>
    round(
      lines
        .filter((line) => line.account === key && line.date <= date)
        .reduce((sum, line) => sum + line.amount, accounts.get(key)!.start ?? 0),
    );
  const inCzechia = (month: number) => month >= story.MOVE;
  const current = (month: number): AccountKey => (inCzechia(month) ? 'czCurrent' : 'uaCard');
  const savings = (month: number): AccountKey => (inCzechia(month) ? 'czSavings' : 'uaSavings');
  const between_jobs = (month: number) => story.BETWEEN_JOBS.includes(month);
  /** A transfer between two own accounts, each side naming the other; `received` in the currency of `to`. */
  const transfer = (date: string, from: AccountKey, to: AccountKey, sent: number, received = sent) => {
    const other = currencyOf(from) !== currencyOf(to);
    add({
      account: from,
      date,
      amount: -sent,
      description: `Transfer to ${accounts.get(to)!.name}`,
      counterpartyAccount: numberOf(to),
      ...(other && { original: { amount: -received, currency: currencyOf(to) } }),
    });
    add({
      account: to,
      date,
      amount: received,
      description: `Transfer from ${accounts.get(from)!.name}`,
      counterpartyAccount: numberOf(from),
      ...(other && { original: { amount: sent, currency: currencyOf(from) } }),
    });
  };
  const holdings = new Map<string, number>();
  const priceOf = (symbol: string, date: string) => {
    const stock = story.STOCKS.find((s) => s.symbol === symbol)!;
    return round(stock.price * (1 + stock.growth) ** (dayIndex(date) / 365) * wave(symbol, dayIndex(date)), 2);
  };
  const buy = (date: string, symbol: string, usd: number) => {
    const price = priceOf(symbol, date);
    const quantity = Math.floor((usd / price) * 1000) / 1000;
    const amount = round(quantity * price);
    add({
      account: 'brokerage',
      date,
      amount: -amount,
      description: `Buy ${symbol}`,
      trade: { symbol, quantity, price, commission: story.TRADE_COMMISSION },
    });
    add({
      account: 'brokerage',
      date,
      amount: -story.TRADE_COMMISSION,
      description: `Commission ${symbol}`,
      asset: symbol,
    });
    holdings.set(symbol, (holdings.get(symbol) ?? 0) + quantity);
  };

  // The first day: a coffee.
  add({
    account: 'uaCard',
    date: first.format('YYYY-MM-DD'),
    amount: -85,
    description: 'Cafe Demo',
    counterparty: 'Cafe Demo',
  });

  for (let month = 0; month < months; month++) {
    const calendarMonth = first.add(month, 'month').month();
    const country = inCzechia(month) ? 1 : 0;
    const year = Math.floor(month / 12);
    const dip = between_jobs(month);
    const prices = 1 + 0.04 * year;

    const job = story.JOBS.find((each) => month >= each.from && month <= each.to);
    if (job && !dip)
      add({
        account: job.account,
        date: dateOf(month, 5),
        amount: job.salary + job.raise * (month - job.from),
        description: 'Salary',
        counterparty: job.employer,
      });

    const saved = story.SAVINGS.find((each) => month >= each.from && month <= each.to);
    if (dip) transfer(dateOf(month, 6), savings(month), current(month), story.DIP_WITHDRAWAL);
    else if (saved) transfer(dateOf(month, 6), current(month), savings(month), saved.amount);

    if (inCzechia(month) && month >= story.INTEREST.from)
      add({
        account: 'czSavings',
        date: dateOf(month, 28),
        amount: story.INTEREST.amount + story.INTEREST.growth * (month - story.INTEREST.from),
        description: story.INTEREST.description,
      });

    for (const bill of story.BILLS) {
      if (month < bill.from || month > bill.to) continue;
      const amount = bill.amount + (bill.spread ? between(-bill.spread, bill.spread) : 0);
      const date = dateOf(month, bill.day);
      const own = bill.currency
        ? amount * rateOf(bill.currency as Currency, currencyOf(bill.account), date) * 1.02
        : amount;
      add({
        account: bill.account,
        date,
        amount: -own,
        description: bill.description,
        counterparty: bill.description,
        ...(bill.currency && { original: { amount: -round(amount), currency: bill.currency } }),
      });
    }

    add({
      account: current(month),
      date: dateOf(month, 31),
      amount: -(country ? story.BANK_FEE.cz : story.BANK_FEE.ua),
      description: story.BANK_FEE.description,
    });

    for (const spending of story.SPENDING) {
      const lean = dip ? (spending.category === 'Dining Out' ? 0.25 : 0.7) : 1;
      const times = Math.round(spending.times[country] * lean);
      const [min, max] = country ? spending.cz : spending.ua;
      for (let i = 0; i < times; i++) {
        const merchant = pick(spending.merchants);
        add({
          account: current(month),
          date: dateOf(month, 1 + Math.floor(rand() * 28)),
          amount: -between(min, max) * prices * (dip ? 0.85 : 1),
          description: merchant,
          counterparty: merchant,
        });
      }
    }

    for (const each of story.OCCASIONAL) {
      if (month < each.first || (month - each.first) % each.every !== 0 || (dip && each.category !== 'Healthcare'))
        continue;
      add({
        account: current(month),
        date: dateOf(month, 7 + Math.floor(rand() * 18)),
        amount: -(country ? each.cz : each.ua) * prices * between(0.85, 1.2),
        description: each.description,
        counterparty: each.description,
      });
    }

    if (calendarMonth === 11 && !dip)
      add({
        account: current(month),
        date: dateOf(month, 18),
        amount: -(country ? story.GIFTS.cz : story.GIFTS.ua) * prices,
        description: story.GIFTS.description,
        counterparty: story.GIFTS.description,
      });

    // The broker: deposits from the bank, buys with them, and the dividends of every quarter.
    const deposit = story.DEPOSITS.find(
      (each) => month >= each.from && month <= each.to && (month - each.from) % each.every === 0,
    );
    if (deposit) {
      const date = dateOf(month, 10);
      const from = current(month);
      const sent = round(deposit.amount * rateOf('USD', currencyOf(from), date) * 1.01);
      transfer(date, from, 'brokerage', sent, deposit.amount);
      const bonds = month >= story.BOND_SHARE.from ? deposit.amount * story.BOND_SHARE.share : 0;
      const [stocks, bondFund] = story.STOCKS;
      buy(dateOf(month, stocks.buyDay), stocks.symbol, deposit.amount - bonds - 2 * story.TRADE_COMMISSION);
      if (bonds > 0) buy(dateOf(month, bondFund.buyDay), bondFund.symbol, bonds);
    }
    if (calendarMonth % 3 === 2)
      for (const stock of story.STOCKS) {
        const held = holdings.get(stock.symbol) ?? 0;
        if (held <= 0) continue;
        const date = dateOf(month, 24);
        const dividend = round(held * stock.dividend);
        if (dividend <= 0) continue;
        add({
          account: 'brokerage',
          date,
          amount: dividend,
          description: `Dividend ${stock.symbol}`,
          asset: stock.symbol,
        });
        add({
          account: 'brokerage',
          date,
          amount: -round(dividend * story.DIVIDEND_TAX),
          description: `Withholding tax ${stock.symbol}`,
          asset: stock.symbol,
        });
      }
    if (month === story.DIP_SALE.month) {
      const date = dateOf(month, 3);
      const { symbol, quantity } = story.DIP_SALE;
      const price = priceOf(symbol, date);
      const proceeds = round(quantity * price);
      add({
        account: 'brokerage',
        date,
        amount: proceeds,
        description: `Sell ${symbol}`,
        trade: { symbol, quantity: -quantity, price, commission: story.TRADE_COMMISSION },
      });
      add({
        account: 'brokerage',
        date,
        amount: -story.TRADE_COMMISSION,
        description: `Commission ${symbol}`,
        asset: symbol,
      });
      holdings.set(symbol, (holdings.get(symbol) ?? 0) - quantity);
      const usd = Math.floor(proceeds - story.TRADE_COMMISSION);
      transfer(
        dateOf(month, 5),
        'brokerage',
        'czCurrent',
        usd,
        round(usd * rateOf('USD', 'CZK', dateOf(month, 5)) * 0.99),
      );
    }

    // The events of the story.
    for (const cost of story.MOVE_COSTS)
      if (cost.month === month)
        add({
          account: cost.account,
          date: dateOf(month, cost.day),
          amount: -cost.amount,
          description: cost.description,
          counterparty: cost.description,
        });
    if (month === story.MOVE_TRANSFER.month) {
      // Everything left in Ukraine goes to Czechia, received in CZK.
      const date = dateOf(month, story.MOVE_TRANSFER.day);
      for (const key of story.CLOSED) {
        const uah = heldOn(key, date);
        if (uah > 0) transfer(date, key, 'czCurrent', uah, round(uah * rateOf('UAH', 'CZK', date) * 0.985));
      }
    }
    for (const trip of [story.HOLIDAY, story.TRIP]) {
      if (trip.month !== month) continue;
      const atmDate = dateOf(month, trip.days[0]);
      const czk = round(trip.atm * rateOf('EUR', 'CZK', atmDate) * 1.015);
      add({
        account: 'czCurrent',
        date: atmDate,
        amount: -czk,
        description: 'ATM withdrawal',
        original: { amount: -trip.atm, currency: 'EUR' },
      });
      add({
        account: 'wallet',
        date: atmDate,
        amount: trip.atm,
        description: 'Cash from ATM',
        original: { amount: czk, currency: 'CZK' },
      });
      for (const day of trip.days) {
        const place = pick(trip.cash);
        add({ account: 'wallet', date: dateOf(month, day), amount: -between(6, 48), description: place });
      }
    }
    for (const card of story.HOLIDAY.card) {
      if (story.HOLIDAY.month !== month) continue;
      const date = dateOf(month, card.day);
      add({
        account: 'czCurrent',
        date,
        amount: -card.eur * rateOf('EUR', 'CZK', date) * 1.02,
        description: card.description,
        counterparty: card.description,
        original: { amount: -card.eur, currency: 'EUR' },
      });
    }
    if (month === story.PHONE_LOAN.month) {
      const date = dateOf(month, story.PHONE_LOAN.day);
      const { lender, amount, shop } = story.PHONE_LOAN;
      add({ account: 'czCurrent', date, amount, description: `${lender} loan`, counterparty: lender });
      add({ account: 'czCurrent', date, amount: -amount, description: shop, counterparty: shop });
    }
    if (month > story.PHONE_LOAN.month && month <= story.PHONE_LOAN.month + story.PHONE_LOAN.parts) {
      const { lender, amount, parts } = story.PHONE_LOAN;
      add({
        account: 'czCurrent',
        date: dateOf(month, 8),
        amount: -amount / parts,
        description: 'Loan repayment',
        counterparty: lender,
      });
    }
    if (month === story.FRIEND_LOAN.month) {
      const { friend, amount } = story.FRIEND_LOAN;
      add({
        account: 'czCurrent',
        date: dateOf(month, story.FRIEND_LOAN.day),
        amount: -amount,
        description: `Loan to ${friend}`,
        counterparty: friend,
      });
    }
    for (const part of story.FRIEND_LOAN.repaid)
      if (part.month === month)
        add({
          account: 'czCurrent',
          date: dateOf(month, 20),
          amount: part.amount,
          description: 'Money back',
          counterparty: story.FRIEND_LOAN.friend,
        });
    for (const refund of story.REFUNDS) {
      if (refund.month !== month) continue;
      const base = { account: refund.account, counterparty: refund.merchant, description: refund.merchant };
      add({ ...base, date: dateOf(month, refund.day), amount: -refund.amount });
      add({
        ...base,
        date: dateOf(month, refund.refundDay),
        amount: refund.amount,
        description: `${refund.merchant} refund`,
      });
    }
    if (month === story.COURSE.month)
      add({
        account: 'czCurrent',
        date: dateOf(month, story.COURSE.day),
        amount: -story.COURSE.amount,
        description: story.COURSE.description,
        counterparty: story.COURSE.description,
      });
    if (calendarMonth === story.TAX_OFFICE.month && year >= 2)
      add({
        account: 'czCurrent',
        date: dateOf(month, story.TAX_OFFICE.day),
        amount: -story.TAX_OFFICE.amount * (year - 1),
        description: 'Tax payment',
        counterparty: story.TAX_OFFICE.description,
      });
  }
  // The last days: what no rule knows yet.
  for (const [index, description] of story.UNKNOWN.entries())
    add({
      account: current(months - 1),
      date: dayjs(yesterday)
        .subtract(index * 3, 'day')
        .format('YYYY-MM-DD'),
      amount: -between(90, 600),
      description,
      counterparty: description,
    });

  step('the story');

  // Rates and stock prices of every day of the period, before any record needs them; the stored ones are kept.
  const rateRows: string[][] = [['date', 'from_currency', 'to_currency', 'rate']];
  for (let day = 0; day < days; day++) {
    const date = first.add(day, 'day').format('YYYY-MM-DD');
    for (const from of CODES)
      for (const to of CODES)
        if (from !== to) rateRows.push([date, from, to, String(round(rateOf(from, to, date), 6))]);
  }
  services.rates.seed(rateRows);
  const priceRows: string[][] = [['date', 'stock', 'close']];
  const firstTrade = lines.find((line) => line.trade)?.date;
  for (let day = firstTrade ? dayIndex(firstTrade) : days; day < days; day++) {
    const date = first.add(day, 'day');
    if (date.day() === 0 || date.day() === 6) continue;
    const text = date.format('YYYY-MM-DD');
    for (const stock of story.STOCKS) priceRows.push([text, stock.symbol, String(priceOf(stock.symbol, text))]);
  }
  services.stockPrices.seed(priceRows);

  step('rates and stock prices');

  // The statements: one file a year of each institution, the oldest first. A file of a year, not of a month: every
  // import works the order and the proposals of the transactions out again, and the demo is generated while the app
  // waits.
  const formats = demoFormats(services, institutionIds, accountIds);
  let id = 0;
  for (let year = 0; year * 12 < months; year++) {
    const from = dateOf(year * 12, 1);
    // The statement of this year is downloaded on the day of the demo, so it runs to that day.
    const to = [dateOf(year * 12 + 11, 31), today].sort()[0];
    for (const format of formats) {
      const own = lines
        .filter((line) => format.accounts.includes(line.account) && line.date >= from && line.date <= to)
        .sort((a, b) => a.date.localeCompare(b.date));
      if (own.length === 0) continue;
      const rows = own.map((line) => format.row(line, `${format.prefix}${String(++id).padStart(6, '0')}`));
      const steps: StatementStep[] = format.steps
        .map((step) => {
          const positions = own.flatMap((line, index) => (step.takes(line) ? [index + 1] : []));
          return {
            name: step.name,
            rows: [format.header, ...positions.map((p) => rows[p - 1])],
            columns: step.columns,
            positions,
          };
        })
        .filter((step) => step.positions.length > 0);
      const imported = unwrap(
        services.transactions.importStatement(steps, {
          institution_id: format.institution,
          ...(format.account === undefined ? {} : { account_id: format.account }),
          file_name: `${format.file}-${from.slice(0, 4)}.csv`,
          format_id: format.id,
          period: { from, to },
        }),
        `statement ${format.file} ${from}`,
      );
      if (imported.failed > 0 || imported.duplicates > 0)
        throw new Error(
          `Demo: statement ${format.file} ${from}: ${JSON.stringify([...imported.failedRows, ...imported.duplicateRows].slice(0, 3))}`,
        );
    }
  }

  // The balances the banks and the broker wrote at the end of each statement, for Balance Check; the accounts left in
  // Ukraine are closed.
  for (let year = 0; year * 12 < months; year++) {
    // The statement of this year is downloaded on the day of the demo, so it runs to that day.
    const to = [dateOf(year * 12 + 11, 31), today].sort()[0];
    const from = dateOf(year * 12, 1);
    for (const account of story.ACCOUNTS) {
      if (account.institution === 'cash') continue;
      if (!lines.some((line) => line.account === account.key && line.date >= from && line.date <= to)) continue;
      const last = story.CLOSED.includes(account.key)
        ? lines
            .filter((line) => line.account === account.key && line.date <= to)
            .reduce((latest, line) => (line.date > latest ? line.date : latest), from)
        : to;
      unwrap(
        services.balances.create({
          date: last,
          account_id: accountIds.get(account.key),
          original_amount: heldOn(account.key, last),
          original_currency: account.currency,
        }),
        `balance of ${account.name}`,
      );
    }
  }
  for (const key of story.CLOSED)
    unwrap(services.accounts.update(accountIds.get(key)!, { status: 'closed' }), `closing ${key}`);

  step('statement imports');

  // What the rules proposed and the user approved, but for the last days.
  const lastApproved = dayjs(yesterday).subtract(story.PENDING_DAYS, 'day').format('YYYY-MM-DD');
  // Those of one proposal that share a match without a target, such as every Dining Out, are one approval of a
  // selection; the others, such as the repayments of a debt, are approved one by one.
  for (let pass = 0; pass < 3; pass++) {
    const pending = services.transactions
      .list({ status: ['pending'], size: 100000, sortBy: 'date', sortOrder: 'asc' })
      .items.filter((transaction) => transaction.date <= lastApproved && transaction.proposal?.label);
    const byLabel = new Map<string, number[]>();
    for (const transaction of pending) {
      const label = transaction.proposal?.label ?? '';
      byLabel.set(label, [...(byLabel.get(label) ?? []), transaction.id]);
    }
    let approved = 0;
    for (const ids of byLabel.values()) {
      const [shared] = ids.length > 1 ? services.proposals.shared(ids) : [];
      if (shared) {
        const done = services.proposals.batchApprove(ids, shared.key);
        if (done.ok) approved += done.data.approved;
        continue;
      }
      for (const transactionId of ids) {
        const proposal = services.proposals.of(transactionId);
        if (!proposal.ok || !proposal.data || proposal.data.matches.length === 0) continue;
        if (services.proposals.approve(transactionId, proposal.data.matches[0].key).ok) approved++;
      }
    }
    if (approved === 0) break;
  }
  step('approvals');
  log.info(
    `Demo generated: ${lines.length} transactions up to ${yesterday} in ${Date.now() - started} ms (${steps.join(', ')})`,
  );
}

/** A price that moves around its trend, the same for the same day. */
function wave(symbol: string, day: number): number {
  const phase = symbol.length * 1.7;
  return 1 + 0.06 * Math.sin(day / 47 + phase) + 0.03 * Math.sin(day / 11 + phase * 2);
}

/** A step of a format of the demo: the lines it takes and the columns it reads. */
type DemoStep = {
  name: string;
  columns: Record<string, string>;
  takes: (line: Line) => boolean;
  filter?: FormatStep['filters'][number];
};

/** How the statements of one institution of the demo are written and read. */
type DemoFormat = {
  id: number;
  institution: number;
  account?: number;
  accounts: AccountKey[];
  file: string;
  prefix: string;
  header: string[];
  steps: DemoStep[];
  row: (line: Line, id: string) => string[];
};

const every = () => true;

/**
 * Stores the statement format of each institution of the demo and says how its files are written.
 * @returns the formats, in the order their files are imported each month.
 */
function demoFormats(
  services: Services,
  institutions: Map<string, number>,
  accounts: Map<AccountKey, number>,
): DemoFormat[] {
  const account = (key: AccountKey) => story.ACCOUNTS.find((each) => each.key === key)!;
  const money = (value: number | undefined) => (value === undefined ? '' : value.toFixed(2));
  const bank = {
    header: [
      'Date',
      'Account',
      'Amount',
      'Currency',
      'Description',
      'Counterparty',
      'Counterparty account',
      'Original amount',
      'Original currency',
      'ID',
    ],
    steps: [
      {
        name: 'Transactions',
        takes: every,
        columns: {
          Date: 'date',
          Account: 'account_number',
          Amount: 'original_amount',
          Currency: 'original_currency',
          Description: 'bank_description',
          Counterparty: 'bank_counterparty',
          'Counterparty account': 'bank_counterparty_account',
          'Original amount': 'bank_original_amount',
          'Original currency': 'bank_original_currency',
          ID: 'bank_transaction_id',
        },
      },
    ],
    row: (line: Line, id: string) => [
      line.date,
      account(line.account).number ?? '',
      money(line.amount),
      account(line.account).currency,
      line.description,
      line.counterparty ?? '',
      line.counterpartyAccount ?? '',
      money(line.original?.amount),
      line.original?.currency ?? '',
      id,
    ],
  };
  const isTrade = (line: Line) => line.trade !== undefined;
  const broker: { header: string[]; steps: DemoStep[]; row: DemoFormat['row'] } = {
    header: [
      'Date',
      'Type',
      'Description',
      'Symbol',
      'Quantity',
      'Price',
      'Amount',
      'Currency',
      'Commission',
      'Counterparty account',
      'Original amount',
      'Original currency',
      'ID',
    ],
    steps: [
      {
        name: 'Trades',
        takes: isTrade,
        filter: { column: 'Type', condition: 'one-of', values: ['Trade'] },
        columns: {
          Date: 'date',
          Description: 'bank_description',
          Symbol: 'bank_asset',
          Quantity: 'bank_quantity',
          Price: 'bank_price',
          Amount: 'original_amount',
          Currency: 'original_currency',
          Commission: 'bank_commission_amount',
          ID: 'bank_transaction_id',
        },
      },
      {
        name: 'Cash',
        takes: (line: Line) => !isTrade(line),
        filter: { column: 'Type', condition: 'not-one-of', values: ['Trade'] },
        columns: {
          Date: 'date',
          Description: 'bank_description',
          Symbol: 'bank_asset',
          Amount: 'original_amount',
          Currency: 'original_currency',
          'Counterparty account': 'bank_counterparty_account',
          'Original amount': 'bank_original_amount',
          'Original currency': 'bank_original_currency',
          ID: 'bank_transaction_id',
        },
      },
    ],
    row: (line: Line, id: string) => [
      line.date,
      line.trade ? 'Trade' : line.asset ? 'Corporate action' : 'Cash',
      line.description,
      line.trade?.symbol ?? line.asset ?? '',
      line.trade ? String(line.trade.quantity) : '',
      line.trade ? line.trade.price.toFixed(2) : '',
      money(line.amount),
      'USD',
      line.trade ? `${line.trade.commission.toFixed(2)} USD` : '',
      line.counterpartyAccount ?? '',
      money(line.original?.amount),
      line.original?.currency ?? '',
      id,
    ],
  };
  const cash = {
    header: ['Date', 'Amount', 'Description', 'Original amount', 'Original currency'],
    steps: [
      {
        name: 'Wallet',
        takes: every,
        columns: {
          Date: 'date',
          Amount: 'original_amount',
          Description: 'bank_description',
          'Original amount': 'bank_original_amount',
          'Original currency': 'bank_original_currency',
        },
      },
    ],
    row: (line: Line) => [
      line.date,
      money(line.amount),
      line.description,
      money(line.original?.amount),
      line.original?.currency ?? '',
    ],
  };
  type Spec = Omit<DemoFormat, 'id' | 'institution' | 'account'> & { name: string; key: string; own?: AccountKey };
  const specs: Spec[] = [
    {
      name: 'Demo Bank UA CSV',
      key: 'ua',
      accounts: ['uaCard', 'uaSavings'] as AccountKey[],
      file: 'demo-bank-ua',
      prefix: 'UA',
      ...bank,
    },
    {
      name: 'Demo Bank CZ CSV',
      key: 'cz',
      accounts: ['czCurrent', 'czSavings'] as AccountKey[],
      file: 'demo-bank-cz',
      prefix: 'CZ',
      ...bank,
    },
    {
      name: 'Demo Broker activity',
      key: 'broker',
      accounts: ['brokerage'] as AccountKey[],
      file: 'demo-broker',
      prefix: 'DB',
      own: 'brokerage',
      ...broker,
    },
    {
      name: 'Cash wallet',
      key: 'cash',
      accounts: ['wallet'] as AccountKey[],
      file: 'cash-wallet',
      prefix: '',
      own: 'wallet',
      ...cash,
    },
  ];
  return specs.map((spec) => {
    const institution = institutions.get(spec.key)!;
    const own = spec.own === undefined ? undefined : accounts.get(spec.own);
    const stored = unwrap(
      services.statementFormats.create({
        name: spec.name,
        institution_id: institution,
        ...(own === undefined ? {} : { account: String(own) }),
        header: spec.header,
        steps: spec.steps.map((step) => ({
          name: step.name,
          filters: step.filter ? [step.filter] : [],
          columns: step.columns,
          fixed: {},
          sign: 'as-is' as const,
        })),
      }),
      `format ${spec.name}`,
    );
    return {
      id: stored.id,
      institution,
      account: own,
      accounts: spec.accounts,
      file: spec.file,
      prefix: spec.prefix,
      header: spec.header,
      steps: spec.steps,
      row: spec.row,
    };
  });
}
