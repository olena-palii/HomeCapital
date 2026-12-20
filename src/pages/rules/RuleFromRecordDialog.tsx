import { useEffect, useRef, useState } from 'react';
import type { Result, RuleResultInput } from '@services';
import { Button, Dialog, DialogBody, DialogFooter } from '../../components/base';
import { RANGE_OPERATORS, useSave, valueKind } from '../../components/data';
import type { SaveErrors } from '../../components/data';
import { storeOffersRule } from '../../components/settings/offers';
import { formatAmount } from '../../format/formatters';
import { RuleForm } from './RuleForm';
import { RuleFromRecordConditions } from './RuleFromRecordConditions';
import type { RuleFromRecordRow, RuleRow } from './RuleFromRecordConditions';
import { ruleChoiceLoaders } from './choices';
import {
  NO_VALUE_OPERATORS,
  draftOf,
  fieldOptions,
  formValuesOf,
  inputOf,
  newKey,
  ruleInputOf,
  sentConditions,
} from './rule-form';
import type { KeyedCondition, RuleChoices, RuleFormValues } from './rule-form';
import { useRuleSave } from './useRuleSave';
import type { RuleSaveNotice } from './useRuleSave';

type StepOneKey = string;

type Draft = Awaited<ReturnType<typeof window.api.rules.conditionDraft>>[number];

export type RuleFromRecordDialogProps = {
  transaction: {
    id: number;
    bank_description: string | null;
    bank_counterparty: string | null;
    original_amount: number;
    original_currency: string;
  };
  result: RuleResultInput;
  offered?: boolean;
  onSaved: (notice: RuleSaveNotice | null) => void;
  onClose: () => void;
};

function valuesFor(row: RuleFromRecordRow): string[] {
  if (NO_VALUE_OPERATORS.includes(row.operator)) return [];
  const [first = '', second = first] = row.values;
  return RANGE_OPERATORS.includes(row.operator) ? [first, second] : [first];
}

const checkedOf = (rows: RuleFromRecordRow[]) =>
  rows.filter((row) => row.checked).map((row) => ({ ...row, values: valuesFor(row) }));

const LIST_OPERATOR_OF: Record<string, string> = {
  'is one of': 'is one of',
  'contains one of': 'contains one of',
  'starts with one of': 'starts with one of',
  'ends with one of': 'ends with one of',
  is: 'is one of',
  contains: 'contains one of',
  'starts with': 'starts with one of',
  'ends with': 'ends with one of',
};

const comparedForRepeat = (value: string) => value.trim().toLowerCase();

function mergedOf(
  values: RuleFormValues,
  checked: RuleFromRecordRow[],
  kinds: (field: string, operator: string) => string | undefined,
): RuleFormValues {
  const conditions: KeyedCondition[] = values.conditions.map((condition) => ({ ...condition }));
  const conditionsTaken = new Set<number>();
  for (const row of checked) {
    const kind = kinds(row.field, row.operator);
    const at = conditions.findIndex(
      (condition, index) =>
        !conditionsTaken.has(index) &&
        condition.field === row.field &&
        LIST_OPERATOR_OF[condition.operator] !== undefined &&
        kinds(condition.field, condition.operator) === kind,
    );
    if (at < 0) continue;
    conditionsTaken.add(at);
    const condition = conditions[at];
    const newValues = row.values.filter(
      (value) =>
        value.trim() !== '' && !condition.values.some((one) => comparedForRepeat(one) === comparedForRepeat(value)),
    );
    conditions[at] = {
      ...condition,
      operator: LIST_OPERATOR_OF[condition.operator],
      values: [...condition.values, ...newValues],
      added: [...(condition.added ?? []), ...newValues],
    };
  }
  return { ...values, conditions };
}

function errorsOf(result: Result<unknown>): SaveErrors | null {
  if (result.ok) return null;
  const fields: SaveErrors['fields'] = {};
  const others: string[] = [];
  for (const issue of result.issues) {
    if (issue.field === undefined) others.push(issue.message);
    else fields[issue.field] ??= issue.message;
  }
  return { fields, message: others.length > 0 ? others.join('\n') : null };
}

export function RuleFromRecordDialog({ transaction, result, offered, onSaved, onClose }: RuleFromRecordDialogProps) {
  const [choices, setChoices] = useState<Partial<RuleChoices>>({});
  const [rows, setRows] = useState<RuleFromRecordRow[] | null>(null);
  const [more, setMore] = useState(false);
  const [similar, setSimilar] = useState<{ key: string; rules: RuleRow[] }>({ key: '', rules: [] });
  const [picked, setPicked] = useState<number | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [form, setForm] = useState<{ key: StepOneKey; values: RuleFormValues } | null>(null);
  const [stopOffer, setStopOffer] = useState(false);
  const noticeToldBeforeSaveAnswers = useRef<RuleSaveNotice | null>(null);
  const { saveRule, question } = useRuleSave((done) => {
    noticeToldBeforeSaveAnswers.current = done;
  });

  useEffect(() => {
    let current = true;
    const keys = Object.keys(ruleChoiceLoaders) as (keyof RuleChoices)[];
    void Promise.all(keys.map((key) => ruleChoiceLoaders[key]())).then(
      (lists) => current && setChoices(Object.fromEntries(keys.map((key, at) => [key, lists[at]]))),
      () => {},
    );
    void window.api.rules.conditionDraft(transaction.id).then(
      (drafts: Draft[]) => current && setRows(drafts.map((draft) => ({ ...draft }))),
      () => {},
    );
    return () => {
      current = false;
    };
  }, [transaction.id]);

  const fields = choices.fields;
  const checked = checkedOf(rows ?? []);
  const conditions = fields ? sentConditions(checked, fields) : [];
  const conditionsKey = JSON.stringify(conditions);
  useEffect(() => {
    const sent = JSON.parse(conditionsKey) as typeof conditions;
    if (!fields || sent.length === 0) return;
    let current = true;
    void window.api.rules.similar(transaction.id, sent, result).then(
      (rules) => current && setSimilar({ key: conditionsKey, rules }),
      () => {},
    );
    return () => {
      current = false;
    };
  }, [fields, conditionsKey, transaction.id, result]);
  const listed = conditions.length > 0 && similar.key === conditionsKey ? similar.rules : [];
  const pickedRuleStillListed = listed.find((rule) => rule.id === picked) ?? null;

  const options = fieldOptions(choices, rows ?? []);
  const stepKey: StepOneKey = JSON.stringify({ conditions, picked: pickedRuleStillListed?.id ?? null });
  const kinds = (field: string, operator: string) => {
    const kind = options.find((option) => option.value === field)?.kind;
    return kind && valueKind(kind, operator);
  };

  const filled = (): RuleFormValues => {
    if (pickedRuleStillListed)
      return mergedOf(formValuesOf(inputOf(pickedRuleStillListed), fields ?? []), checked, kinds);
    const [first] = checked;
    const value = first?.values[0] ?? '';
    const choiceNamedByItsName = options
      .find((option) => option.value === first?.field)
      ?.choices?.find((one) => one.value === value);
    return {
      name: choiceNamedByItsName?.label ?? value,
      enabled: true,
      priority: '0',
      conditions: checked.map(({ field, operator, values }) => ({ key: newKey(), field, operator, values })),
      results: [draftOf(result)],
      level: 'sure',
      autoApprove: false,
    };
  };
  const next = () => {
    if (form?.key !== stepKey) setForm({ key: stepKey, values: filled() });
    setStep(2);
  };
  const leave = () => {
    if (stopOffer) storeOffersRule(false);
    onClose();
  };
  const { saving, fieldErrors, message, save, clearError } = useSave(async () => {
    if (!form || !fields) return null;
    noticeToldBeforeSaveAnswers.current = null;
    const answer = await saveRule(pickedRuleStillListed?.id ?? null, ruleInputOf(form.values, fields));
    const errors = errorsOf(answer);
    if (errors) return errors;
    if (stopOffer) storeOffersRule(false);
    onSaved(noticeToldBeforeSaveAnswers.current);
    return null;
  });
  const change = (index: number, changed: Partial<RuleFromRecordRow>) =>
    setRows((current) => current && current.map((row, at) => (at === index ? { ...row, ...changed } : row)));
  const name = transaction.bank_description ?? transaction.bank_counterparty ?? '';

  return (
    <>
      <Dialog
        title={`Make a rule from ${name} · ${formatAmount(transaction.original_amount)} ${transaction.original_currency}`}
        size="wide"
        busy={saving}
        onClose={leave}
      >
        {step === 2 && form ? (
          <>
            <DialogBody>
              <RuleForm
                values={form.values}
                onChange={(values) => setForm({ ...form, values })}
                choices={choices}
                fieldErrors={fieldErrors}
                message={message}
                clearError={clearError}
              />
            </DialogBody>
            <DialogFooter>
              <Button variant="secondary" disabled={saving} onClick={() => setStep(1)}>
                Back
              </Button>
              <Button variant="secondary" disabled={saving} onClick={leave}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" disabled={saving} onClick={() => void save()}>
                Save
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogBody>
              <RuleFromRecordConditions
                rows={rows ?? []}
                fields={options}
                more={more}
                onMore={() => setMore(!more)}
                onChange={change}
                rules={listed}
                picked={pickedRuleStillListed?.id ?? null}
                onPick={setPicked}
                choices={choices}
                result={result}
                stopOffer={offered ? stopOffer : undefined}
                onStopOffer={setStopOffer}
              />
            </DialogBody>
            <DialogFooter>
              <Button variant="secondary" onClick={leave}>
                Cancel
              </Button>
              <Button variant="primary" disabled={checked.length === 0 || !fields} onClick={next}>
                Next
              </Button>
            </DialogFooter>
          </>
        )}
      </Dialog>
      {question}
    </>
  );
}
