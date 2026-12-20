import type { RuleInput } from '@services';

export type DemoInstitution = { key: string; name: string; kind: 'bank' | 'broker'; code?: string } | { key: 'cash' };

export const INSTITUTIONS: DemoInstitution[] = [
  { key: 'ua', name: 'Demo Bank UA', kind: 'bank' },
  { key: 'cz', name: 'Demo Bank CZ', kind: 'bank' },
  { key: 'broker', name: 'Demo Broker', kind: 'broker', code: 'DEMOBRK' },
  { key: 'cash' },
];

export type DemoAccount = {
  key: AccountKey;
  institution: string;
  name: string;
  currency: string;
  number?: string;
  firstStatementMonth: StoryMonth;
  startBalance?: number;
};

export type StoryMonth = number;

export type AccountKey = 'uaCard' | 'uaSavings' | 'czCurrent' | 'czSavings' | 'wallet' | 'brokerage';

export const ACCOUNTS: DemoAccount[] = [
  {
    key: 'uaCard',
    institution: 'ua',
    name: 'Card',
    currency: 'UAH',
    number: 'UA903052990000026001',
    firstStatementMonth: 0,
    startBalance: 42000,
  },
  {
    key: 'uaSavings',
    institution: 'ua',
    name: 'Savings',
    currency: 'UAH',
    number: 'UA903052990000026002',
    firstStatementMonth: 0,
    startBalance: 60000,
  },
  {
    key: 'czCurrent',
    institution: 'cz',
    name: 'Current',
    currency: 'CZK',
    number: 'CZ6520100000002801',
    firstStatementMonth: 14,
  },
  {
    key: 'czSavings',
    institution: 'cz',
    name: 'Savings',
    currency: 'CZK',
    number: 'CZ6520100000002802',
    firstStatementMonth: 14,
  },
  { key: 'wallet', institution: 'cash', name: 'Wallet', currency: 'EUR', firstStatementMonth: 19 },
  {
    key: 'brokerage',
    institution: 'broker',
    name: 'Brokerage',
    currency: 'USD',
    number: 'DB0042137',
    firstStatementMonth: 6,
  },
];

export const MOVE_MONTH: StoryMonth = 14;
export const BETWEEN_JOBS_MONTHS: StoryMonth[] = [27, 28, 29];
export const NEW_JOB_MONTH: StoryMonth = 36;

export type Job = { from: number; to: number; employer: string; account: AccountKey; salary: number; raise: number };

export const JOBS: Job[] = [
  { from: 0, to: MOVE_MONTH - 1, employer: 'Demo Soft LLC', account: 'uaCard', salary: 58000, raise: 600 },
  {
    from: MOVE_MONTH,
    to: BETWEEN_JOBS_MONTHS[0] - 1,
    employer: 'Demo Tech s.r.o.',
    account: 'czCurrent',
    salary: 66000,
    raise: 400,
  },
  {
    from: BETWEEN_JOBS_MONTHS[2] + 1,
    to: NEW_JOB_MONTH - 1,
    employer: 'Demo Studio',
    account: 'czCurrent',
    salary: 61000,
    raise: 0,
  },
  { from: NEW_JOB_MONTH, to: Infinity, employer: 'Demo Cloud a.s.', account: 'czCurrent', salary: 92000, raise: 500 },
];

export type Spending = {
  category: string;
  merchants: string[];
  times: [aMonthInUkraine: number, aMonthInCzechia: number];
  ua: [minUah: number, maxUah: number];
  cz: [minCzk: number, maxCzk: number];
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

export type Bill = {
  category: string;
  description: string;
  day: number;
  from: number;
  to: number;
  account: AccountKey;
  amount: number;
  variesEitherWayBy?: number;
  amountInCurrencyBankConverts?: string;
};

export const BILLS: Bill[] = [
  {
    category: 'Bills',
    description: 'Rent Demo Flat Kyiv',
    day: 1,
    from: 0,
    to: MOVE_MONTH - 1,
    account: 'uaCard',
    amount: 16000,
  },
  {
    category: 'Bills',
    description: 'Demo Energy UA',
    day: 12,
    from: 0,
    to: MOVE_MONTH - 1,
    account: 'uaCard',
    amount: 1700,
    variesEitherWayBy: 500,
  },
  {
    category: 'Bills',
    description: 'Demo Mobile UA',
    day: 18,
    from: 0,
    to: MOVE_MONTH - 1,
    account: 'uaCard',
    amount: 250,
  },
  {
    category: 'Sport',
    description: 'Demo Gym Kyiv',
    day: 3,
    from: 0,
    to: MOVE_MONTH - 1,
    account: 'uaCard',
    amount: 900,
  },
  {
    category: 'Transportation',
    description: 'Demo Metro Pass',
    day: 2,
    from: 0,
    to: MOVE_MONTH - 1,
    account: 'uaCard',
    amount: 420,
  },
  {
    category: 'Bills',
    description: 'Rent Demo Reality',
    day: 1,
    from: MOVE_MONTH,
    to: NEW_JOB_MONTH - 1,
    account: 'czCurrent',
    amount: 18500,
  },
  {
    category: 'Bills',
    description: 'Rent Demo Reality',
    day: 1,
    from: NEW_JOB_MONTH,
    to: Infinity,
    account: 'czCurrent',
    amount: 21000,
  },
  {
    category: 'Bills',
    description: 'Demo Energie',
    day: 14,
    from: MOVE_MONTH,
    to: Infinity,
    account: 'czCurrent',
    amount: 2300,
    variesEitherWayBy: 700,
  },
  {
    category: 'Bills',
    description: 'Demo Mobil CZ',
    day: 20,
    from: MOVE_MONTH,
    to: Infinity,
    account: 'czCurrent',
    amount: 449,
  },
  {
    category: 'Sport',
    description: 'Demo Fit Praha',
    day: 4,
    from: MOVE_MONTH,
    to: BETWEEN_JOBS_MONTHS[0] - 1,
    account: 'czCurrent',
    amount: 1190,
  },
  {
    category: 'Sport',
    description: 'Demo Fit Praha',
    day: 4,
    from: NEW_JOB_MONTH,
    to: Infinity,
    account: 'czCurrent',
    amount: 1290,
  },
  {
    category: 'Transportation',
    description: 'Demo Transit Pass',
    day: 2,
    from: MOVE_MONTH,
    to: Infinity,
    account: 'czCurrent',
    amount: 550,
  },
  {
    category: 'Entertainment',
    description: 'StreamFlix Demo',
    day: 15,
    from: 0,
    to: MOVE_MONTH - 1,
    account: 'uaCard',
    amount: 299,
  },
  {
    category: 'Entertainment',
    description: 'StreamFlix Demo',
    day: 15,
    from: MOVE_MONTH,
    to: Infinity,
    account: 'czCurrent',
    amount: 259,
  },
  {
    category: 'Software',
    description: 'CloudNotes Pro',
    day: 22,
    from: 0,
    to: MOVE_MONTH - 1,
    account: 'uaCard',
    amount: 4.99,
    amountInCurrencyBankConverts: 'USD',
  },
  {
    category: 'Software',
    description: 'CloudNotes Pro',
    day: 22,
    from: MOVE_MONTH,
    to: Infinity,
    account: 'czCurrent',
    amount: 4.99,
    amountInCurrencyBankConverts: 'USD',
  },
];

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

export const BANK_FEE = { description: 'Monthly account fee', ua: 45, cz: 99 };

export const MONTHLY_SAVINGS_AFTER_SALARY = [
  { from: 0, to: MOVE_MONTH - 1, amount: 8000 },
  { from: MOVE_MONTH, to: BETWEEN_JOBS_MONTHS[0] - 1, amount: 6000 },
  { from: BETWEEN_JOBS_MONTHS[2] + 1, to: NEW_JOB_MONTH - 1, amount: 3000 },
  { from: NEW_JOB_MONTH, to: Infinity, amount: 12000 },
];

export const MONTHLY_INTEREST_CZK = { description: 'Interest', from: MOVE_MONTH + 1, amount: 60, growth: 6 };

export const BROKER_DEPOSITS_USD = [
  { from: 6, to: MOVE_MONTH - 1, every: 3, amount: 800 },
  { from: MOVE_MONTH + 1, to: BETWEEN_JOBS_MONTHS[0] - 1, every: 3, amount: 1000 },
  { from: NEW_JOB_MONTH, to: Infinity, every: 1, amount: 1200 },
];

export const STOCKS = [
  {
    symbol: 'VT',
    name: 'World stock index fund',
    assetClass: 'equities' as const,
    firstDayPrice: 92,
    yearlyGrowth: 0.11,
    quarterlyDividendPerShare: 0.55,
    buyDay: 12,
  },
  {
    symbol: 'BND',
    name: 'Bond index fund',
    assetClass: 'bonds' as const,
    firstDayPrice: 71,
    yearlyGrowth: 0.02,
    quarterlyDividendPerShare: 0.21,
    buyDay: 13,
  },
];

export const BOND_SHARE_OF_DEPOSITS = { from: NEW_JOB_MONTH, share: 0.3 };

export const TRADE_COMMISSION_USD = 1;

export const DIVIDEND_TAX_RATE = 0.15;

export const DIP_SALE = { month: BETWEEN_JOBS_MONTHS[1], symbol: 'VT', quantity: 12 };

export const DIP_WITHDRAWAL_CZK = 30000;

export const MOVE_COSTS = [
  { month: MOVE_MONTH - 1, day: 10, account: 'uaCard' as AccountKey, description: 'Demo Movers', amount: 14500 },
  { month: MOVE_MONTH - 1, day: 24, account: 'uaCard' as AccountKey, description: 'Demo Air Tickets', amount: 9800 },
  { month: MOVE_MONTH, day: 3, account: 'czCurrent' as AccountKey, description: 'Demo Reality Deposit', amount: 37000 },
  { month: MOVE_MONTH, day: 9, account: 'czCurrent' as AccountKey, description: 'Demo Furniture CZ', amount: 12400 },
];

export const MOVE_TRANSFER = { month: MOVE_MONTH, day: 6 };

export const CLOSED_AFTER_MOVE: AccountKey[] = ['uaCard', 'uaSavings'];

export const HOLIDAY_IN_ITALY = {
  month: 19,
  days: [5, 6, 7, 8, 9, 10, 11, 12],
  atmEur: 400,
  cash: ['Trattoria Demo Roma', 'Gelateria Demo', 'Museo Demo', 'Demo Mercato'],
  card: [
    { day: 5, description: 'Hotel Demo Roma', eur: 620 },
    { day: 9, description: 'Demo Treni Italia', eur: 74 },
  ],
};

export const TRIP_TO_VIENNA = {
  month: NEW_JOB_MONTH + 4,
  days: [16, 17, 18],
  atmEur: 200,
  cash: ['Demo Kaffeehaus Wien', 'Demo Museum Wien'],
};

export const PHONE_LOAN = {
  month: 22,
  day: 8,
  lender: 'Demo Phone Credit',
  amount: 24000,
  parts: 12,
  shop: 'Demo Electronics',
};

export const FRIEND_LOAN = {
  month: 26,
  day: 12,
  friend: 'Sam Demo',
  amount: 30000,
  repaid: [
    { month: NEW_JOB_MONTH + 2, amount: 8000 },
    { month: NEW_JOB_MONTH + 6, amount: 7000 },
  ],
};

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

export const DECEMBER_GIFTS = { description: 'Demo Toys', ua: 3500, cz: 3200 };

export const COURSE = { month: NEW_JOB_MONTH + 1, day: 15, description: 'Demo Courses', amount: 4500 };

const APRIL_ZERO_BASED = 3;

export const DIVIDEND_TAX_PAID_EACH_APRIL = {
  description: 'Demo Tax Office',
  day: 25,
  month: APRIL_ZERO_BASED,
  amount: 1100,
};

export const UNKNOWN_TO_EVERY_RULE = ['Demo Bazaar', 'Demo Kiosk 24'];

export const LAST_DAYS_LEFT_PENDING = 21;

export type RuleIds = { category: (name: string) => number; income: (name: string) => number };

type StoryRule = Omit<RuleInput, 'priority'> & { priority?: number };

const PRIORITY_ABOVE_BUILT_IN_RULES = 90;

export const SUGGESTION_CATEGORY_WAITING_FOR_USER = 'Dining Out';

const expense = (category: number) => [
  { action: 'create' as const, table: 'expenses' as const, category_id: category },
];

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
  for (const each of [
    ...HOLIDAY_IN_ITALY.cash,
    ...HOLIDAY_IN_ITALY.card.map((c) => c.description),
    ...TRIP_TO_VIENNA.cash,
  ])
    add('Vacation', each);
  add('Gifts', DECEMBER_GIFTS.description);
  add('Education', COURSE.description);
  add('Electronics', PHONE_LOAN.shop);
  for (const refund of REFUNDS) add(refund.category, refund.merchant);
  return new Map([...by].map(([category, set]) => [category, [...set]]));
}

export function demoRules(ids: RuleIds): StoryRule[] {
  const rules: StoryRule[] = [];
  for (const [category, descriptions] of expensesByCategory()) {
    const suggestion = category === SUGGESTION_CATEGORY_WAITING_FOR_USER;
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
      conditions: [{ field: 'description', operator: 'is', values: [MONTHLY_INTEREST_CZK.description] }],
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
      conditions: [{ field: 'counterparty', operator: 'is', values: [DIVIDEND_TAX_PAID_EACH_APRIL.description] }],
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
  return rules.map((rule) => ({ priority: PRIORITY_ABOVE_BUILT_IN_RULES, ...rule }));
}
