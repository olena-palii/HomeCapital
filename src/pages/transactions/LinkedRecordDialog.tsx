import { useEffect, useState } from 'react';
import type { Result } from '@services';
import { MessageBox } from '../../components/base';
import { RecordDialog } from '../../components/data';
import type { SaveErrors } from '../../components/data';
import type { DataPageConfig, ListPage } from '../data/useDataPage';
import { lockedNotice, lockFields } from '../data/locked';

/** The config of the page of a table of records, as the dialogs of a record made of a transaction use it. */
export type LinkConfig = DataPageConfig<
  { id: number },
  object,
  Record<string, unknown>,
  ListPage<{ id: number }>,
  object,
  Record<string, unknown>
>;

export type LinkedRecordDialogProps = {
  /** The config of the page of the table, whose `create` makes the record of the transaction or the part split off. */
  config: LinkConfig;
  /** Split: Add of a part of the record, with its values and the amount empty, saved by Split. */
  mode: 'add' | 'edit' | 'split';
  /** "Add Expense", "Edit Transfer", "Split Expense". */
  title: string;
  /** Add: the values `transactionLinks.defaults` gives; Edit and Split: the record as its list gives it. */
  record: Record<string, unknown>;
  /** The ids of the values that follow the transaction, disabled. */
  locked: readonly string[];
  /** What the notice above the form says of them. */
  notice: string;
  /** Why the record was not made without the dialog, shown above the form: a refusal of Approve of a proposal. */
  message?: string;
  /** Called after a save; the dialog is closed by the caller. */
  onSaved: () => void;
  onClose: () => void;
};

/** The values of the form of a table that hold numbers as text. */
const textValue = (value: unknown) => (typeof value === 'number' || typeof value === 'string' ? String(value) : '');

/**
 * The values a new record of a table starts with in its dialog: the values of its fields, then those the backend
 * gives, as the form holds them. A record of a page with refunds holds its amount without the minus and the checkbox
 * of a refund for it.
 * @param config - the config of the page.
 * @param choices - the loaded lists.
 * @param defaults - what `transactionLinks.defaults` gives.
 */
function initialValues(
  config: LinkConfig,
  choices: Record<string, unknown>,
  defaults: Record<string, unknown>,
): Record<string, unknown> {
  const fields = Object.fromEntries(
    config.fields.map((field) => [field.id, field.initialValue?.(choices) ?? field.defaultValue]),
  );
  const ids = config.fields.map((field) => field.id);
  const given = Object.fromEntries(
    Object.entries(defaults)
      .filter(([key]) => ids.includes(key))
      .map(([key, value]) => [key, key === 'original_currency' || key === 'date' ? value : textValue(value)]),
  );
  const amount = defaults.original_amount;
  const refund = ids.includes('refund') && typeof amount === 'number';
  return {
    ...fields,
    ...given,
    ...(refund && { original_amount: textValue(Math.abs(amount)), refund: amount < 0 }),
  };
}

/** The issues of a failed write by field, and the rest as one message. */
async function saveErrors(write: () => Promise<Result<unknown>>): Promise<SaveErrors | null> {
  let result: Result<unknown>;
  try {
    result = await write();
  } catch (error) {
    return { fields: {}, message: error instanceof Error ? error.message : String(error) };
  }
  if (result.ok) return null;
  const fields: SaveErrors['fields'] = {};
  const others: string[] = [];
  for (const issue of result.issues) {
    if (issue.field === undefined) others.push(issue.message);
    else fields[issue.field] ??= issue.message;
  }
  return { fields, message: others.length > 0 ? others.join('\n') : null };
}

/**
 * The Add, Edit, or Split dialog of a record made of a transaction: the dialog of its table, with the values that
 * follow the transaction disabled under the notice of locked fields. It opens once the lists of the table are loaded.
 */
export function LinkedRecordDialog({
  config,
  mode,
  title,
  record,
  locked,
  notice,
  message,
  onSaved,
  onClose,
}: LinkedRecordDialogProps) {
  const [choices, setChoices] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    let current = true;
    const loaders = Object.entries(config.choices ?? {}) as [string, () => Promise<unknown>][];
    void Promise.all(
      loaders.map(
        async ([key, load]) =>
          [
            key,
            await Promise.resolve()
              .then(load)
              .catch(() => undefined),
          ] as const,
      ),
    ).then((loaded) => current && setChoices(Object.fromEntries(loaded)));
    return () => {
      current = false;
    };
  }, [config]);
  if (!choices) return null;
  const page = { choices, scope: undefined };
  const shown = (
    <>
      {lockedNotice(notice)}
      {message && <MessageBox kind="error">{message}</MessageBox>}
    </>
  );
  const own = config.valuesOf?.(record as { id: number }) ?? record;
  const initial =
    mode === 'add' ? initialValues(config, choices, record) : mode === 'split' ? { ...own, original_amount: '' } : own;
  const save = async (values: Record<string, unknown>) => {
    const errors = await saveErrors(() =>
      mode !== 'edit'
        ? (config.create as NonNullable<LinkConfig['create']>)(values)
        : (config.update as NonNullable<LinkConfig['update']>)(record.id as number, values),
    );
    if (!errors) onSaved();
    return errors;
  };
  return (
    // Only the tables of a list of fields are split: the dialog of a transfer is never one of a split.
    config.dialog?.({
      mode: mode === 'edit' ? 'edit' : 'add',
      initial,
      locked,
      notice: shown,
      page,
      onSave: save,
      onClose,
    }) ?? (
      <RecordDialog
        title={title}
        mode={mode === 'edit' ? 'edit' : 'add'}
        saveLabel={mode === 'split' ? 'Split' : undefined}
        fields={lockFields(config.fields, locked)}
        page={page}
        initial={initial}
        notice={shown}
        onSave={save}
        onClose={onClose}
      />
    )
  );
}
