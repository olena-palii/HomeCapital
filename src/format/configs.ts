/** How values are shown to the user (docs/design/user-interface.md 1.4). The only place display formats are set. */
export const formatConfigs = {
  /** Day.js pattern. */
  date: 'YYYY-MM-DD',
  /** Day.js patterns of a day of a stretch of days, without and with its year. */
  day: 'D MMM',
  dayWithYear: 'D MMM YYYY',
  /** Day.js pattern of a time, such as the time of an import. */
  dateTime: 'YYYY-MM-DD HH:mm',
  /** Day.js pattern of a time to the second, such as the time of a backup. */
  dateTimeSeconds: 'YYYY-MM-DD HH:mm:ss',
  /** Day.js pattern of a time of day to the second, such as the time of a backup just made. */
  time: 'HH:mm:ss',
  decimalSeparator: '.',
  groupSeparator: ',',
  amountDecimals: 2,
  /** Rates show up to this many decimals, without trailing zeros. */
  rateDecimals: 6,
  /** A quantity of a crypto currency shows at least `amountDecimals` and up to this many, without trailing zeros. */
  quantityDecimals: 8,
  percentDecimals: 1,
  /** Units of compact amounts (donut center, chart axes), smallest first, with the decimals shown in each. */
  compactUnits: [
    { size: 1, suffix: '', decimals: 0 },
    { size: 1e3, suffix: 'k', decimals: 1 },
    { size: 1e6, suffix: 'M', decimals: 2 },
    { size: 1e9, suffix: 'B', decimals: 2 },
  ],
  /** Characters of a long text shown in a table before it is cut with "...". */
  cutLength: 30,
} as const;
