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
import { formatAmount, formatDate, formatRate } from '../../format/formatters';
import { valuePill } from '../shared/pill';
import { classes } from '../../styles/classes';
import { accountOption } from '../accounts/accountOption';
import { SIDE_VALUES, typeOf } from './transfers';
import type { Side, TransferType, TransferValues } from './transfers';

type SidesMode = 'both' | 'from' | 'to';

const sidesOptions: SelectOption<SidesMode>[] = [
  { value: 'both', label: 'Both sides' },
  { value: 'from', label: 'Sent only' },
  { value: 'to', label: 'Received only' },
];

const holdsTextBesideLabelWithoutRoom = 'relative';

const SYNCED = ['amount', 'currency', 'date', 'description'] as const;
type Synced = (typeof SYNCED)[number];

export type TransferDialogProps = {
  mode: 'add' | 'edit';
  initial: TransferValues;
  accounts: AccountChoice[];
  currencies: { code: string; name: string }[];
  typeOptions: readonly SelectOption<TransferType>[];
  onSave: (values: TransferValues) => Promise<SaveErrors | null>;
  onClose: () => void;
  locked?: readonly string[];
  notice?: ReactNode;
};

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

export function TransferDialog({
  mode,
  initial,
  accounts,
  currencies,
  typeOptions,
  onSave,
  onClose,
  locked = [],
  notice,
}: TransferDialogProps) {
  const has = (side: Side) => initial[SIDE_VALUES[side].amount] !== '';
  const isLocked = (key: string) => locked.includes(key);
  const sideMadeOfTransaction = (['from', 'to'] as const).find((side) => isLocked(SIDE_VALUES[side].account));
  const recipientMadeOfTransactionKeepsOwnValues = sideMadeOfTransaction === 'to';
  const dropsSideMadeOfTransaction = (option: SidesMode) =>
    sideMadeOfTransaction !== undefined && option !== 'both' && option !== sideMadeOfTransaction;
  const [sides, setSidesMode] = useState<SidesMode>(
    mode === 'add' && sideMadeOfTransaction
      ? sideMadeOfTransaction
      : mode === 'add' || (has('from') && has('to'))
        ? 'both'
        : has('from')
          ? 'from'
          : 'to',
  );
  const [values, setValues] = useState<TransferValues>(() =>
    mode === 'add' ? { ...initial, ...received(initial) } : initial,
  );
  const [typeAuto, setTypeAuto] = useState(mode === 'add');
  const [editing, setEditing] = useState(
    () =>
      recipientMadeOfTransactionKeepsOwnValues ||
      (mode === 'edit' &&
        has('from') &&
        has('to') &&
        SYNCED.some((key) => initial[SIDE_VALUES.to[key]] !== initial[SIDE_VALUES.from[key]])),
  );
  const [inverted, setInverted] = useState(false);

  const saved = (): TransferValues => {
    const out = { ...values };
    for (const side of ['from', 'to'] as const)
      if (sides !== 'both' && sides !== side) for (const key of Object.values(SIDE_VALUES[side])) out[key] = '';
    return out;
  };
  const { saving, fieldErrors, message, save, clearError } = useSave(() => onSave(saved()));

  const whileSaving = <V extends string>(options: readonly SelectOption<V>[]) =>
    options.map((option) => ({ ...option, disabled: saving }));

  const accountOf = (id: string) => accounts.find((account) => String(account.id) === id);
  const both = sides === 'both';
  const sameDay = both && values.type === 'atm';
  const receivedError = SYNCED.map((key) => fieldErrors[SIDE_VALUES.to[key]]).find((error) => error !== undefined);
  const recipientFieldsOpen = editing || receivedError !== undefined;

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
      if (options.infer) {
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

  const asOther = (side: Side): Partial<TransferValues> => {
    const other = side === 'from' ? 'to' : 'from';
    const copied = SYNCED.map((key) => [SIDE_VALUES[side][key], values[SIDE_VALUES[other][key]]]);
    const own = cardCurrency(side, values[SIDE_VALUES[side].account]);
    return { ...(Object.fromEntries(copied) as Partial<TransferValues>), ...own };
  };

  const setSides = (next: SidesMode) => {
    setSidesMode(next);
    const empty = (side: Side) => values[SIDE_VALUES[side].amount] === '';
    if (next !== 'both') {
      if (empty(next) && !empty(next === 'from' ? 'to' : 'from')) setValues({ ...values, ...asOther(next) });
      return;
    }
    if (empty('to')) return apply({}, { infer: true, sync: true, mode: next });
    if (empty('from')) return apply(asOther('from'), { infer: true, sync: true, mode: next });
    apply({}, { infer: true, mode: next });
  };

  const cardCurrency = (side: Side, id: string): Partial<TransferValues> => {
    const currency = accountOf(id)?.currency;
    return currency ? { [SIDE_VALUES[side].currency]: currency } : {};
  };

  const setAccount = (side: Side, id: string) =>
    apply({ [SIDE_VALUES[side].account]: id, ...cardCurrency(side, id) }, { infer: true });

  const swap = () => {
    const swapped = (['account', 'amount', 'currency', 'description'] as const).flatMap((key) => [
      [SIDE_VALUES.from[key], values[SIDE_VALUES.to[key]]],
      [SIDE_VALUES.to[key], values[SIDE_VALUES.from[key]]],
    ]);
    apply(Object.fromEntries(swapped) as Partial<TransferValues>, { infer: true });
  };

  const setType = (type: TransferType) => {
    setTypeAuto(false);
    const to = accountOf(values.to_account_id);
    const same = values.sent_currency === values.received_currency;
    const other = currencies.find(({ code }) => code !== values.sent_currency)?.code;
    const exchanged = type === 'fx' && both && same && other;
    const single = type === 'transfer' && both && !same;
    const from = accountOf(values.from_account_id);
    const isCash = (account: AccountChoice | undefined) => account?.institution_kind === 'cash';
    const twoOfOneKindCannotMakeAtm = type === 'atm' && both && from && to && isCash(from) === isCash(to);
    const patch: Partial<TransferValues> = {
      ...(exchanged && { received_currency: exchanged }),
      ...(exchanged && to?.currency && { to_account_id: '' }),
      ...(single && { received_currency: values.sent_currency }),
      ...(single && to?.currency && to.currency !== values.sent_currency && { to_account_id: '' }),
      ...(twoOfOneKindCannotMakeAtm && { to_account_id: '' }),
      ...(type === 'atm' && both && { received_date: values.sent_date }),
    };
    setValues({ ...values, type, ...patch });
    for (const key of Object.keys(patch)) clearError(key);
    if (exchanged) setEditing(true);
  };

  const toggleEditing = () => {
    if (!recipientFieldsOpen) return setEditing(true);
    for (const key of SYNCED) clearError(SIDE_VALUES.to[key]);
    apply({}, { infer: true, sync: true });
  };

  const currencyOptions = currencies.map(({ code, name }) => ({ value: code, label: code, description: name }));
  const accountOptions = accounts.map((account) => accountOption(account));

  const sideFields = (side: Side) => {
    const keys = SIDE_VALUES[side];
    const name = side === 'from' ? 'Sent' : 'Received';
    const recipientChangedByHandOwnsIt = side === 'to';
    const accountMovesOnlyItsCurrency = Boolean(accountOf(values[keys.account])?.currency);
    const set = (key: Synced) => (value: string) =>
      apply({ [keys[key]]: value }, { infer: key === 'currency', edit: recipientChangedByHandOwnsIt });
    return (
      <>
        <FormRow tracks={['minmax(4.5rem, 1fr)', '6rem', '9rem']}>
          <AmountInput
            label={`${name} Amount`}
            required
            placeholder="0.00"
            value={values[keys.amount]}
            onChange={set('amount')}
            error={fieldErrors[keys.amount]}
            disabled={saving || isLocked(keys.amount)}
          />
          <SearchSelect
            label="Currency"
            required
            value={values[keys.currency] || undefined}
            onChange={set('currency')}
            error={fieldErrors[keys.currency]}
            disabled={saving || isLocked(keys.currency) || accountMovesOnlyItsCurrency}
            options={currencyOptions}
            placeholder="Select..."
            searchPlaceholder="Search currency..."
          />
          <div className={holdsTextBesideLabelWithoutRoom}>
            <DateField
              label="Date"
              required
              value={values[keys.date]}
              onChange={set('date')}
              error={fieldErrors[keys.date]}
              disabled={saving || isLocked(keys.date) || (side === 'to' && sameDay)}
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
      disabled={saving || isLocked(SIDE_VALUES[side].account)}
      options={accountOptions}
      placeholder="Select account..."
      searchPlaceholder="Search account..."
    />
  );

  return (
    <Dialog title={mode === 'add' ? 'Add Transfer' : 'Edit Transfer'} onClose={onClose} busy={saving}>
      <DialogBody>
        <FormStack>
          {notice}
          {message && <MessageBox kind="error">{message}</MessageBox>}
          <ToggleGroup
            type="single"
            stretch
            label="Sides"
            value={sides}
            onChange={setSides}
            options={whileSaving(sidesOptions).map((option) =>
              dropsSideMadeOfTransaction(option.value) ? { ...option, disabled: true } : option,
            )}
          />
          <div className={holdsTextBesideLabelWithoutRoom}>
            <ToggleGroup
              type="single"
              stretch
              label="Type"
              value={values.type}
              onChange={setType}
              options={whileSaving(typeOptions)}
            />
            {typeAuto && both && (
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
                {between(values, inverted, () => setInverted(!inverted))}
              </span>
              <Button
                variant="secondary"
                size="fit"
                icon={ArrowUpDown}
                onClick={swap}
                disabled={saving || sideMadeOfTransaction !== undefined}
              >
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
                both && (
                  <TextButton onClick={toggleEditing} disabled={saving || recipientMadeOfTransactionKeepsOwnValues}>
                    {recipientFieldsOpen ? 'Sync' : 'Edit'}
                  </TextButton>
                )
              }
            >
              {account('to')}
              {recipientFieldsOpen || !both ? (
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

function received(values: TransferValues): Partial<TransferValues> {
  return Object.fromEntries(SYNCED.map((key) => [SIDE_VALUES.to[key], values[SIDE_VALUES.from[key]]]));
}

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

function between(values: TransferValues, inverted: boolean, onInvert: () => void): ReactNode {
  const [sent, got] = [Number(values.sent_amount), Number(values.received_amount)];
  const amounts = sent > 0 && got > 0 && values.sent_currency !== '' && values.received_currency !== '';
  if (amounts && values.sent_currency !== values.received_currency) {
    const [from, to, rate] = inverted
      ? [values.received_currency, values.sent_currency, sent / got]
      : [values.sent_currency, values.received_currency, got / sent];
    return (
      <button
        type="button"
        aria-label="Rate"
        className={classes(valuePill, 'cursor-pointer truncate')}
        onClick={onInvert}
      >
        {`1 ${from} = ${formatRate(rate)} ${to}`}
      </button>
    );
  }
  if (amounts && sent !== got) {
    return (
      <span className={valuePill}>
        {`Diff: ${got > sent ? '+' : '-'}${formatAmount(Math.abs(got - sent))} ${values.sent_currency}`}
      </span>
    );
  }
  return (
    <span className="font-caption truncate text-text-muted">
      {values.type === 'atm' ? 'Same-day cash movement' : '1:1 transfer'}
    </span>
  );
}
