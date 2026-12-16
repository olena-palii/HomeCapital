import { Trash2 } from 'lucide-react';
import { AmountInput, FormRow, RowIconButton, Select } from '../base';
import type { SelectOption } from '../base';

/** The kind of a result of a rule: a table, or Ignore. */
export type ResultKind =
  | 'expenses'
  | 'incomes'
  | 'taxes'
  | 'commissions'
  | 'dividends'
  | 'transfers'
  | 'investments'
  | 'crypto_investments'
  | 'debts'
  | 'ignore';

/** A result of a rule as its card edits it: its kind and the values of every kind, as picked. */
export type ResultDraft = {
  kind: ResultKind;
  category?: string;
  incomeCategory?: string;
  taxType: string;
  taxBase: string;
  commissionType: string;
  /** Of a transfer: `transfer` or `atm`. */
  transferType?: string;
  /** Of a debt: `lent` or `borrowed`. */
  debtDirection?: string;
  /** Of a debt: the days from the transaction to the Deadline, as typed; empty for no Deadline. */
  debtDeadlineDays?: string;
};

/** The lists the card of a result picks from. */
export type ResultOptions = {
  kinds: readonly SelectOption<ResultKind>[];
  categories: readonly SelectOption<string>[];
  incomeCategories: readonly SelectOption<string>[];
  taxTypes: readonly SelectOption<string>[];
  taxBases: readonly SelectOption<string>[];
  commissionTypes: readonly SelectOption<string>[];
  /** The types of a transfer; a page without them offers none. */
  transferTypes?: readonly SelectOption<string>[];
  /** The directions of a debt; a page without them offers none. */
  debtDirections?: readonly SelectOption<string>[];
};

export type ResultCardEditorProps = {
  /** The place of the result in the rule, from 0: the card is `Result N`. */
  index: number;
  draft: ResultDraft;
  options: ResultOptions;
  /** False for the only result: a rule needs one. */
  canRemove: boolean;
  onChange: (draft: ResultDraft) => void;
  onRemove: () => void;
};

/** The card of a result of a rule: `Result N` with its remove button, the kind, and the values of the kind. */
export function ResultCardEditor({ index, draft, options, canRemove, onChange, onRemove }: ResultCardEditorProps) {
  const set = (values: Partial<ResultDraft>) => onChange({ ...draft, ...values });
  return (
    <div
      role="group"
      aria-label={`Result ${index + 1}`}
      className="flex w-full flex-col gap-2 rounded-md border border-border bg-surface-muted p-3"
    >
      <div className="flex h-5 items-center justify-between gap-2">
        <span className="font-caption text-text-muted">{`Result ${index + 1}`}</span>
        {canRemove && (
          <RowIconButton
            icon={Trash2}
            label={`Remove result ${index + 1}`}
            onClick={onRemove}
            className="-my-1 -mr-1"
          />
        )}
      </div>
      <FormRow>
        <Select label="Result" required value={draft.kind} onChange={(kind) => set({ kind })} options={options.kinds} />
        {draft.kind === 'expenses' && (
          <Select
            label="Category"
            required
            placeholder="Choose category..."
            value={draft.category}
            onChange={(category) => set({ category })}
            options={options.categories}
          />
        )}
        {draft.kind === 'incomes' && (
          <Select
            label="Income Category"
            required
            placeholder="Choose category..."
            value={draft.incomeCategory}
            onChange={(incomeCategory) => set({ incomeCategory })}
            options={options.incomeCategories}
          />
        )}
        {draft.kind === 'transfers' && (
          <Select
            label="Transfer Type"
            value={draft.transferType ?? 'transfer'}
            onChange={(transferType) => set({ transferType })}
            options={options.transferTypes ?? []}
          />
        )}
        {draft.kind === 'debts' && (
          <Select
            label="Direction"
            required
            placeholder="Choose direction..."
            value={draft.debtDirection}
            onChange={(debtDirection) => set({ debtDirection })}
            options={options.debtDirections ?? []}
          />
        )}
        {draft.kind === 'commissions' && (
          <Select
            label="Commission Type"
            value={draft.commissionType}
            onChange={(commissionType) => set({ commissionType })}
            options={options.commissionTypes}
          />
        )}
      </FormRow>
      {draft.kind === 'debts' && (
        <FormRow>
          <AmountInput
            label="Deadline after (days)"
            placeholder="No deadline"
            value={draft.debtDeadlineDays ?? ''}
            onChange={(debtDeadlineDays) => set({ debtDeadlineDays })}
          />
        </FormRow>
      )}
      {draft.kind === 'taxes' && (
        <FormRow>
          <Select
            label="Tax Type"
            value={draft.taxType}
            onChange={(taxType) => set({ taxType })}
            options={options.taxTypes}
          />
          <Select
            label="Tax Base"
            value={draft.taxBase}
            onChange={(taxBase) => set({ taxBase })}
            options={options.taxBases}
          />
        </FormRow>
      )}
    </div>
  );
}
