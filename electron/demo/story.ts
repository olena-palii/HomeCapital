import type { RuleInput } from '@services';

// The story of the demo, as data: Alex, who lived in Ukraine and moved to Czechia. Every name, number, and amount
// here is invented.

/** An institution of the demo; `cash` is the built-in Cash. */
export type DemoInstitution = { key: string; name: string; kind: 'bank' | 'broker'; code?: string } | { key: 'cash' };

export const INSTITUTIONS: DemoInstitution[] = [
  { key: 'ua', name: 'Demo Bank UA', kind: 'bank' },
  { key: 'cz', name: 'Demo Bank CZ', kind: 'bank' },
  { key: 'broker', name: 'Demo Broker', kind: 'broker', code: 'DEMOBRK' },
  { key: 'cash' },
];

/** An account of the demo, with what it held before its first transaction. */
export type DemoAccount = {
  key: AccountKey;
  institution: string;
  name: string;
  currency: string;
  number?: string;
  /** The month, counted from the first of the demo, of its first statement: its start balance is dated its first day. */
  opened: number;
  start?: number;
};

export type AccountKey = 'uaCard' | 'uaSavings' | 'czCurrent' | 'czSavings' | 'wallet' | 'brokerage';

export const ACCOUNTS: DemoAccount[] = [
  {
    key: 'uaCard',
    institution: 'ua',
    name: 'Card',
    currency: 'UAH',
    number: 'UA903052990000026001',
    opened: 0,
    start: 42000,
  },
  {
    key: 'uaSavings',
    institution: 'ua',
    name: 'Savings',
    currency: 'UAH',
    number: 'UA903052990000026002',
    opened: 0,
    start: 60000,
  },
  { key: 'czCurrent', institution: 'cz', name: 'Current', currency: 'CZK', number: 'CZ6520100000002801', opened: 14 },
  { key: 'czSavings', institution: 'cz', name: 'Savings', currency: 'CZK', number: 'CZ6520100000002802', opened: 14 },
  { key: 'wallet', institution: 'cash', name: 'Wallet', currency: 'EUR', opened: 19 },
  { key: 'brokerage', institution: 'broker', name: 'Brokerage', currency: 'USD', number: 'DB0042137', opened: 6 },
];

/** The months, counted from January 1 of the first year: in Ukraine before `MOVE`, in Czechia from it. */
export const MOVE = 14;
/** The months between jobs, in the third year. */
export const BETWEEN_JOBS = [27, 28, 29];
/** The month of the new job, with the higher salary. */
export const NEW_JOB = 36;

/** An employer and the salary it pays in a stretch of months. */
export type Job = { from: number; to: number; employer: string; account: AccountKey; salary: number; raise: number };

export const JOBS: Job[] = [
  { from: 0, to: MOVE - 1, employer: 'Demo Soft LLC', account: 'uaCard', salary: 58000, raise: 600 },
  {
    from: MOVE,
    to: BETWEEN_JOBS[0] - 1,
    employer: 'Demo Tech s.r.o.',
    account: 'czCurrent',
    salary: 66000,
    raise: 400,
  },
  {
    from: BETWEEN_JOBS[2] + 1,
    to: NEW_JOB - 1,
    employer: 'Demo Studio',
    account: 'czCurrent',
    salary: 61000,
    raise: 0,
  },
  { from: NEW_JOB, to: Infinity, employer: 'Demo Cloud a.s.', account: 'czCurrent', salary: 92000, raise: 500 },
];

/** A spending of every month: how many times, on which account, and between which amounts. */
export type Spending = {
  category: string;
  merchants: string[];
  /** Times a month in Ukraine and in Czechia. */
  times: [number, number];
  /** Amounts in UAH and in CZK. */
  ua: [number, number];
  cz: [number, number];
};

export const SPENDING: Spending[] = [
  {
    category: 'Groceries',
    merchants: ['Demo Market', 'Green Basket Demo'],
    times: [9, 9],
    ua: [280, 1450],
    cz: [240, 1600],
  },
  {
    category: 'Dining Out',
    merchants: ['Cafe Demo', 'Pizza Demo', 'Bistro Demo'],
    times: [4, 4],
    ua: [220, 950],
    cz: [190, 820],
  },
  { category: 'Transportation', merchants: ['Demo Taxi'], times: [3, 2], ua: [120, 380], cz: [160, 420] },
  { category: 'Household', merchants: ['Demo Home Store'], times: [1, 1], ua: [300, 1800], cz: [250, 1900] },
];

/** A payment of the same day every month, from its first month to its last. */
export type Bill = {
  category: string;
  description: string;
  day: number;
  from: number;
  to: number;
  account: AccountKey;
  amount: number;
  /** The amount may vary by this much either way. */
  spread?: number;
  /** A payment in another currency, which the bank converts: the amount is in that currency. */
  currency?: string;
};

export const BILLS: Bill[] = [
  {
    category: 'Bills',
    description: 'Rent Demo Flat Kyiv',
    day: 1,
    from: 0,
    to: MOVE - 1,
    account: 'uaCard',
    amount: 16000,
  },
  {
    category: 'Bills',
    description: 'Demo Energy UA',
    day: 12,
    from: 0,
    to: MOVE - 1,
    account: 'uaCard',
    amount: 1700,
    spread: 500,
  },
  { category: 'Bills', description: 'Demo Mobile UA', day: 18, from: 0, to: MOVE - 1, account: 'uaCard', amount: 250 },
  { category: 'Sport', description: 'Demo Gym Kyiv', day: 3, from: 0, to: MOVE - 1, account: 'uaCard', amount: 900 },
  {
    category: 'Transportation',
    description: 'Demo Metro Pass',
    day: 2,
    from: 0,
    to: MOVE - 1,
    account: 'uaCard',
    amount: 420,
  },
  {
    category: 'Bills',
    description: 'Rent Demo Reality',
    day: 1,
    from: MOVE,
    to: NEW_JOB - 1,
    account: 'czCurrent',
    amount: 18500,
  },
  {
    category: 'Bills',
    description: 'Rent Demo Reality',
    day: 1,
    from: NEW_JOB,
    to: Infinity,
    account: 'czCurrent',
    amount: 21000,
  },
  {
    category: 'Bills',
    description: 'Demo Energie',
    day: 14,
    from: MOVE,
    to: Infinity,
    account: 'czCurrent',
    amount: 2300,
    spread: 700,
  },
  {
    category: 'Bills',
    description: 'Demo Mobil CZ',
    day: 20,
    from: MOVE,
    to: Infinity,
    account: 'czCurrent',
    amount: 449,
  },
  {
    category: 'Sport',
    description: 'Demo Fit Praha',
    day: 4,
    from: MOVE,
    to: BETWEEN_JOBS[0] - 1,
    account: 'czCurrent',
    amount: 1190,
  },
  {
    category: 'Sport',
    description: 'Demo Fit Praha',
    day: 4,
    from: NEW_JOB,
    to: Infinity,
    account: 'czCurrent',
    amount: 1290,
  },
  {
    category: 'Transportation',
    description: 'Demo Transit Pass',
    day: 2,
    from: MOVE,
    to: Infinity,
    account: 'czCurrent',
    amount: 550,
  },
  {
    category: 'Entertainment',
    description: 'StreamFlix Demo',
    day: 15,
    from: 0,
    to: MOVE - 1,
    account: 'uaCard',
    amount: 299,
  },
  {
    category: 'Entertainment',
    description: 'StreamFlix Demo',
    day: 15,
    from: MOVE,
    to: Infinity,
    account: 'czCurrent',
    amount: 259,
  },
  {
    category: 'Software',
    description: 'CloudNotes Pro',
    day: 22,
    from: 0,
    to: MOVE - 1,
    account: 'uaCard',
    amount: 4.99,
    currency: 'USD',
  },
  {
    category: 'Software',
    description: 'CloudNotes Pro',
    day: 22,
    from: MOVE,
    to: Infinity,
    account: 'czCurrent',
    amount: 4.99,
    currency: 'USD',
  },
];

/** A spending now and then: every `every` months, from the first one. */
export type Occasional = {
  category: string;
  description: string;
  every: number;
  first: number;
  ua: number;
  cz: number;
};

export const OCCASIONAL: Occasional[] = [
  { category: 'Healthcare', description: 'Demo Pharmacy', every: 4, first: 1, ua: 640, cz: 520 },
  { category: 'Clothing', description: 'Demo Fashion', every: 3, first: 2, ua: 2600, cz: 2200 },
  { category: 'Services', description: 'Demo Haircut', every: 2, first: 0, ua: 450, cz: 490 },
  { category: 'Charity', description: 'Demo Relief Fund', every: 6, first: 3, ua: 1000, cz: 800 },
];

/** The monthly bank fee, as a commission. */
export const BANK_FEE = { description: 'Monthly account fee', ua: 45, cz: 99 };

/** What goes to the savings account of the country each month after the salary, by stretch of months. */
export const SAVINGS = [
  { from: 0, to: MOVE - 1, amount: 8000 },
  { from: MOVE, to: BETWEEN_JOBS[0] - 1, amount: 6000 },
  { from: BETWEEN_JOBS[2] + 1, to: NEW_JOB - 1, amount: 3000 },
  { from: NEW_JOB, to: Infinity, amount: 12000 },
];

/** Interest the savings in Czechia pay each month, in CZK. */
export const INTEREST = { description: 'Interest', from: MOVE + 1, amount: 60, growth: 6 };

/** Deposits to the broker, in USD: every `every` months in a stretch, from the bank account of the country. */
export const DEPOSITS = [
  { from: 6, to: MOVE - 1, every: 3, amount: 800 },
  { from: MOVE + 1, to: BETWEEN_JOBS[0] - 1, every: 3, amount: 1000 },
  { from: NEW_JOB, to: Infinity, every: 1, amount: 1200 },
];

/** The stocks bought, with their price on the first day and how much it grows a year. */
export const STOCKS = [
  {
    symbol: 'VT',
    name: 'World stock index fund',
    assetClass: 'equities' as const,
    price: 92,
    growth: 0.11,
    dividend: 0.55,
    buyDay: 12,
  },
  {
    symbol: 'BND',
    name: 'Bond index fund',
    assetClass: 'bonds' as const,
    price: 71,
    growth: 0.02,
    dividend: 0.21,
    buyDay: 13,
  },
];

/** Which share of a deposit buys the bond fund, from the month it starts. */
export const BOND_SHARE = { from: NEW_JOB, share: 0.3 };

/** The commission of a trade, in USD. */
export const TRADE_COMMISSION = 1;

/** The tax withheld of a dividend. */
export const DIVIDEND_TAX = 0.15;

/** A sale at the broker in the months between jobs, sent to the bank to live on. */
export const DIP_SALE = { month: BETWEEN_JOBS[1], symbol: 'VT', quantity: 12 };

/** What comes from savings to the current account in each month between jobs, in CZK. */
export const DIP_WITHDRAWAL = 30000;

/** The move: what it cost, in Ukraine before it and in Czechia after it. */
export const MOVE_COSTS = [
  { month: MOVE - 1, day: 10, account: 'uaCard' as AccountKey, description: 'Demo Movers', amount: 14500 },
  { month: MOVE - 1, day: 24, account: 'uaCard' as AccountKey, description: 'Demo Air Tickets', amount: 9800 },
  { month: MOVE, day: 3, account: 'czCurrent' as AccountKey, description: 'Demo Reality Deposit', amount: 37000 },
  { month: MOVE, day: 9, account: 'czCurrent' as AccountKey, description: 'Demo Furniture CZ', amount: 12400 },
];

/** The day after the move when everything left in Ukraine goes to Czechia: sent in UAH, received in CZK. */
export const MOVE_TRANSFER = { month: MOVE, day: 6 };

/** The accounts left in Ukraine: emptied by the transfer after the move, and closed. */
export const CLOSED: AccountKey[] = ['uaCard', 'uaSavings'];

/** The holiday in Italy, in the second year: cash from an ATM in EUR, and the card. */
export const HOLIDAY = {
  month: 19,
  days: [5, 6, 7, 8, 9, 10, 11, 12],
  atm: 400,
  cash: ['Trattoria Demo Roma', 'Gelateria Demo', 'Museo Demo', 'Demo Mercato'],
  card: [
    { day: 5, description: 'Hotel Demo Roma', eur: 620 },
    { day: 9, description: 'Demo Treni Italia', eur: 74 },
  ],
};

/** A trip to Vienna in the fourth year, paid in cash left from Italy and a new ATM withdrawal. */
export const TRIP = {
  month: NEW_JOB + 4,
  days: [16, 17, 18],
  atm: 200,
  cash: ['Demo Kaffeehaus Wien', 'Demo Museum Wien'],
};

/** The phone bought on a loan in the second year, repaid in parts. */
export const PHONE_LOAN = {
  month: 22,
  day: 8,
  lender: 'Demo Phone Credit',
  amount: 24000,
  parts: 12,
  shop: 'Demo Electronics',
};

/** The loan to a friend in the third year, repaid in part in the fourth. */
export const FRIEND_LOAN = {
  month: 26,
  day: 12,
  friend: 'Sam Demo',
  amount: 30000,
  repaid: [
    { month: NEW_JOB + 2, amount: 8000 },
    { month: NEW_JOB + 6, amount: 7000 },
  ],
};

/** A purchase each year that is refunded within the month. */
export const REFUNDS = [
  {
    month: 4,
    day: 9,
    refundDay: 17,
    account: 'uaCard' as AccountKey,
    merchant: 'Demo Shoes',
    category: 'Clothing',
    amount: 3200,
  },
  {
    month: 17,
    day: 11,
    refundDay: 20,
    account: 'czCurrent' as AccountKey,
    merchant: 'Demo Sport Shop',
    category: 'Sport',
    amount: 2790,
  },
  {
    month: 31,
    day: 6,
    refundDay: 14,
    account: 'czCurrent' as AccountKey,
    merchant: 'Demo Books CZ',
    category: 'Education',
    amount: 649,
  },
  {
    month: 43,
    day: 3,
    refundDay: 12,
    account: 'czCurrent' as AccountKey,
    merchant: 'Demo Gadgets',
    category: 'Electronics',
    amount: 4590,
  },
];

/** Gifts in December, in the currency of the country. */
export const GIFTS = { description: 'Demo Toys', ua: 3500, cz: 3200 };

/** A course in the fourth year. */
export const COURSE = { month: NEW_JOB + 1, day: 15, description: 'Demo Courses', amount: 4500 };

/** The tax on dividends paid each April for the year before, in CZK, from the year after the first dividends. */
export const TAX_OFFICE = { description: 'Demo Tax Office', day: 25, month: 3, amount: 1100 };

/** The transactions of the last days that no rule knows: they stay Pending without a proposal. */
export const UNKNOWN = ['Demo Bazaar', 'Demo Kiosk 24'];

/** Days of the last stretch that stay on Pending: the rules propose, the user has not approved yet. */
export const PENDING_DAYS = 21;

// The classification rules of the story.

/** The ids a rule of the demo names: the categories by their name. */
export type RuleIds = { category: (name: string) => number; income: (name: string) => number };

/** A rule of the story: Sure with auto approval unless it says otherwise, above the built-in rules. */
type StoryRule = Omit<RuleInput, 'priority'> & { priority?: number };

/** Priority of the rules of the demo: above the built-in rules, so a purchase is never taken for a transfer. */
const PRIORITY = 90;

const expense = (category: number) => [
  { action: 'create' as const, table: 'expenses' as const, category_id: category },
];

/** The descriptions of the story that are an expense of each category. */
function expensesByCategory(): Map<string, string[]> {
  const by = new Map<string, Set<string>>();
  const add = (category: string, description: string) => {
    const set = by.get(category) ?? new Set<string>();
    set.add(description);
    by.set(category, set);
  };
  for (const spending of SPENDING) for (const merchant of spending.merchants) add(spending.category, merchant);
  for (const bill of BILLS) add(bill.category, bill.description);
  for (const each of OCCASIONAL) add(each.category, each.description);
  for (const cost of MOVE_COSTS) add('Relocation', cost.description);
  for (const each of [...HOLIDAY.cash, ...HOLIDAY.card.map((c) => c.description), ...TRIP.cash]) add('Vacation', each);
  add('Gifts', GIFTS.description);
  add('Education', COURSE.description);
  add('Electronics', PHONE_LOAN.shop);
  for (const refund of REFUNDS) add(refund.category, refund.merchant);
  return new Map([...by].map(([category, set]) => [category, [...set]]));
}

/**
 * The classification rules of the demo: one per category of expenses by the descriptions of the story, the salary,
 * the interest, the trades, the dividends, the bank fee, the taxes, and the two debts. Dining Out is a Suggestion,
 * so its transactions wait for the user; the others are Sure with auto approval.
 */
export function demoRules(ids: RuleIds): StoryRule[] {
  const rules: StoryRule[] = [];
  for (const [category, descriptions] of expensesByCategory()) {
    const suggestion = category === 'Dining Out';
    rules.push({
      name: category,
      conditions: [
        { field: 'description', operator: 'is one of', values: descriptions },
        { field: 'amount', operator: 'less than', values: [0] },
      ],
      results: expense(ids.category(category)),
      level: suggestion ? 'suggestion' : 'sure',
      auto_approve: !suggestion,
    });
  }
  rules.push(
    {
      name: 'Salary',
      conditions: [{ field: 'counterparty', operator: 'is one of', values: JOBS.map((job) => job.employer) }],
      results: [{ action: 'create', table: 'incomes', income_category_id: ids.income('Salary') }],
      level: 'sure',
      auto_approve: true,
    },
    {
      name: 'Savings interest',
      conditions: [{ field: 'description', operator: 'is', values: [INTEREST.description] }],
      results: [{ action: 'create', table: 'incomes', income_category_id: ids.income('Interest') }],
      level: 'sure',
      auto_approve: true,
    },
    {
      name: 'Trades',
      conditions: [
        { field: 'asset', operator: 'is not empty', values: [] },
        { field: 'quantity', operator: 'is not empty', values: [] },
      ],
      results: [{ action: 'create', table: 'investments' }],
      level: 'sure',
      auto_approve: true,
    },
    {
      name: 'Dividends',
      conditions: [{ field: 'description', operator: 'starts with', values: ['Dividend'] }],
      results: [{ action: 'create', table: 'dividends' }],
      level: 'sure',
      auto_approve: true,
    },
    {
      name: 'Bank fee',
      conditions: [{ field: 'description', operator: 'is', values: [BANK_FEE.description] }],
      results: [{ action: 'create', table: 'commissions', commission_type: 'banking' }],
      level: 'sure',
      auto_approve: true,
    },
    {
      name: 'Tax on dividends',
      conditions: [{ field: 'counterparty', operator: 'is', values: [TAX_OFFICE.description] }],
      results: [{ action: 'create', table: 'taxes', tax_type: 'tax', tax_base: 'dividends' }],
      level: 'sure',
      auto_approve: true,
    },
    {
      name: 'Phone loan',
      conditions: [
        { field: 'counterparty', operator: 'is', values: [PHONE_LOAN.lender] },
        { field: 'amount', operator: 'greater than', values: [0] },
      ],
      results: [{ action: 'create', table: 'debts', debt_direction: 'borrowed', debt_deadline_days: 365 }],
      level: 'sure',
    },
    {
      name: 'Loan to a friend',
      conditions: [
        { field: 'counterparty', operator: 'is', values: [FRIEND_LOAN.friend] },
        { field: 'amount', operator: 'less than', values: [0] },
      ],
      results: [{ action: 'create', table: 'debts', debt_direction: 'lent' }],
      level: 'sure',
    },
  );
  return rules.map((rule) => ({ priority: PRIORITY, ...rule }));
}
