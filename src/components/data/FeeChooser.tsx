import { useEffect, useRef, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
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

const SEARCH_DELAY_MS = 300;

function useDelayedSearch(onSearch: (text: string) => void): [string, (text: string) => void] {
  const [text, setText] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const type = (next: string) => {
    setText(next);
    clearTimeout(timer.current);
    if (next === '') onSearch('');
    else timer.current = setTimeout(() => onSearch(next), SEARCH_DELAY_MS);
  };
  return [text, type];
}

const keepClickFromTogglingBack = (event: MouseEvent) => event.stopPropagation();

export type FeeChoice = {
  id: number;
  date: string;
  amount: number;
  currency: string;
  type: string | null;
  description: string | null;
};

export type FeeCardProps = {
  fee: FeeChoice;
  leading?: ReactNode;
  note?: string;
  onClick?: () => void;
};

export function FeeCard({ fee, leading, note, onClick }: FeeCardProps) {
  return (
    <li
      onClick={onClick}
      className={classes(
        'grid items-center gap-x-3 gap-y-1 rounded-md border border-border bg-surface-muted px-3 py-2',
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
  title: string;
  hint: string;
  emptyText: string;
  choices?: FeeChoice[];
  onSearch: (text: string) => void;
  onAdd: (ids: number[]) => Promise<string | null>;
  onClose: () => void;
};

export function FeeChooser({ title, hint, emptyText, choices, onSearch, onAdd, onClose }: FeeChooserProps) {
  const [search, type] = useDelayedSearch(onSearch);
  const [picked, setPicked] = useState<number[]>([]);
  const pickedStillListed = picked.filter((id) => choices?.some((choice) => choice.id === id));
  const { saving, message, save } = useSave(async () => {
    const error = await onAdd(pickedStillListed);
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
                const ticked = pickedStillListed.includes(choice.id);
                const tick = (checked: boolean) =>
                  setPicked(
                    checked ? [...pickedStillListed, choice.id] : pickedStillListed.filter((id) => id !== choice.id),
                  );
                return (
                  <FeeCard
                    key={choice.id}
                    fee={choice}
                    onClick={() => !saving && tick(!ticked)}
                    leading={
                      <span className="flex" onClick={keepClickFromTogglingBack}>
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
        <Button
          variant="primary"
          type="submit"
          onClick={() => void save()}
          disabled={saving || pickedStillListed.length === 0}
        >
          {saving ? 'Saving...' : 'Add'}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

export type RecordChoice = {
  id: number;
  label: string;
  parts: { date: string; amount: number; currency: string }[];
  description?: string | null;
};

export type RecordCardProps = {
  record: RecordChoice;
  caption?: string;
  action?: ReactNode;
  corner?: ReactNode;
};

export function RecordCard({ record, caption, action, corner }: RecordCardProps) {
  const [only, ...others] = record.parts;
  const single = others.length === 0 ? only : undefined;
  const amountOf = (part: RecordChoice['parts'][number]) => `${formatAmount(part.amount)} ${part.currency}`;
  const dateOfSinglePart = (
    <span className="font-numeric font-caption justify-self-end whitespace-nowrap text-text-muted">
      {single && formatDate(single.date)}
    </span>
  );
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-md border border-border bg-surface-muted px-3 py-2">
      <span className="flex min-w-0 flex-col gap-1">
        {caption && <span className="font-caption text-text-muted">{caption}</span>}
        <CutText className="font-label text-heading">{record.label}</CutText>
      </span>
      {corner ? <span className="flex self-start justify-self-end">{corner}</span> : dateOfSinglePart}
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
      {corner ? dateOfSinglePart : <span className="flex justify-self-end">{action}</span>}
      {record.description && (
        <p className="font-caption col-span-2 mt-1 break-words text-text-muted">{record.description}</p>
      )}
    </li>
  );
}

export type RecordChooserProps<T extends string> = {
  title: string;
  error?: string | null;
  fee?: FeeChoice & { caption: string };
  feeLabel?: string;
  tables?: readonly SelectOption<T>[];
  table?: T;
  onTable?: (table: T) => void;
  choices?: RecordChoice[];
  loading?: boolean;
  onSearch: (text: string) => void;
  onChoose: (choice: RecordChoice) => void;
  busy?: boolean;
  onClose: () => void;
};

const lockedWhileLinking = <T extends string>(option: SelectOption<T>) => ({ ...option, disabled: true });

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
          <div className={classes('flex flex-col gap-4 bg-surface pb-4', PINNED)}>
            {fee && (
              <ul aria-label={feeLabel} className="flex flex-col">
                <FeeCard fee={fee} note={fee.caption} />
              </ul>
            )}
            <TextInput label="Search" placeholder="Search records..." value={search} onChange={type} disabled={busy} />
            {tables && table !== undefined && onTable && (
              <FieldLabelHidden value>
                <ToggleGroup
                  type="single"
                  label="Records"
                  value={table}
                  onChange={onTable}
                  options={busy ? tables.map(lockedWhileLinking) : tables}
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
