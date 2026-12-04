// Chart colors (docs/design/user-interface.md 1.1, Chart Colors). Categories are drawn in their own color from the
// backend; these are for data without a color of its own.

/** Fallback palette: one color per series or slice, in this order, starting again after the ninth. */
export const chartFallbackPalette: readonly string[] = [
  '#2563eb', // Blue
  '#dc2626', // Red
  '#16a34a', // Green
  '#ca8a04', // Mustard
  '#9333ea', // Purple
  '#0891b2', // Cyan
  '#ea580c', // Orange
  '#db2777', // Pink
  '#4f46e5', // Indigo
];

/** Series that are not categories and always have the same color. */
export const chartSeriesColors = {
  /** Donut "Other" slice. */
  other: '#8b929c',
  /** Total line in Expense History. */
  total: '#ff8c00',
  /** Mandatory and Non-mandatory series in Expense History. */
  mandatory: '#dc2626',
  nonMandatory: '#fb923c',
  /** Regular and Non-regular series in Expense History. */
  regular: '#2563eb',
  nonRegular: '#38bdf8',
  /** Subscription and Non-subscription series in Monthly Spending Timeline and Spotlight. */
  subscription: '#9333ea',
  nonSubscription: '#94a3b8',
  /** First compared year bars. */
  yearA: '#3b82f6',
  /** Second compared year bars. */
  yearB: '#10b981',
  /** Spending flexibility quadrants (Mandatory x Regular). */
  quadrantFixed: '#2563eb',
  quadrantIrregular: '#d97706',
  quadrantLifestyle: '#db2777',
  quadrantDiscretionary: '#16a34a',
  /** Active and Passive series in Incomes Report. */
  active: '#2563eb',
  passive: '#0891b2',
  /** Net Income and Expected Tax series in Incomes Report. */
  netIncome: '#16a34a',
  expectedTax: '#dc2626',
  /** Dividends row and Dividends segment in Passive Income Spotlight. */
  dividends: '#0891b2',
  /** Passive incomes segment in Passive Income Spotlight. */
  passiveIncomes: '#16a34a',
  /** Taxes and Fees series in Taxes & Fees and Cash Flow reports. */
  taxes: '#dc2626',
  fees: '#f87171',
  /** Direct and Withheld tax series in Taxes & Fees Report. */
  direct: '#94a3b8',
  withheld: '#dc2626',
  /** Cash Flow Report fixed series. */
  expenses: '#fb923c',
  invested: '#2563eb',
  liquidCash: '#10b981',
  grossIncome: '#0891b2',
  netSavings: '#16a34a',
  /** Buy and Sell bars in Monthly Investment Timeline. */
  buy: '#2563eb',
  sell: '#ea580c',
  /** Portfolio Value and Cost Basis in Investments Report. */
  costBasis: '#64748b',
  marketValue: '#2563eb',
  /** Unrealized Gain and Unrealized Loss in Investments Report. */
  unrealizedGain: '#16a34a',
  unrealizedLoss: '#dc2626',
  /** Net Dividends in Monthly Investment Timeline. */
  netDividends: '#16a34a',
  /** Trading and Service commissions in Commissions Spotlight. */
  trading: '#dc2626',
  service: '#f87171',
  /** Capital composition, timeline, and history series. */
  investments: '#2563eb',
  banks: '#16a34a',
  cash: '#fb923c',
  /** Market Gain and Market Loss in Capital Change Attribution. */
  marketGain: '#16a34a',
  marketLoss: '#dc2626',
  /** Runway without passive income and extra runway from net passive income. */
  runway: '#94a3b8',
  runwayPassive: '#16a34a',
  /** Net Worth trend line and Capital Change Attribution start/final totals. */
  netWorth: 'var(--color-ink)',
  capitalStart: '#64748b',
  capitalFinal: '#64748b',
} as const;

/** Fixed color per tax type in Taxes & Fees Report. */
export const taxTypeColors = {
  tax: '#dc2626',
  social: '#0891b2',
  military: '#ea580c',
  medical: '#16a34a',
  unknown: '#8b929c',
} as const;

/** Fixed color per fee type (commission type or hidden fee) in Taxes & Fees Report. */
export const feeTypeColors = {
  banking: '#dc2626',
  hidden_fee: '#f87171',
  atm: '#fb923c',
  broker: '#94a3b8',
  unknown: '#8b929c',
} as const;

/** Fixed colors for stock asset classes in Investments Report (user-interface.md 1.1, Chart Colors). */
export const assetClassColors = {
  equities: '#2563eb',
  bonds: '#16a34a',
  reit: '#9333ea',
  commodities: '#ca8a04',
  unknown: '#8b929c',
} as const;
