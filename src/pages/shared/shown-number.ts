export type AccountNumbers = { account_number?: string | null; iban?: string | null };

export function shownNumber({ account_number, iban }: AccountNumbers): string {
  const compact = (value: string) => value.replace(/\s/g, '');
  const [number, head] = account_number ? [compact(account_number).split('/')[0], 2] : [compact(iban ?? ''), 4];
  return number.length <= 6 ? number : `${number.slice(0, head)}••••${number.slice(-4)}`;
}
