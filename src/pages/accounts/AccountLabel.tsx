import { Fragment } from 'react';
import { Bitcoin, CreditCard } from 'lucide-react';
import type { AccountDto, InstitutionDto } from '@services';
import { classes } from '../../styles/classes';
import { accountParts } from './accounts';
import { KindIcon } from './KindIcon';

/** The mark of a card before the name of its account. */
export function CardIcon() {
  return <CreditCard role="img" aria-label="Card" className="size-4 shrink-0 text-text-muted" />;
}

/** The mark of a crypto account before its name. */
export function CryptoIcon() {
  return <Bitcoin role="img" aria-label="Crypto" className="size-4 shrink-0 text-text-muted" />;
}

/** The mark before the name of an account that is not a plain account: a card, or a crypto account. */
export function AccountTypeIcon({ type }: { type?: AccountDto['type'] }) {
  if (type === 'card') return <CardIcon />;
  return type === 'crypto' ? <CryptoIcon /> : null;
}

export type AccountLabelProps = {
  institutionName: string;
  institutionKind?: InstitutionDto['kind'];
  name: string;
  type?: AccountDto['type'];
  /** The currency of the account; none for a multi-currency account. */
  currency?: string | null;
  lastFour?: string | null;
  /**
   * In a dropdown list: the name is laid out as text in a line, so the list can cut it with "..." where it ends. A
   * table lays it out as a row that is never cut.
   */
  inline?: boolean;
  /** The parts shown: the whole name, the institution alone, or the account without its institution. */
  show?: 'all' | 'institution' | 'account';
};

/**
 * An account as a table and a dropdown list show it: the parts of `accountParts`, 8px apart, with the kind icon
 * before the institution and an icon before the name of a card or a crypto account; the currency and the number are muted
 * (user-interface.md 5.7). The texts stand on one baseline, which is the baseline of the whole name, so a text after
 * it lines up; the icons are centered on the line.
 */
export function AccountLabel({
  institutionName,
  institutionKind,
  name,
  type,
  currency,
  lastFour,
  inline = false,
  show = 'all',
}: AccountLabelProps) {
  const ofInstitution = (kind: string) => kind === 'institution';
  const parts = accountParts({ institution_name: institutionName, name, currency, last_four: lastFour }).filter(
    ({ kind }) =>
      show === 'all' || (show === 'institution' ? ofInstitution(kind) : !ofInstitution(kind) && kind !== 'hyphen'),
  );
  const icon = inline ? 'mr-2 inline-flex align-middle' : 'inline-flex self-center';
  return (
    <span className={inline ? undefined : 'inline-flex items-baseline gap-x-2'}>
      {parts.map(({ kind, text }, index) => (
        <Fragment key={kind}>
          {/* As text, the parts have a space between them, so the name reads the same when copied or in a tooltip. */}
          {inline && index > 0 && ' '}
          <span
            className={classes(
              'whitespace-nowrap',
              // A space and 4px make the 8px a table puts between the parts.
              inline ? index > 0 && 'ml-1' : 'inline-flex items-baseline gap-2',
            )}
          >
            {kind === 'institution' && institutionKind && (
              <span className={icon}>
                <KindIcon kind={institutionKind} />
              </span>
            )}
            {kind === 'name' && (type === 'card' || type === 'crypto') && (
              <span className={icon}>
                <AccountTypeIcon type={type} />
              </span>
            )}
            <span
              aria-hidden={kind === 'hyphen' || undefined}
              className={kind === 'currency' || kind === 'number' ? 'text-text-muted' : undefined}
            >
              {text}
            </span>
          </span>
        </Fragment>
      ))}
    </span>
  );
}
