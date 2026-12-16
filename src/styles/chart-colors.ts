// Chart colors (docs/design/user-interface.md 1.1, Chart Colors). Categories are drawn in their own color from the
// backend; these are for data without a color of its own. Each is a color of index.css, which the chart colors
// chosen in Settings (chart-palettes.css) may show less saturated.

/** Fallback palette: one color per series or slice, in this order, starting again after the ninth. */
export const chartFallbackPalette: readonly string[] = [
  'var(--chart-blue)', // Blue
  'var(--chart-red)', // Red
  'var(--chart-green)', // Green
  'var(--chart-mustard)', // Mustard
  'var(--chart-purple)', // Purple
  'var(--chart-cyan)', // Cyan
  'var(--chart-orange)', // Orange
  'var(--chart-pink)', // Pink
  'var(--chart-indigo)', // Indigo
];

/** Series that are not categories and always have the same color. */
export const chartSeriesColors = {
  /** Donut "Other" slice. */
  other: 'var(--chart-gray)',
  /** Total line in Expense History. */
  total: 'var(--chart-dark-orange)',
  /** Mandatory and Non-mandatory series in Expense History. */
  mandatory: 'var(--chart-red)',
  nonMandatory: 'var(--chart-coral)',
  /** Regular and Non-regular series in Expense History. */
  regular: 'var(--chart-blue)',
  nonRegular: 'var(--chart-sky)',
  /** Subscription and Non-subscription series in Monthly Spending Timeline and Spotlight. */
  subscription: 'var(--chart-purple)',
  nonSubscription: 'var(--chart-silver)',
  /** Spending flexibility quadrants (Mandatory x Regular). */
  quadrantFixed: 'var(--chart-blue)',
  quadrantIrregular: 'var(--chart-amber)',
  quadrantLifestyle: 'var(--chart-pink)',
  quadrantDiscretionary: 'var(--chart-green)',
  /** Active and Passive series in Incomes Report. */
  active: 'var(--chart-blue)',
  passive: 'var(--chart-cyan)',
  /** Net Income and Expected Tax series in Incomes Report. */
  netIncome: 'var(--chart-green)',
  expectedTax: 'var(--chart-red)',
  /** Dividends row and Dividends segment in Passive Income Spotlight. */
  dividends: 'var(--chart-cyan)',
  /** Passive incomes segment in Passive Income Spotlight. */
  passiveIncomes: 'var(--chart-green)',
  /** Taxes and Fees series in Taxes & Fees and Cash Flow reports. */
  taxes: 'var(--chart-red)',
  fees: 'var(--chart-light-red)',
  /** Direct and Withheld tax series in Taxes & Fees Report. */
  direct: 'var(--chart-silver)',
  withheld: 'var(--chart-red)',
  /** Cash Flow Report fixed series. */
  expenses: 'var(--chart-coral)',
  invested: 'var(--chart-blue)',
  liquidCash: 'var(--chart-emerald)',
  grossIncome: 'var(--chart-cyan)',
  netSavings: 'var(--chart-green)',
  /** Buy and Sell bars in Monthly Investment Timeline. */
  buy: 'var(--chart-blue)',
  sell: 'var(--chart-orange)',
  /** Portfolio Value and Cost Basis in Investments Report. */
  costBasis: 'var(--chart-silver)',
  marketValue: 'var(--chart-blue)',
  /** Unrealized Gain and Unrealized Loss in Investments Report. */
  unrealizedGain: 'var(--chart-green)',
  unrealizedLoss: 'var(--chart-red)',
  /** Net Dividends in Monthly Investment Timeline. */
  netDividends: 'var(--chart-green)',
  /** Trading and Service commissions in Commissions Spotlight. */
  trading: 'var(--chart-red)',
  service: 'var(--chart-light-red)',
  /** Capital composition, timeline, and history series. */
  investments: 'var(--chart-blue)',
  banks: 'var(--chart-green)',
  cash: 'var(--chart-coral)',
  /** Borrowed and Lent debts in the Debts report, and the Debts row of Year Comparison. */
  borrowed: 'var(--chart-amber)',
  lent: 'var(--chart-emerald)',
  /** What is left of the debts in Debt Progress. */
  debtLeft: 'var(--chart-silver)',
  /** Market Gain and Market Loss in Capital Change Attribution. */
  marketGain: 'var(--chart-green)',
  marketLoss: 'var(--chart-red)',
  /** Runway without passive income and extra runway from net passive income. */
  runway: 'var(--chart-silver)',
  runwayPassive: 'var(--chart-green)',
  /** Net Worth trend line and Capital Change Attribution start/final totals. */
  netWorth: 'var(--color-ink)',
  capitalStart: 'var(--chart-silver)',
  capitalFinal: 'var(--chart-silver)',
} as const;

/** Fixed color per tax type in Taxes & Fees Report. */
export const taxTypeColors = {
  tax: 'var(--chart-red)',
  social: 'var(--chart-cyan)',
  military: 'var(--chart-orange)',
  medical: 'var(--chart-green)',
  unknown: 'var(--chart-gray)',
} as const;

/** Fixed color per fee type (commission type or hidden fee) in Taxes & Fees Report. */
export const feeTypeColors = {
  banking: 'var(--chart-red)',
  hidden_fee: 'var(--chart-light-red)',
  atm: 'var(--chart-coral)',
  broker: 'var(--chart-silver)',
  unknown: 'var(--chart-gray)',
} as const;

/** Fixed colors for stock asset classes in Investments Report (user-interface.md 1.1, Chart Colors). */
export const assetClassColors = {
  equities: 'var(--chart-blue)',
  bonds: 'var(--chart-green)',
  reit: 'var(--chart-purple)',
  commodities: 'var(--chart-mustard)',
  unknown: 'var(--chart-gray)',
} as const;
