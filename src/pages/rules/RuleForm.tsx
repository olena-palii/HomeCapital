import { Plus } from 'lucide-react';
import {
  AmountInput,
  Button,
  Checkbox,
  FormStack,
  MessageBox,
  Switch,
  TextInput,
  ToggleGroup,
} from '../../components/base';
import { ConditionRowEditor, ResultCardEditor } from '../../components/data';
import type { ResultOptions, SaveErrors } from '../../components/data';
import {
  commissionTypeOptions,
  draftOf,
  fieldOptions,
  levelOptions,
  newCondition,
  resultOptions,
  shownLevelOf,
  taxBaseOptions,
  taxTypeOptions,
  transferTypeOptions,
  debtDirectionOptions,
} from './rule-form';
import type { KeyedCondition, KeyedResult, RuleChoices, RuleFormValues } from './rule-form';

/** The checkbox that lets a rule approve without asking, with a line of what it approves or, disabled, of who may. */
export function AutoApprovalField({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex flex-col items-start gap-1">
      <Checkbox label="Enable auto approval" checked={checked} disabled={disabled} onChange={onChange} />
      <p className="font-caption text-text-muted">
        {disabled ? 'Only for a Sure level.' : 'Sure matches are approved without asking.'}
      </p>
    </div>
  );
}

export type RuleFormProps = {
  values: RuleFormValues;
  onChange: (values: RuleFormValues) => void;
  choices: Partial<RuleChoices>;
  /** The errors of the last save, by field, and the one of the whole rule. */
  fieldErrors: SaveErrors['fields'];
  message?: string | null;
  clearError: (field: string) => void;
};

/**
 * The form of a rule: Name, Priority, and Enabled, Level, a disabled Suggestion with several results, with Enable
 * auto approval beside it, off and disabled for anything but the level Sure, the cards of the conditions, with the
 * badge `New` on each value added to them, and the cards of the results.
 */
export function RuleForm({ values, onChange, choices, fieldErrors, message, clearError }: RuleFormProps) {
  const { name, enabled, priority, conditions, results, autoApprove } = values;
  const set = (changed: Partial<RuleFormValues>) => onChange({ ...values, ...changed });
  // A rule of several results is kept as a Suggestion.
  const several = results.length > 1;
  const shownLevel = shownLevelOf(values);
  const options = fieldOptions(choices, conditions);
  const resultChoices: ResultOptions = {
    kinds: resultOptions,
    categories: (choices.categories ?? []).map(({ id, name: label }) => ({ value: String(id), label })),
    incomeCategories: (choices.incomeCategories ?? []).map(({ id, name: label }) => ({
      value: String(id),
      label,
    })),
    taxTypes: taxTypeOptions,
    taxBases: taxBaseOptions,
    commissionTypes: commissionTypeOptions,
    transferTypes: transferTypeOptions,
    debtDirections: debtDirectionOptions,
  };
  const changeConditions = (next: KeyedCondition[]) => {
    set({ conditions: next });
    clearError('conditions');
  };
  const changeResults = (next: KeyedResult[]) => {
    set({ results: next, ...(next.length !== 1 ? { autoApprove: false } : {}) });
    clearError('results');
  };
  const changeLevel = (next: 'sure' | 'suggestion') =>
    set({ level: next, ...(next !== 'sure' ? { autoApprove: false } : {}) });
  const unseen = Object.entries(fieldErrors)
    .filter(([field, error]) => error && !['name', 'priority', 'conditions', 'results'].includes(field))
    .map(([, error]) => error);
  const top = [message, ...unseen].filter(Boolean).join('\n');

  return (
    <FormStack>
      {top && <MessageBox kind="error">{top}</MessageBox>}
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <TextInput
            label="Name"
            required
            placeholder="e.g. Silpo groceries"
            value={name}
            error={fieldErrors.name}
            onChange={(value) => {
              set({ name: value });
              clearError('name');
            }}
          />
        </div>
        <div className="w-24 shrink-0">
          <AmountInput
            signed
            label="Priority"
            value={priority}
            error={fieldErrors.priority}
            onChange={(value) => {
              set({ priority: value });
              clearError('priority');
            }}
          />
        </div>
        <span className="mt-6 inline-flex h-8.5 w-25 shrink-0 items-center gap-2">
          <Switch checked={enabled} onChange={(value) => set({ enabled: value })} aria-label="Enabled" />
          <span className="font-label text-text-muted select-none">{enabled ? 'Enabled' : 'Disabled'}</span>
        </span>
      </div>
      <div className="flex items-start gap-6">
        <ToggleGroup
          label="Level"
          type="single"
          value={shownLevel}
          onChange={changeLevel}
          options={levelOptions.map((option) => ({ ...option, disabled: several }))}
        />
        {/* The checkbox with its line is centered on the buttons of Level, which are under its label. */}
        <div className="mt-5">
          <AutoApprovalField
            checked={autoApprove}
            disabled={shownLevel !== 'sure'}
            onChange={(value) => set({ autoApprove: value })}
          />
        </div>
      </div>
      <div className="@container flex flex-col items-start gap-2">
        <div className="flex w-full items-baseline justify-between gap-2">
          <span className="font-label text-text">Conditions *</span>
          <span className="font-caption text-text-muted">Matches when all conditions fit</span>
        </div>
        {fieldErrors.conditions && (
          <div className="w-full">
            <MessageBox kind="error">{fieldErrors.conditions}</MessageBox>
          </div>
        )}
        {conditions.map((condition, index) => (
          <ConditionRowEditor
            key={condition.key}
            index={index}
            condition={condition}
            fields={options}
            added={condition.added}
            canRemove={conditions.length > 1}
            onChange={(next) =>
              changeConditions(
                conditions.map((each, at) => (at === index ? { ...next, key: each.key, added: each.added } : each)),
              )
            }
            onRemove={() => changeConditions(conditions.filter((_, at) => at !== index))}
          />
        ))}
        <Button
          variant="secondary"
          icon={Plus}
          onClick={() => changeConditions([...conditions, newCondition(options)])}
        >
          Add condition
        </Button>
      </div>
      <div className="flex flex-col items-start gap-2">
        <div className="flex w-full items-baseline justify-between gap-2">
          <span className="font-label text-text">Results *</span>
          <span className="font-caption text-text-muted">Several results are offered to choose from</span>
        </div>
        {fieldErrors.results && (
          <div className="w-full">
            <MessageBox kind="error">{fieldErrors.results}</MessageBox>
          </div>
        )}
        {results.map((draft, index) => (
          <ResultCardEditor
            key={draft.key}
            index={index}
            draft={draft}
            options={resultChoices}
            canRemove={results.length > 1}
            onChange={(next) =>
              changeResults(results.map((each, at) => (at === index ? { ...next, key: each.key } : each)))
            }
            onRemove={() => changeResults(results.filter((_, at) => at !== index))}
          />
        ))}
        <Button variant="secondary" icon={Plus} onClick={() => changeResults([...results, draftOf()])}>
          Add result
        </Button>
      </div>
    </FormStack>
  );
}
