import { Fragment } from 'react';
import { CreditCard } from 'lucide-react';
import type { InstitutionDto } from '@services';
import { classes } from '../../styles/classes';
import { accountParts } from './accounts';
import { KindIcon } from './KindIcon';

export function CardIcon() {
  return <CreditCard role="img" aria-label="Card" className="size-4 shrink-0 text-text-muted" />;
}

const marginAfterSpaceMakingTableGap = 'ml-1';

export type AccountLabelProps = {
  institutionName: string;
  institutionKind?: InstitutionDto['kind'];
  name: string;
  currency?: string | null;
  accountNumber?: string | null;
  iban?: string | null;
  inline?: boolean;
  show?: 'all' | 'institution' | 'account';
};

export function AccountLabel({
  institutionName,
  institutionKind,
  name,
  currency,
  accountNumber,
  iban,
  inline = false,
  show = 'all',
}: AccountLabelProps) {
  const ofInstitution = (kind: string) => kind === 'institution';
  const parts = accountParts({
    institution_name: institutionName,
    name,
    currency,
    account_number: accountNumber,
    iban,
  }).filter(
    ({ kind }) =>
      show === 'all' || (show === 'institution' ? ofInstitution(kind) : !ofInstitution(kind) && kind !== 'hyphen'),
  );
  const spaceForCopiedText = (index: number) => inline && index > 0 && ' ';
  const icon = inline ? 'mr-2 inline-flex align-middle' : 'inline-flex self-center';
  return (
    <span className={inline ? undefined : 'inline-flex items-baseline gap-x-2'}>
      {parts.map(({ kind, text }, index) => (
        <Fragment key={kind}>
          {spaceForCopiedText(index)}
          <span
            className={classes(
              'whitespace-nowrap',
              inline ? index > 0 && marginAfterSpaceMakingTableGap : 'inline-flex items-baseline gap-2',
            )}
          >
            {kind === 'institution' && institutionKind && (
              <span className={icon}>
                <KindIcon kind={institutionKind} />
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
