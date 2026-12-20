import { useEffect, useState } from 'react';
import type { Result } from '@services';
import { MessageBox } from '../../components/base';
import { RecordDialog } from '../../components/data';
import type { SaveErrors } from '../../components/data';
import type { DataPageConfig, ListPage } from '../data/useDataPage';
import { lockedNotice, lockFields } from '../data/locked';

export type LinkConfig = DataPageConfig<
  { id: number },
  object,
  Record<string, unknown>,
  ListPage<{ id: number }>,
  object,
  Record<string, unknown>
>;

export type LinkedRecordDialogProps = {
  config: LinkConfig;
  mode: 'add' | 'edit' | 'split';
  title: string;
  record: Record<string, unknown>;
  locked: readonly string[];
  notice: string;
  message?: string;
  onSaved: () => void;
  onClose: () => void;
};

const numberAsFormText = (value: unknown) =>
  typeof value === 'number' || typeof value === 'string' ? String(value) : '';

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
      .map(([key, value]) => [key, key === 'original_currency' || key === 'date' ? value : numberAsFormText(value)]),
  );
  const amount = defaults.original_amount;
  const heldWithoutMinusAndRefundCheckbox = ids.includes('refund') && typeof amount === 'number';
  return {
    ...fields,
    ...given,
    ...(heldWithoutMinusAndRefundCheckbox && {
      original_amount: numberAsFormText(Math.abs(amount)),
      refund: amount < 0,
    }),
  };
}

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
