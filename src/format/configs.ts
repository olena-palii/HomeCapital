/** How values are shown to the user (docs/design/user-interface.md 1.4). The only place display formats are set. */
export const formatConfigs = {
  /** Day.js pattern. */
  date: 'YYYY-MM-DD',
  decimalSeparator: '.',
  groupSeparator: ',',
  amountDecimals: 2,
  percentDecimals: 1,
  /** Characters of a long text shown in a table before it is cut with "...". */
  cutLength: 30,
} as const;
