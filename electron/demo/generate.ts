import dayjs from 'dayjs';
import type { FormatStep, Result, Services, StatementStep } from '@services';
import { CASH_INSTITUTION_ID } from '@services';
import { log } from '@logger';
import * as story from './story';
import type { AccountKey } from './story';

type Line = {
  account: AccountKey;
  date: string;
  amount: number;
  description: string;
  counterparty?: string;
  counterpartyAccount?: string;
  bankOriginal?: { amount: number; currency: string };
  trade?: { symbol: string; quantity: number; price: number; commission: number };
  asset?: string;
};

const CURRENCIES = {
  USD: { usdOnFirstDay: 1, yearlyDrift: 0 },
  EUR: { usdOnFirstDay: 1.07, yearlyDrift: 0.01 },
  CZK: { usdOnFirstDay: 0.0445, yearlyDrift: 0.005 },
  UAH: { usdOnFirstDay: 0.0272, yearlyDrift: -0.035 },
} as const;
type Currency = keyof typeof CURRENCIES;
const CODES = Object.keys(CURRENCIES) as Currency[];

const SEED_OF_SAME_DEMO_ON_SAME_DAY = 20230101;

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BUILT_INS_APPROVING_WHAT_THEY_ARE_SURE_OF: string[] = ['transfer', 'cash', 'refund', 'commission', 'tax'];

const MONTHS_IN_ONE_FILE_AS_EACH_IMPORT_REWORKS_ORDER = 12;

const round = (value: number, decimals = 2) => Math.round(value * 10 ** decimals) / 10 ** decimals;

function acceptedOrThrow<T>(result: Result<T>, what: string): T {
  if (!result.ok) throw new Error(`Demo: ${what}: ${result.issues.map((issue) => issue.message).join('; ')}`);
  return result.data;
}

export function generateDemo(services: Services, today: string): void {
  const started = Date.now();
  const stepTimesForLog: string[] = [];
  let stepStart = started;
  const step = (name: string) => {
    const now = Date.now();
    stepTimesForLog.push(`${name} ${now - stepStart} ms`);
    stepStart = now;
  };
  const first = dayjs(today).subtract(3, 'year').startOf('year');
  const yesterday = dayjs(today).subtract(1, 'day').format('YYYY-MM-DD');
  const months = dayjs(yesterday).diff(first, 'month') + 1;
  const rand = mulberry32(SEED_OF_SAME_DEMO_ON_SAME_DAY);
  const between = (min: number, max: number) => min + (max - min) * rand();
  const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length)];
  const dateOf = (month: number, day: number) => {
    const start = first.add(month, 'month');
    return start.date(Math.min(day, start.daysInMonth())).format('YYYY-MM-DD');
  };

  const days = dayjs(yesterday).diff(first, 'day') + 1;
  const usdWorthByDay = new Map<Currency, number[]>();
  for (const code of CODES) {
    const { usdOnFirstDay, yearlyDrift } = CURRENCIES[code];
    const walk: number[] = [];
    let value = usdOnFirstDay;
    for (let day = 0; day < days; day++) {
      walk.push(value);
      if (code !== 'USD') value *= 1 + yearlyDrift / 365 + (rand() - 0.5) * 0.006;
    }
    usdWorthByDay.set(code, walk);
  }
  const dayIndex = (date: string) => dayjs(date).diff(first, 'day');
  const rateOf = (from: Currency, to: Currency, date: string) => {
    const i = Math.min(Math.max(dayIndex(date), 0), days - 1);
    return usdWorthByDay.get(from)![i] / usdWorthByDay.get(to)![i];
  };

  const categoryIds = new Map(services.categories.choices().map((c) => [c.name, c.id]));
  const category = (name: string) => {
    const known = categoryIds.get(name);
    if (known !== undefined) return known;
    const id = acceptedOrThrow(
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
    const id = acceptedOrThrow(
      services.incomeCategories.create({
        name,
        passive: name === 'Interest',
        color: services.incomeCategories.randomColor(),
        icon: name === 'Interest' ? 'piggy-bank' : 'briefcase',
      }),
      `income category ${name}`,
    ).id;
    incomeIds.set(name, id);
    return id;
  };

  const institutionIds = new Map<string, number>([['cash', CASH_INSTITUTION_ID]]);
  for (const institution of story.INSTITUTIONS) {
    if (!('name' in institution)) continue;
    const { key, ...values } = institution;
    institutionIds.set(key, acceptedOrThrow(services.institutions.create(values), `institution ${values.name}`).id);
  }
  const accounts = new Map(story.ACCOUNTS.map((account) => [account.key, account]));
  const accountIds = new Map<AccountKey, number>();
  for (const account of story.ACCOUNTS) {
    const startBalanceDate = first.add(account.firstStatementMonth, 'month').format('YYYY-MM-DD');
    const created = services.accounts.create({
      institution_id: institutionIds.get(account.institution),
      name: account.name,
      currency: account.currency,
      ...(account.number === undefined ? {} : { account_number: account.number }),
      ...(account.startBalance === undefined
        ? {}
        : { start_balances: [{ currency: account.currency, amount: account.startBalance, date: startBalanceDate }] }),
    });
    accountIds.set(account.key, acceptedOrThrow(created, `account ${account.name}`).id);
  }
  const currencyOf = (key: AccountKey) => accounts.get(key)!.currency as Currency;
  const numberOf = (key: AccountKey) => accounts.get(key)!.number;

  for (const rule of story.demoRules({ category, income }))
    acceptedOrThrow(services.rules.create(rule), `rule ${rule.name}`);
  for (const builtIn of services.rules.list({ kind: ['builtin'], size: 100 }).items)
    if (BUILT_INS_APPROVING_WHAT_THEY_ARE_SURE_OF.includes(builtIn.kind))
      acceptedOrThrow(services.rules.update(builtIn.id, { auto_approve: true }), `built-in rule ${builtIn.name}`);

  for (const stock of story.STOCKS)
    acceptedOrThrow(
      services.stocks.create({
        ticker: stock.symbol,
        asset_class: stock.assetClass,
        currency: 'USD',
        description: stock.name,
      }),
      `stock ${stock.symbol}`,
    );

  step('accounts, rules, and stocks');

  const lines: Line[] = [];
  const add = (line: Line) => {
    if (line.date <= yesterday) lines.push({ ...line, amount: round(line.amount) });
  };
  const heldAtEndOfDayAsBankWritesIt = (key: AccountKey, date: string) =>
    round(
      lines
        .filter((line) => line.account === key && line.date <= date)
        .reduce((sum, line) => sum + line.amount, accounts.get(key)!.startBalance ?? 0),
    );
  const inCzechia = (month: number) => month >= story.MOVE_MONTH;
  const current = (month: number): AccountKey => (inCzechia(month) ? 'czCurrent' : 'uaCard');
  const savings = (month: number): AccountKey => (inCzechia(month) ? 'czSavings' : 'uaSavings');
  const between_jobs = (month: number) => story.BETWEEN_JOBS_MONTHS.includes(month);
  const transfer = (date: string, from: AccountKey, to: AccountKey, sent: number, received = sent) => {
    const other = currencyOf(from) !== currencyOf(to);
    add({
      account: from,
      date,
      amount: -sent,
      description: `Transfer to ${accounts.get(to)!.name}`,
      counterpartyAccount: numberOf(to),
      ...(other && { bankOriginal: { amount: -received, currency: currencyOf(to) } }),
    });
    add({
      account: to,
      date,
      amount: received,
      description: `Transfer from ${accounts.get(from)!.name}`,
      counterpartyAccount: numberOf(from),
      ...(other && { bankOriginal: { amount: sent, currency: currencyOf(from) } }),
    });
  };
  const holdings = new Map<string, number>();
  const priceOf = (symbol: string, date: string) => {
    const stock = story.STOCKS.find((s) => s.symbol === symbol)!;
    return round(
      stock.firstDayPrice *
        (1 + stock.yearlyGrowth) ** (dayIndex(date) / 365) *
        waveAroundTrend(symbol, dayIndex(date)),
      2,
    );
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
      trade: { symbol, quantity, price, commission: story.TRADE_COMMISSION_USD },
    });
    add({
      account: 'brokerage',
      date,
      amount: -story.TRADE_COMMISSION_USD,
      description: `Commission ${symbol}`,
      asset: symbol,
    });
    holdings.set(symbol, (holdings.get(symbol) ?? 0) + quantity);
  };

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

    const saved = story.MONTHLY_SAVINGS_AFTER_SALARY.find((each) => month >= each.from && month <= each.to);
    if (dip) transfer(dateOf(month, 6), savings(month), current(month), story.DIP_WITHDRAWAL_CZK);
    else if (saved) transfer(dateOf(month, 6), current(month), savings(month), saved.amount);

    if (inCzechia(month) && month >= story.MONTHLY_INTEREST_CZK.from)
      add({
        account: 'czSavings',
        date: dateOf(month, 28),
        amount:
          story.MONTHLY_INTEREST_CZK.amount +
          story.MONTHLY_INTEREST_CZK.growth * (month - story.MONTHLY_INTEREST_CZK.from),
        description: story.MONTHLY_INTEREST_CZK.description,
      });

    for (const bill of story.BILLS) {
      if (month < bill.from || month > bill.to) continue;
      const amount =
        bill.amount + (bill.variesEitherWayBy ? between(-bill.variesEitherWayBy, bill.variesEitherWayBy) : 0);
      const date = dateOf(month, bill.day);
      const own = bill.amountInCurrencyBankConverts
        ? amount * rateOf(bill.amountInCurrencyBankConverts as Currency, currencyOf(bill.account), date) * 1.02
        : amount;
      add({
        account: bill.account,
        date,
        amount: -own,
        description: bill.description,
        counterparty: bill.description,
        ...(bill.amountInCurrencyBankConverts && {
          bankOriginal: { amount: -round(amount), currency: bill.amountInCurrencyBankConverts },
        }),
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
        amount: -(country ? story.DECEMBER_GIFTS.cz : story.DECEMBER_GIFTS.ua) * prices,
        description: story.DECEMBER_GIFTS.description,
        counterparty: story.DECEMBER_GIFTS.description,
      });

    const deposit = story.BROKER_DEPOSITS_USD.find(
      (each) => month >= each.from && month <= each.to && (month - each.from) % each.every === 0,
    );
    if (deposit) {
      const date = dateOf(month, 10);
      const from = current(month);
      const sent = round(deposit.amount * rateOf('USD', currencyOf(from), date) * 1.01);
      transfer(date, from, 'brokerage', sent, deposit.amount);
      const bonds =
        month >= story.BOND_SHARE_OF_DEPOSITS.from ? deposit.amount * story.BOND_SHARE_OF_DEPOSITS.share : 0;
      const [stocks, bondFund] = story.STOCKS;
      buy(dateOf(month, stocks.buyDay), stocks.symbol, deposit.amount - bonds - 2 * story.TRADE_COMMISSION_USD);
      if (bonds > 0) buy(dateOf(month, bondFund.buyDay), bondFund.symbol, bonds);
    }
    if (calendarMonth % 3 === 2)
      for (const stock of story.STOCKS) {
        const held = holdings.get(stock.symbol) ?? 0;
        if (held <= 0) continue;
        const date = dateOf(month, 24);
        const dividend = round(held * stock.quarterlyDividendPerShare);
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
          amount: -round(dividend * story.DIVIDEND_TAX_RATE),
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
        trade: { symbol, quantity: -quantity, price, commission: story.TRADE_COMMISSION_USD },
      });
      add({
        account: 'brokerage',
        date,
        amount: -story.TRADE_COMMISSION_USD,
        description: `Commission ${symbol}`,
        asset: symbol,
      });
      holdings.set(symbol, (holdings.get(symbol) ?? 0) - quantity);
      const usd = Math.floor(proceeds - story.TRADE_COMMISSION_USD);
      transfer(
        dateOf(month, 5),
        'brokerage',
        'czCurrent',
        usd,
        round(usd * rateOf('USD', 'CZK', dateOf(month, 5)) * 0.99),
      );
    }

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
      const date = dateOf(month, story.MOVE_TRANSFER.day);
      for (const key of story.CLOSED_AFTER_MOVE) {
        const uahLeftInUkraine = heldAtEndOfDayAsBankWritesIt(key, date);
        if (uahLeftInUkraine > 0)
          transfer(
            date,
            key,
            'czCurrent',
            uahLeftInUkraine,
            round(uahLeftInUkraine * rateOf('UAH', 'CZK', date) * 0.985),
          );
      }
    }
    for (const trip of [story.HOLIDAY_IN_ITALY, story.TRIP_TO_VIENNA]) {
      if (trip.month !== month) continue;
      const atmDate = dateOf(month, trip.days[0]);
      const czk = round(trip.atmEur * rateOf('EUR', 'CZK', atmDate) * 1.015);
      add({
        account: 'czCurrent',
        date: atmDate,
        amount: -czk,
        description: 'ATM withdrawal',
        bankOriginal: { amount: -trip.atmEur, currency: 'EUR' },
      });
      add({
        account: 'wallet',
        date: atmDate,
        amount: trip.atmEur,
        description: 'Cash from ATM',
        bankOriginal: { amount: czk, currency: 'CZK' },
      });
      for (const day of trip.days) {
        const place = pick(trip.cash);
        add({ account: 'wallet', date: dateOf(month, day), amount: -between(6, 48), description: place });
      }
    }
    for (const card of story.HOLIDAY_IN_ITALY.card) {
      if (story.HOLIDAY_IN_ITALY.month !== month) continue;
      const date = dateOf(month, card.day);
      add({
        account: 'czCurrent',
        date,
        amount: -card.eur * rateOf('EUR', 'CZK', date) * 1.02,
        description: card.description,
        counterparty: card.description,
        bankOriginal: { amount: -card.eur, currency: 'EUR' },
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
    if (calendarMonth === story.DIVIDEND_TAX_PAID_EACH_APRIL.month && year >= 2)
      add({
        account: 'czCurrent',
        date: dateOf(month, story.DIVIDEND_TAX_PAID_EACH_APRIL.day),
        amount: -story.DIVIDEND_TAX_PAID_EACH_APRIL.amount * (year - 1),
        description: 'Tax payment',
        counterparty: story.DIVIDEND_TAX_PAID_EACH_APRIL.description,
      });
  }
  for (const [index, description] of story.UNKNOWN_TO_EVERY_RULE.entries())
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

  const formats = demoFormats(services, institutionIds, accountIds);
  let id = 0;
  const statementOfYearDownloadedOnDayOfDemo = (year: number) => ({
    from: dateOf(year * MONTHS_IN_ONE_FILE_AS_EACH_IMPORT_REWORKS_ORDER, 1),
    to: [dateOf(year * MONTHS_IN_ONE_FILE_AS_EACH_IMPORT_REWORKS_ORDER + 11, 31), today].sort()[0],
  });
  for (let year = 0; year * MONTHS_IN_ONE_FILE_AS_EACH_IMPORT_REWORKS_ORDER < months; year++) {
    const { from, to } = statementOfYearDownloadedOnDayOfDemo(year);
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
      const imported = acceptedOrThrow(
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

  for (let year = 0; year * MONTHS_IN_ONE_FILE_AS_EACH_IMPORT_REWORKS_ORDER < months; year++) {
    const { from, to } = statementOfYearDownloadedOnDayOfDemo(year);
    for (const account of story.ACCOUNTS) {
      if (account.institution === 'cash') continue;
      if (!lines.some((line) => line.account === account.key && line.date >= from && line.date <= to)) continue;
      const last = story.CLOSED_AFTER_MOVE.includes(account.key)
        ? lines
            .filter((line) => line.account === account.key && line.date <= to)
            .reduce((latest, line) => (line.date > latest ? line.date : latest), from)
        : to;
      acceptedOrThrow(
        services.balances.create({
          date: last,
          account_id: accountIds.get(account.key),
          original_amount: heldAtEndOfDayAsBankWritesIt(account.key, last),
          original_currency: account.currency,
        }),
        `balance of ${account.name}`,
      );
    }
  }
  for (const key of story.CLOSED_AFTER_MOVE)
    acceptedOrThrow(services.accounts.update(accountIds.get(key)!, { status: 'closed' }), `closing ${key}`);

  step('statement imports');

  const lastApprovedDay = dayjs(yesterday).subtract(story.LAST_DAYS_LEFT_PENDING, 'day').format('YYYY-MM-DD');
  for (let pass = 0; pass < 3; pass++) {
    const pending = services.transactions
      .list({ status: ['pending'], size: 100000, sortBy: 'date', sortOrder: 'asc' })
      .items.filter((transaction) => transaction.date <= lastApprovedDay && transaction.proposal?.label);
    const byLabel = new Map<string, number[]>();
    for (const transaction of pending) {
      const label = transaction.proposal?.label ?? '';
      byLabel.set(label, [...(byLabel.get(label) ?? []), transaction.id]);
    }
    let approved = 0;
    for (const ids of byLabel.values()) {
      const [sharedMatchApprovedAsOneSelection] = ids.length > 1 ? services.proposals.shared(ids) : [];
      if (sharedMatchApprovedAsOneSelection) {
        const done = services.proposals.batchApprove(ids, sharedMatchApprovedAsOneSelection.key);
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
    `Demo generated: ${lines.length} transactions up to ${yesterday} in ${Date.now() - started} ms (${stepTimesForLog.join(', ')})`,
  );
}

function waveAroundTrend(symbol: string, day: number): number {
  const phase = symbol.length * 1.7;
  return 1 + 0.06 * Math.sin(day / 47 + phase) + 0.03 * Math.sin(day / 11 + phase * 2);
}

type DemoStep = {
  name: string;
  columns: Record<string, string>;
  takes: (line: Line) => boolean;
  filter?: FormatStep['filters'][number];
};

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
      money(line.bankOriginal?.amount),
      line.bankOriginal?.currency ?? '',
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
      money(line.bankOriginal?.amount),
      line.bankOriginal?.currency ?? '',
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
      money(line.bankOriginal?.amount),
      line.bankOriginal?.currency ?? '',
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
    const stored = acceptedOrThrow(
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
