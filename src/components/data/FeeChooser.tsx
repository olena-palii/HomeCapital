import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Button,
  Checkbox,
  CutText,
  Dialog,
  DialogBody,
  DialogFooter,
  FieldLabelHidden,
  MessageBox,
  TextInput,
  ToggleGroup,
} from '../base';
import type { SelectOption } from '../base';
import { formatAmount, formatDate } from '../../format/formatters';
import { classes } from '../../styles/classes';
import { PINNED } from './pinned';
import { useSave } from './useSave';

/** How long after the last keystroke a chooser asks for what was typed, in ms; as the search of a table. */
const SEARCH_DELAY = 300;

/**
 * The text of a search field that is sent 300 ms after the last keystroke, at once when cleared.
 * @param onSearch - called with the text to look for.
 * @returns the text as typed, and what the field calls on every change.
 */
function useDelayedSearch(onSearch: (text: string) => void): [string, (text: string) => void] {
  const [text, setText] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const type = (next: string) => {
    setText(next);
    clearTimeout(timer.current);
    if (next === '') onSearch('');
    else timer.current = setTimeout(() => onSearch(next), SEARCH_DELAY);
  };
  return [text, type];
}

/** A stored commission or tax the chooser offers. */
export type FeeChoice = {
  id: number;
  /** `YYYY-MM-DD`. */
  date: string;
  /** In its own currency. */
  amount: number;
  currency: string;
  /** The type as its page names it. */
  type: string | null;
  description: string | null;
};

export type FeeCardProps = {
  fee: FeeChoice;
  /** What stands before the fee: the checkbox of a chooser. */
  leading?: ReactNode;
  /** What stands under the date, such as "This commission". */
  note?: string;
  /** Makes the whole card a control: a click anywhere on it. */
  onClick?: () => void;
};

/**
 * A commission or a tax as a card: its amount with its currency and its type, its date on the right, and its
 * description under them.
 */
export function FeeCard({ fee, leading, note, onClick }: FeeCardProps) {
  return (
    <li
      onClick={onClick}
      className={classes(
        'grid items-center gap-x-3 gap-y-1 rounded-md border border-border bg-surface-muted px-3 py-2',
        // A card without a checkbox has no column for one, so its text starts at its edge.
        leading ? 'grid-cols-[auto_minmax(0,1fr)_auto]' : 'grid-cols-[minmax(0,1fr)_auto]',
        onClick && 'cursor-pointer hover:border-border-strong',
      )}
    >
      {leading && <span className="flex">{leading}</span>}
      <span className="flex min-w-0 items-baseline gap-2">
        <span className="font-numeric font-semibold whitespace-nowrap text-heading">
          {formatAmount(fee.amount)} {fee.currency}
        </span>
        {fee.type && <span className="font-label truncate text-text-muted">{fee.type}</span>}
      </span>
      <span className="flex flex-col items-end">
        <span className="font-numeric font-caption whitespace-nowrap text-text-muted">{formatDate(fee.date)}</span>
        {note && <span className="font-caption whitespace-nowrap text-text-muted">{note}</span>}
      </span>
      {fee.description && (
        <p
          className={classes(
            'font-caption col-span-2 break-words text-text-muted',
            leading ? 'col-start-2' : undefined,
          )}
        >
          {fee.description}
        </p>
      )}
    </li>
  );
}

export type FeeChooserProps = {
  /** "Add Commission" or "Add Tax". */
  title: string;
  /** Under the title: which fees the list has. */
  hint: string;
  /** Shown when the list is empty: "No matching commissions". */
  emptyText: string;
  /** The fees to choose from, in order; `undefined` while they load. */
  choices?: FeeChoice[];
  /** Asks for the fees a text finds; an empty text for the fees of the record. */
  onSearch: (text: string) => void;
  /** Adds the ticked fees; resolves to an error message, or `null` when done, and the caller closes the dialog. */
  onAdd: (ids: number[]) => Promise<string | null>;
  onClose: () => void;
};

/**
 * The chooser of the stored commissions or taxes to add to a record
 * ([user-interface.md 4.1](../../../docs/design/user-interface.md#fees)): a search, a card per fee with a checkbox,
 * ticked by a click anywhere on the card, and Add, which takes every ticked one.
 */
export function FeeChooser({ title, hint, emptyText, choices, onSearch, onAdd, onClose }: FeeChooserProps) {
  const [search, type] = useDelayedSearch(onSearch);
  const [picked, setPicked] = useState<number[]>([]);
  // A fee that left the list with a new search is no longer picked.
  const ids = picked.filter((id) => choices?.some((choice) => choice.id === id));
  const { saving, message, save } = useSave(async () => {
    const error = await onAdd(ids);
    return error === null ? null : { fields: {}, message: error };
  });
  return (
    <Dialog title={title} onClose={onClose} busy={saving}>
      <DialogBody>
        <div className="flex flex-col gap-4">
          {message && <MessageBox kind="error">{message}</MessageBox>}
          <p className="font-body text-text-muted">{hint}</p>
          <TextInput
            label="Search"
            placeholder="Search by date, amount, type, or description..."
            value={search}
            onChange={type}
            disabled={saving}
          />
          {choices?.length === 0 && <p className="text-text-faint">{emptyText}</p>}
          {choices && choices.length > 0 && (
            <ul aria-label="Matching fees" className="flex flex-col gap-2">
              {choices.map((choice) => {
                const name = `${formatDate(choice.date)} ${formatAmount(choice.amount)} ${choice.currency}`;
                const ticked = ids.includes(choice.id);
                const tick = (checked: boolean) =>
                  setPicked(checked ? [...ids, choice.id] : ids.filter((id) => id !== choice.id));
                return (
                  // The whole card ticks its fee, so the checkbox need not be aimed at.
                  <FeeCard
                    key={choice.id}
                    fee={choice}
                    onClick={() => !saving && tick(!ticked)}
                    leading={
                      // A click on the checkbox is its own: the card does not toggle it back.
                      <span className="flex" onClick={(event) => event.stopPropagation()}>
                        <Checkbox aria-label={name} checked={ticked} onChange={tick} disabled={saving} />
                      </span>
                    }
                  />
                );
              })}
            </ul>
          )}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" onClick={() => void save()} disabled={saving || ids.length === 0}>
          {saving ? 'Saving...' : 'Add'}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

/** A record the chooser of a fee offers. */
export type RecordChoice = {
  id: number;
  /** What names the record: the category of an income, the accounts of a transfer. */
  label: string;
  /** One for an income, an investment, and a dividend; one per side of a transfer, sent first. */
  parts: { date: string; amount: number; currency: string }[];
  /** Shown whole under the values, when the record has one. */
  description?: string | null;
};

export type RecordCardProps = {
  record: RecordChoice;
  /** Above the name, where the table is not told otherwise: "Transfer". */
  caption?: string;
  /** What stands at the right of the amount: a button. */
  action?: ReactNode;
  /**
   * What stands in the top right corner in place of the date: the button that unlinks the record. The date then
   * stands at the right of the amount.
   */
  corner?: ReactNode;
};

/**
 * A record another record is linked to, as a card of Link Transfer: its name with its date on the right, its amount
 * with what the caller puts at the right, and under them its description, whole, when it has one. A record of
 * several parts, such as a transfer with both sides, has a line per part: its amount, then its date. With `corner`
 * the top right corner is the caller's, and the date stands at the right of the amount.
 */
export function RecordCard({ record, caption, action, corner }: RecordCardProps) {
  const [only, ...others] = record.parts;
  const single = others.length === 0 ? only : undefined;
  const amountOf = (part: RecordChoice['parts'][number]) => `${formatAmount(part.amount)} ${part.currency}`;
  /** The date of a record of one part; a record of several has the dates after their amounts. */
  const date = (
    <span className="font-numeric font-caption justify-self-end whitespace-nowrap text-text-muted">
      {single && formatDate(single.date)}
    </span>
  );
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-md border border-border bg-surface-muted px-3 py-2">
      {/* 4px between the table of the record and its name. */}
      <span className="flex min-w-0 flex-col gap-1">
        {caption && <span className="font-caption text-text-muted">{caption}</span>}
        <CutText className="font-label text-heading">{record.label}</CutText>
      </span>
      {/* In the corner whatever the height of the name beside it, which has the table of the record above it. */}
      {corner ? <span className="flex self-start justify-self-end">{corner}</span> : date}
      <span className="flex min-w-0 flex-col gap-1">
        {single ? (
          <span className="font-numeric font-semibold whitespace-nowrap text-heading">{amountOf(single)}</span>
        ) : (
          record.parts.map((part, index) => (
            <span key={index} className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-numeric font-semibold whitespace-nowrap text-heading">{amountOf(part)}</span>
              <span className="font-numeric font-caption whitespace-nowrap text-text-muted">
                {formatDate(part.date)}
              </span>
            </span>
          ))
        )}
      </span>
      {/* As wide as its content, whatever stands above it. */}
      {corner ? date : <span className="flex justify-self-end">{action}</span>}
      {record.description && (
        <p className="font-caption col-span-2 mt-1 break-words text-text-muted">{record.description}</p>
      )}
    </li>
  );
}

export type RecordChooserProps<T extends string> = {
  /** "Link Transaction". */
  title: string;
  /** Why the chosen record was not taken; shown above the records. */
  error?: string | null;
  /** The fee the record is looked for, shown as a card above the search, with what the card says of it: "This commission". */
  fee?: FeeChoice & { caption: string };
  /** How the card above the search is named for screen readers: "This fee" by default. */
  feeLabel?: string;
  /** The tables of records, as a toggle under the search; left out when the records are of one table. */
  tables?: readonly SelectOption<T>[];
  /** The chosen table. */
  table?: T;
  onTable?: (table: T) => void;
  /** The records of the chosen table, in order; `undefined` while the first ones load. */
  choices?: RecordChoice[];
  /** The records shown are those of the table left, while those of the chosen one load: they are dimmed and not linked. */
  loading?: boolean;
  /** Asks for the records a text finds; an empty text for the records the fee may be of. */
  onSearch: (text: string) => void;
  /** Takes a record, by its Link button; the caller closes the dialog. */
  onChoose: (choice: RecordChoice) => void;
  /** While the chosen record is written: the search, the toggle, and the buttons are disabled. */
  busy?: boolean;
  onClose: () => void;
};

/**
 * The chooser of the record a commission or a tax is for, or of the record a refund gives back
 * ([user-interface.md 4.1](../../../docs/design/user-interface.md#fees)): the fee or the refund as a card, a
 * search, the tables as a toggle, which keeps the search, and a card per record with Link.
 */
export function RecordChooser<T extends string>({
  title,
  error,
  fee,
  feeLabel = 'This fee',
  tables,
  table,
  onTable,
  choices,
  loading = false,
  onSearch,
  onChoose,
  busy = false,
  onClose,
}: RecordChooserProps<T>) {
  const [search, type] = useDelayedSearch(onSearch);
  return (
    <Dialog title={title} onClose={onClose} busy={busy}>
      <DialogBody>
        <div className="flex flex-col">
          {/*
            What the record is looked for, the search, and the tables stay in place while the records scroll under
            them, in a window high enough: they cover the padding of the body above and the gap below.
          */}
          <div className={classes('flex flex-col gap-4 bg-surface pb-4', PINNED)}>
            {fee && (
              <ul aria-label={feeLabel} className="flex flex-col">
                <FeeCard fee={fee} note={fee.caption} />
              </ul>
            )}
            <TextInput label="Search" placeholder="Search records..." value={search} onChange={type} disabled={busy} />
            {/* Named for screen readers only: the buttons say what they are. */}
            {tables && table !== undefined && onTable && (
              <FieldLabelHidden value>
                <ToggleGroup
                  type="single"
                  label="Records"
                  value={table}
                  onChange={onTable}
                  // Another table is not asked for while a record is linked.
                  options={busy ? tables.map((option) => ({ ...option, disabled: true })) : tables}
                />
              </FieldLabelHidden>
            )}
          </div>
          {error && (
            <div className="pb-4">
              <MessageBox kind="error">{error}</MessageBox>
            </div>
          )}
          {choices?.length === 0 && <p className="text-text-faint">No matching records</p>}
          {choices && choices.length > 0 && (
            <ul aria-label="Matching records" className={classes('flex flex-col gap-2', loading && 'opacity-50')}>
              {choices.map((choice) => (
                <RecordCard
                  key={choice.id}
                  record={choice}
                  action={
                    <Button variant="secondary" onClick={() => onChoose(choice)} disabled={busy || loading}>
                      Link
                    </Button>
                  }
                />
              ))}
            </ul>
          )}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
