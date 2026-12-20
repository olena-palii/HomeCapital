export type StartBalanceLine = { key: number; date: string; amount: string; currency: string };

export const isBlankLine = (line: StartBalanceLine) => line.date === '' && line.amount === '';

export function linesOf(balances: { date: string; amount: number; currency: string }[]): StartBalanceLine[] {
  return balances.map((balance, key) => ({
    key,
    date: balance.date,
    amount: String(balance.amount),
    currency: balance.currency,
  }));
}

const numberOrAsTypedForBackendToName = (amount: string) =>
  amount === '' || Number.isNaN(Number(amount)) ? amount : Number(amount);

export function startBalancesOf(lines: StartBalanceLine[], accountCurrency: string | null) {
  return lines
    .filter((line) => !isBlankLine(line))
    .map((line) => ({
      date: line.date,
      amount: numberOrAsTypedForBackendToName(line.amount),
      currency: accountCurrency ?? line.currency,
    }));
}
