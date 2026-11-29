import { useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowDown, ArrowUpDown } from 'lucide-react';
import type { AccountChoice } from '@services';
import {
  AmountInput,
  Button,
  DateField,
  Dialog,
  DialogBody,
  DialogFooter,
  FormRow,
  FormStack,
  MessageBox,
  SearchSelect,
  TextButton,
  TextInput,
  ToggleGroup,
} from '../../components/base';
import type { SelectOption } from '../../components/base';
import { useSave } from '../../components/data';
import type { SaveErrors } from '../../components/data';
import { formatAmount, formatDate, formatQuantity, formatRate } from '../../format/formatters';
import { classes } from '../../styles/classes';
import { accountOption } from '../accounts/accountOption';
import { onCrypto, SIDE_VALUES, typeOf } from './transfers';
import type { Side, TransferType, TransferValues } from './transfers';

/** Which sides of the transfer the dialog saves. */
type SidesMode = 'both' | 'from' | 'to';

const sidesOptions: SelectOption<SidesMode>[] = [
  { value: 'both', label: 'Both sides' },
  { value: 'from', label: 'Sent only' },
  { value: 'to', label: 'Received only' },
];

/** What a side has besides its account; in Syncing the recipient has these as the sender does. */
const SYNCED = ['amount', 'currency', 'date', 'description'] as const;
type Synced = (typeof SYNCED)[number];

export type TransferDialogProps = {
  /** Whether the transfer is new or a stored one. */
  mode: 'add' | 'edit';
  /** Default values for Add, the values of the transfer for Edit; a side without an amount does not exist. */
  initial: TransferValues;
  /** Every account, in the order the fields list them; nothing while they load. */
  accounts: AccountChoice[];
  /** Every currency with its name. */
  currencies: { code: string; name: string }[];
  /** Every crypto currency with its name: what a side on a crypto account is in. */
  cryptoCurrencies: { code: string; name: string }[];
  /** The types, in the order of their buttons. */
  typeOptions: readonly SelectOption<TransferType>[];
  /** Resolves to `null` when saved; the caller then closes the dialog. */
  onSave: (values: TransferValues) => Promise<SaveErrors | null>;
  onClose: () => void;
};

/** A card of one side: its name on the left of the heading, its direction on the right. */
function SideCard({
  name,
  direction,
  dot,
  action,
  children,
}: {
  name: string;
  direction: string;
  dot: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={name} className="overflow-hidden rounded-lg border border-border bg-surface-muted">
      <div className="flex items-center justify-between gap-4 border-b border-border px-4 py-2">
        <span className="flex items-center gap-2">
          <span aria-hidden className={classes('size-2 rounded-full', dot)} />
          <span className="font-overline text-text">{name}</span>
        </span>
        <span className="flex items-center gap-3">
          <span className="font-caption text-text-muted">{direction}</span>
          {action}
        </span>
      </div>
      <div className="flex flex-col gap-4 p-4">{children}</div>
    </section>
  );
}

/**
 * Add / Edit of a transfer ([user-interface.md 5.16](../../docs/design/user-interface.md#516-transfers)): which sides
 * are known, the type, a card of what was sent and a card of what was received. What was received follows what was
 * sent until it is changed, and the type follows the accounts and the currencies. Crypto is a type chosen by hand
 * only: it has both sides, on the accounts of crypto exchanges, each with fields of its own, and a side on a crypto
 * account has a quantity of a crypto currency.
 */
export function TransferDialog({
  mode,
  initial,
  accounts,
  currencies,
  cryptoCurrencies,
  typeOptions,
  onSave,
  onClose,
}: TransferDialogProps) {
  const has = (side: Side) => initial[SIDE_VALUES[side].amount] !== '';
  const [sides, setSidesMode] = useState<SidesMode>(
    mode === 'add' || (has('from') && has('to')) ? 'both' : has('from') ? 'from' : 'to',
  );
  const [values, setValues] = useState<TransferValues>(() =>
    // A new transfer is received as it was sent.
    mode === 'add' ? { ...initial, ...received(initial) } : initial,
  );
  // In Edit the type is the stored one until an account or a currency changes.
  const [typeAuto, setTypeAuto] = useState(mode === 'add');
  // The recipient is Syncing, as the sender, or Editing, with values of its own. A stored transfer received
  // otherwise than it was sent opens in Editing.
  const [editing, setEditing] = useState(
    () =>
      initial.type === 'crypto' ||
      (mode === 'edit' &&
        has('from') &&
        has('to') &&
        SYNCED.some((key) => initial[SIDE_VALUES.to[key]] !== initial[SIDE_VALUES.from[key]])),
  );
  const [inverted, setInverted] = useState(false);

  /** The values as saved: a side that is not chosen has none. */
  const saved = (): TransferValues => {
    const out = { ...values };
    for (const side of ['from', 'to'] as const)
      if (sides !== 'both' && sides !== side) for (const key of Object.values(SIDE_VALUES[side])) out[key] = '';
    return out;
  };
  const { saving, fieldErrors, message, save, clearError } = useSave(() => onSave(saved()));

  /** The buttons of a group, which take no click while the transfer is saved. */
  const whileSaving = <V extends string>(options: readonly SelectOption<V>[]) =>
    options.map((option) => ({ ...option, disabled: saving }));

  const accountOf = (id: string) => accounts.find((account) => String(account.id) === id);
  const both = sides === 'both';
  const crypto = values.type === 'crypto';
  /** The currency a card of money starts in: the one the dialog opened with, when it is a currency of the catalog. */
  const moneyCurrency = currencies.some(({ code }) => code === initial.sent_currency) ? initial.sent_currency : '';
  const sameDay = both && values.type === 'atm';
  const receivedError = SYNCED.map((key) => fieldErrors[SIDE_VALUES.to[key]]).find((error) => error !== undefined);
  // The fields of the recipient also open for an issue of one of them.
  const open = editing || crypto || receivedError !== undefined;

  /**
   * Applies a change. With both sides, a recipient in Syncing takes what the sender has; a To account in another
   * currency than the sent one puts it in Editing, in the currency of that account. The type follows the accounts
   * and the currencies when `infer` is set, and an ATM transfer is received the day it was sent.
   * @param patch - the values that change.
   * @param options - `sync` copies the sender to the recipient and leaves Editing; `edit` enters it.
   */
  const apply = (
    patch: Partial<TransferValues>,
    options: { infer?: boolean; sync?: boolean; edit?: boolean; mode?: SidesMode } = {},
  ) => {
    let next = { ...values, ...patch };
    let auto = typeAuto;
    let nowEditing = options.sync ? false : options.edit || editing;
    if ((options.mode ?? sides) === 'both') {
      const to = accountOf(next.to_account_id);
      if (!nowEditing) next = { ...next, ...received(next) };
      if (!nowEditing && to?.currency && to.currency !== next.sent_currency) {
        nowEditing = true;
        next.received_currency = to.currency;
      }
      // Crypto is chosen by hand and stays: the accounts and the currencies say nothing about it.
      if (options.infer && next.type !== 'crypto') {
        next.type = typeOf(accountOf(next.from_account_id), to, next.sent_currency, next.received_currency);
        auto = true;
      }
      if (next.type === 'atm') next.received_date = next.sent_date;
    }
    setValues(next);
    setTypeAuto(auto);
    setEditing(nowEditing);
    for (const key of Object.keys(patch)) clearError(key);
  };

  /** The values of a side as the other side has them, in the currency of its own account when that has one. */
  const asOther = (side: Side): Partial<TransferValues> => {
    const other = side === 'from' ? 'to' : 'from';
    const copied = SYNCED.map((key) => [SIDE_VALUES[side][key], values[SIDE_VALUES[other][key]]]);
    const own = cardCurrency(side, values[SIDE_VALUES[side].account]);
    return { ...(Object.fromEntries(copied) as Partial<TransferValues>), ...own };
  };

  const setSides = (next: SidesMode) => {
    setSidesMode(next);
    const empty = (side: Side) => values[SIDE_VALUES[side].amount] === '';
    // A side that appears empty is as the other one.
    if (next !== 'both') {
      if (empty(next) && !empty(next === 'from' ? 'to' : 'from')) setValues({ ...values, ...asOther(next) });
      return;
    }
    if (empty('to')) return apply({}, { infer: true, sync: true, mode: next });
    if (empty('from')) return apply(asOther('from'), { infer: true, sync: true, mode: next });
    apply({}, { infer: true, mode: next });
  };

  /** The currency of an account that has one, as the currency of the card of its side. */
  const cardCurrency = (side: Side, id: string): Partial<TransferValues> => {
    const currency = accountOf(id)?.currency;
    return currency ? { [SIDE_VALUES[side].currency]: currency } : {};
  };

  /**
   * An account with a currency sets the currency of its card. A crypto account holds crypto currencies and any other
   * account money, so a card whose account changes from one to the other loses its currency.
   */
  const setAccount = (side: Side, id: string) => {
    const keys = SIDE_VALUES[side];
    const isMoney = (code: string) => currencies.some((currency) => currency.code === code);
    // The card of a crypto account starts without a crypto currency; that of an account of money in the currency
    // the dialog opened with.
    const ownKind = onCrypto(accountOf(id)) ? !isMoney(values[keys.currency]) : isMoney(values[keys.currency]);
    const reset = crypto && !ownKind ? { [keys.currency]: onCrypto(accountOf(id)) ? '' : moneyCurrency } : {};
    apply({ [keys.account]: id, ...reset, ...cardCurrency(side, id) }, { infer: true, edit: crypto });
  };

  /** Swap exchanges the two cards: the accounts, the amounts, the currencies, and the descriptions. The dates stay. */
  const swap = () => {
    const swapped = (['account', 'amount', 'currency', 'description'] as const).flatMap((key) => [
      [SIDE_VALUES.from[key], values[SIDE_VALUES.to[key]]],
      [SIDE_VALUES.to[key], values[SIDE_VALUES.from[key]]],
    ]);
    apply(Object.fromEntries(swapped) as Partial<TransferValues>, { infer: true });
  };

  /**
   * A type chosen by hand stays until an account or a currency changes, and the currencies follow it. An FX is
   * between two currencies: with both sides in one, the recipient gets the first other currency of the list. A
   * Transfer is in one currency: the recipient gets the currency of the sender. A To account with a currency of its
   * own that is not the new one is cleared, as it cannot receive it. An ATM is between an account of Cash and another
   * one: a To account of the same kind as the From account is cleared.
   */
  const setType = (type: TransferType) => {
    setTypeAuto(false);
    // Crypto has other accounts and other fields than the other types: to it and from it nothing is kept but the
    // dates and the descriptions. A crypto transfer has both sides, each with values of its own.
    if ((type === 'crypto') !== crypto) {
      const cleared = { from_account_id: '', to_account_id: '', sent_amount: '', received_amount: '' };
      const currency = type === 'crypto' ? '' : moneyCurrency;
      setValues({ ...values, type, ...cleared, sent_currency: currency, received_currency: currency });
      for (const key of Object.keys(fieldErrors)) clearError(key);
      setEditing(type === 'crypto');
      if (type === 'crypto') setSidesMode('both');
      return;
    }
    const to = accountOf(values.to_account_id);
    const same = values.sent_currency === values.received_currency;
    const other = currencies.find(({ code }) => code !== values.sent_currency)?.code;
    const exchanged = type === 'fx' && both && same && other;
    const single = type === 'transfer' && both && !same;
    // An ATM transfer is between an account of Cash and another one: two of one kind cannot make it.
    const from = accountOf(values.from_account_id);
    const isCash = (account: AccountChoice | undefined) => account?.institution_kind === 'cash';
    const sameKind = type === 'atm' && both && from && to && isCash(from) === isCash(to);
    const patch: Partial<TransferValues> = {
      ...(exchanged && { received_currency: exchanged }),
      ...(exchanged && to?.currency && { to_account_id: '' }),
      ...(single && { received_currency: values.sent_currency }),
      ...(single && to?.currency && to.currency !== values.sent_currency && { to_account_id: '' }),
      ...(sameKind && { to_account_id: '' }),
      ...(type === 'atm' && both && { received_date: values.sent_date }),
    };
    setValues({ ...values, type, ...patch });
    // A value the type changed loses its issue, as one changed by hand.
    for (const key of Object.keys(patch)) clearError(key);
    if (exchanged) setEditing(true);
  };

  /** Edit gives the recipient values of its own; Sync makes it as the sender again. */
  const toggleEditing = () => {
    if (!open) return setEditing(true);
    for (const key of SYNCED) clearError(SIDE_VALUES.to[key]);
    apply({}, { infer: true, sync: true });
  };

  const codeOptions = (list: { code: string; name: string }[]) =>
    list.map(({ code, name }) => ({ value: code, label: code, description: name }));
  const currencyOptions = codeOptions(currencies);
  const cryptoOptions = codeOptions(cryptoCurrencies);
  /** The currency of a card as its field shows it: none when the code is not one its account can have. */
  const chosenCurrency = (side: Side) => {
    const keys = SIDE_VALUES[side];
    const offered = onCrypto(accountOf(values[keys.account])) ? cryptoCurrencies : currencies;
    return offered.some(({ code }) => code === values[keys.currency]) ? values[keys.currency] : '';
  };
  // A crypto transfer is between the accounts of crypto exchanges; any other one is on no crypto account.
  const accountOptions = accounts
    .filter((account) => (crypto ? account.institution_kind === 'exchange' : !onCrypto(account)))
    .map((account) => accountOption(account));

  /** The fields of a side under its account: the amount, the currency, and the date in one row, then the description. */
  const sideFields = (side: Side) => {
    const keys = SIDE_VALUES[side];
    const name = side === 'from' ? 'Sent' : 'Received';
    // A side on a crypto account has a quantity of a crypto currency in place of an amount of money.
    const quantity = onCrypto(accountOf(values[keys.account]));
    // A value of the recipient changed by hand is its own from then on.
    const set = (key: Synced) => (value: string) =>
      apply({ [keys[key]]: value }, { infer: key === 'currency', edit: side === 'to' });
    return (
      <>
        <FormRow tracks={['minmax(4.5rem, 1fr)', '6rem', '9rem']}>
          <AmountInput
            label={quantity ? `${name} Quantity` : `${name} Amount`}
            required
            placeholder="0.00"
            value={values[keys.amount]}
            onChange={set('amount')}
            error={fieldErrors[keys.amount]}
            disabled={saving}
          />
          <SearchSelect
            label={quantity ? 'Crypto' : 'Currency'}
            required
            value={values[keys.currency] || undefined}
            onChange={set('currency')}
            error={fieldErrors[keys.currency]}
            // An account with a currency moves money in that currency only.
            disabled={saving || Boolean(accountOf(values[keys.account])?.currency)}
            options={quantity ? cryptoOptions : currencyOptions}
            placeholder="Select..."
            searchPlaceholder={quantity ? 'Search crypto...' : 'Search currency...'}
          />
          {/* What stands at the right of the label of Date is part of the field and takes no room of its own. */}
          <div className="relative">
            <DateField
              label="Date"
              required
              value={values[keys.date]}
              onChange={set('date')}
              error={fieldErrors[keys.date]}
              disabled={saving || (side === 'to' && sameDay)}
            />
            {side === 'to' && sameDay && (
              <span className="font-caption absolute top-0 right-0 text-text-muted">Same day</span>
            )}
          </div>
        </FormRow>
        <TextInput
          label="Description"
          placeholder="Enter description..."
          value={values[keys.description]}
          onChange={set('description')}
          error={fieldErrors[keys.description]}
          disabled={saving}
        />
      </>
    );
  };

  const account = (side: Side) => (
    <SearchSelect
      label="Account"
      required
      value={values[SIDE_VALUES[side].account] || undefined}
      onChange={(id) => setAccount(side, id)}
      error={fieldErrors[SIDE_VALUES[side].account]}
      disabled={saving}
      options={accountOptions}
      placeholder="Select account..."
      searchPlaceholder="Search account..."
    />
  );

  return (
    <Dialog title={mode === 'add' ? 'Add Transfer' : 'Edit Transfer'} onClose={onClose} busy={saving}>
      <DialogBody>
        <FormStack>
          {message && <MessageBox kind="error">{message}</MessageBox>}
          <ToggleGroup
            type="single"
            stretch
            label="Sides"
            value={sides}
            onChange={setSides}
            // A crypto transfer has both sides.
            options={whileSaving(sidesOptions).map((option) => ({
              ...option,
              disabled: option.disabled || (crypto && option.value !== 'both'),
            }))}
          />
          {/* Auto-detected stands at the right of the label of Type and takes no room of its own. */}
          <div className="relative">
            <ToggleGroup
              type="single"
              stretch
              label="Type"
              value={values.type}
              onChange={setType}
              options={whileSaving(typeOptions)}
            />
            {typeAuto && both && !crypto && (
              <span className="font-caption absolute top-0 right-0 text-text-muted">Auto-detected</span>
            )}
          </div>
          {!both && (
            <MessageBox kind="warning">
              {sides === 'from' ? 'Link the incoming transfer later.' : 'Link the outgoing transfer later.'}
            </MessageBox>
          )}
          {sides !== 'to' && (
            <SideCard name="From · Sender" direction="Outgoing" dot="bg-warning">
              {account('from')}
              {sideFields('from')}
            </SideCard>
          )}
          {both && (
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border bg-surface-muted text-text-muted">
                  <ArrowDown className="size-3.5" aria-hidden />
                </span>
                {between(
                  { ...values, sent_currency: chosenCurrency('from'), received_currency: chosenCurrency('to') },
                  { from: onCrypto(accountOf(values.from_account_id)), to: onCrypto(accountOf(values.to_account_id)) },
                  inverted,
                  () => setInverted(!inverted),
                )}
              </span>
              <Button variant="secondary" size="fit" icon={ArrowUpDown} onClick={swap} disabled={saving}>
                Swap
              </Button>
            </div>
          )}
          {sides !== 'from' && (
            <SideCard
              name="To · Recipient"
              direction="Incoming"
              dot="bg-success"
              action={
                both &&
                !crypto && (
                  <TextButton onClick={toggleEditing} disabled={saving}>
                    {open ? 'Sync' : 'Edit'}
                  </TextButton>
                )
              }
            >
              {account('to')}
              {open || !both ? (
                sideFields('to')
              ) : (
                <p className="font-body rounded-md border border-border bg-surface px-3 py-2 text-text">
                  {summary(values)}
                </p>
              )}
            </SideCard>
          )}
        </FormStack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" onClick={() => void save()} disabled={saving}>
          {saving ? 'Saving...' : 'Save'}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

/** What the recipient has in Syncing: the amount, the currency, the date, and the description of the sender. */
function received(values: TransferValues): Partial<TransferValues> {
  return Object.fromEntries(SYNCED.map((key) => [SIDE_VALUES.to[key], values[SIDE_VALUES.from[key]]]));
}

/** What the recipient gets, in one line, the amount in bold: "Received **500.00 EUR** on 2026-11-26". */
function summary(values: TransferValues): ReactNode {
  const amount = Number(values.received_amount);
  const text = `${formatAmount(Number.isNaN(amount) ? 0 : amount)} ${values.received_currency}`.trim();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(values.received_date) ? formatDate(values.received_date) : '';
  return (
    <>
      Received <strong>{text}</strong>
      {date && ` on ${date}`}
    </>
  );
}

/**
 * What stands between the two cards: the rate of two currencies, which a click turns over; the received amount less
 * the sent one, with its sign, for two amounts of one currency; else, and while a card has no amount or no currency,
 * what kind of move it is. The rate of a crypto
 * currency against money is of one unit of the crypto currency, whichever side it is on.
 * @param quantity - whether each side is a quantity of a crypto currency.
 */
function between(
  values: TransferValues,
  quantity: Record<Side, boolean>,
  inverted: boolean,
  onInvert: () => void,
): ReactNode {
  const [sent, got] = [Number(values.sent_amount), Number(values.received_amount)];
  const pill = 'font-numeric rounded-md border border-border-strong bg-surface-muted px-2 py-1 text-text';
  const amounts = sent > 0 && got > 0 && values.sent_currency !== '' && values.received_currency !== '';
  if (amounts && values.sent_currency !== values.received_currency) {
    // One unit of what was sent, or of the crypto currency that was bought with money; a click turns it over.
    const ofReceived = (quantity.to && !quantity.from) !== inverted;
    const [from, to, rate] = ofReceived
      ? [values.received_currency, values.sent_currency, sent / got]
      : [values.sent_currency, values.received_currency, got / sent];
    return (
      <button type="button" aria-label="Rate" className={classes(pill, 'cursor-pointer truncate')} onClick={onInvert}>
        {`1 ${from} = ${formatRate(rate)} ${to}`}
      </button>
    );
  }
  if (amounts && sent !== got) {
    const format = quantity.from ? formatQuantity : formatAmount;
    return (
      <span className={pill}>
        {`Diff: ${got > sent ? '+' : '-'}${format(Math.abs(got - sent))} ${values.sent_currency}`}
      </span>
    );
  }
  const kind = { atm: 'Same-day cash movement', crypto: 'Crypto transfer' }[values.type as string] ?? '1:1 transfer';
  return <span className="font-caption truncate text-text-muted">{kind}</span>;
}
