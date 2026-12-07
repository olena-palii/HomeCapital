/** The numbers of an account; none for an account without them. */
export type AccountNumbers = { account_number?: string | null; iban?: string | null };

/**
 * The number an account is shown by, as `AccountService` names it: the account number without spaces and the part
 * after `/`, as its first 2 characters, `••••`, and its last 4; else the IBAN without spaces, as its first 4
 * characters, `••••`, and its last 4. A number of 6 characters or fewer is shown whole.
 * @returns `47••••3344`, `UA44••••0005`, or empty text.
 */
export function shownNumber({ account_number, iban }: AccountNumbers): string {
  const compact = (value: string) => value.replace(/\s/g, '');
  const [number, head] = account_number ? [compact(account_number).split('/')[0], 2] : [compact(iban ?? ''), 4];
  return number.length <= 6 ? number : `${number.slice(0, head)}••••${number.slice(-4)}`;
}
