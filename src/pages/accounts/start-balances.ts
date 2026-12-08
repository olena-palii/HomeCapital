// The rows of the block Start Balances of the account dialog, and what the backend takes of them.

/** A row of the block: the date, the amount, and the currency as the form holds them. */
export type StartBalanceLine = { key: number; date: string; amount: string; currency: string };

/** Whether a row holds nothing: such a row is not a start balance and is not sent. */
export const isBlankLine = (line: StartBalanceLine) => line.date === '' && line.amount === '';

/**
 * The start balances of a stored account as the rows of the block.
 * @param balances - the start balances, as the list of accounts gives them.
 */
export function linesOf(balances: { date: string; amount: number; currency: string }[]): StartBalanceLine[] {
  return balances.map((balance, key) => ({
    key,
    date: balance.date,
    amount: String(balance.amount),
    currency: balance.currency,
  }));
}

/**
 * The rows of the block as the backend takes them: the filled rows, each in the currency of the account when it has
 * one. An amount that is not a number goes as typed, so the backend names it.
 * @param lines - the rows of the block.
 * @param accountCurrency - the currency of the account; none for a multi-currency account.
 */
export function startBalancesOf(lines: StartBalanceLine[], accountCurrency: string | null) {
  return lines
    .filter((line) => !isBlankLine(line))
    .map((line) => ({
      date: line.date,
      amount: line.amount === '' || Number.isNaN(Number(line.amount)) ? line.amount : Number(line.amount),
      currency: accountCurrency ?? line.currency,
    }));
}
