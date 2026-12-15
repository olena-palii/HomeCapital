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

/** A row of step 1 as `rules.conditionDraft` answers it. */
type Draft = Awaited<ReturnType<typeof window.api.rules.conditionDraft>>[number];

export type RuleFromRecordDialogProps = {
  /** The transaction the rule is made from. */
  transaction: {
    id: number;
    bank_description: string | null;
    bank_counterparty: string | null;
    original_amount: number;
    original_currency: string;
  };
  /** The result of its record, or Ignore for an ignored transaction. */
  result: RuleResultInput;
  /** Opened from the toast of New record: `Don't offer this again` is shown. */
  offered?: boolean;
  /** After Save: what the save approved, or none. */
  onSaved: (notice: RuleSaveNotice | null) => void;
  onClose: () => void;
};

/** The values of a row as its operator takes them: none, the two ends of a range, or the first. */
function valuesFor(row: RuleFromRecordRow): string[] {
  if (NO_VALUE_OPERATORS.includes(row.operator)) return [];
  const [first = '', second = first] = row.values;
  return RANGE_OPERATORS.includes(row.operator) ? [first, second] : [first];
}

/** The checked rows as conditions of a rule. */
const checkedOf = (rows: RuleFromRecordRow[]) =>
  rows.filter((row) => row.checked).map((row) => ({ ...row, values: valuesFor(row) }));

/** The operator of a condition that values are added to, and the one of a list it becomes: `contains one of`. */
const TAKING: Record<string, string> = {
  'is one of': 'is one of',
  'contains one of': 'contains one of',
  'starts with one of': 'starts with one of',
  'ends with one of': 'ends with one of',
  is: 'is one of',
  contains: 'contains one of',
  'starts with': 'starts with one of',
  'ends with': 'ends with one of',
};

/** A value as it is compared for a repeat: text without the spaces around it, in lower case. */
const plain = (value: string) => value.trim().toLowerCase();

/**
 * A stored rule with the value of each checked row added to its condition of the field: the first one that takes
 * them, whose operator becomes that of a list. A value it already has is not added again; each added value is marked.
 * @param kinds - the kind of each field.
 */
function mergedOf(
  values: RuleFormValues,
  checked: RuleFromRecordRow[],
  kinds: (field: string, operator: string) => string | undefined,
): RuleFormValues {
  const conditions: KeyedCondition[] = values.conditions.map((condition) => ({ ...condition }));
  const taken = new Set<number>();
  for (const row of checked) {
    const kind = kinds(row.field, row.operator);
    const at = conditions.findIndex(
      (condition, index) =>
        !taken.has(index) &&
        condition.field === row.field &&
        TAKING[condition.operator] !== undefined &&
        kinds(condition.field, condition.operator) === kind,
    );
    if (at < 0) continue;
    taken.add(at);
    const condition = conditions[at];
    const fresh = row.values.filter(
      (value) => value.trim() !== '' && !condition.values.some((one) => plain(one) === plain(value)),
    );
    conditions[at] = {
      ...condition,
      operator: TAKING[condition.operator],
      values: [...condition.values, ...fresh],
      added: [...(condition.added ?? []), ...fresh],
    };
  }
  return { ...values, conditions };
}

/** The errors of a failed save for the form: an issue of a field under that field, the others as one message. */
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

/**
 * Make a rule from a transaction and the result of its record: step 1 picks the conditions the transaction gives and
 * a new rule or one of the same result they can be added to, step 2 is the form of the rule, saved as on
 * Classification Rules. Back keeps step 1, and step 2 while step 1 did not change.
 */
export function RuleFromRecordDialog({ transaction, result, offered, onSaved, onClose }: RuleFromRecordDialogProps) {
  const [choices, setChoices] = useState<Partial<RuleChoices>>({});
  const [rows, setRows] = useState<RuleFromRecordRow[] | null>(null);
  const [more, setMore] = useState(false);
  // The rules the checked rows can be added to, with the conditions they are of; the rule picked, none for a new rule.
  const [similar, setSimilar] = useState<{ key: string; rules: RuleRow[] }>({ key: '', rules: [] });
  const [picked, setPicked] = useState<number | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  // The form of step 2, with the step 1 it was filled from.
  const [form, setForm] = useState<{ key: string; values: RuleFormValues } | null>(null);
  const [stopOffer, setStopOffer] = useState(false);
  // What a confirmed save did, told by the save before it answers.
  const notice = useRef<RuleSaveNotice | null>(null);
  const { saveRule, question } = useRuleSave((done) => {
    notice.current = done;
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
  // The list follows the checked rows: it is asked again whenever they change.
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
  // A picked rule that left the list leaves New rule picked.
  const pickedRule = listed.find((rule) => rule.id === picked) ?? null;

  const options = fieldOptions(choices, rows ?? []);
  const stepKey = JSON.stringify({ conditions, picked: pickedRule?.id ?? null });
  const kinds = (field: string, operator: string) => {
    const kind = options.find((option) => option.value === field)?.kind;
    return kind && valueKind(kind, operator);
  };

  /** The form of step 2, filled from step 1: a new rule, or the rule picked with the checked values added. */
  const filled = (): RuleFormValues => {
    if (pickedRule) return mergedOf(formValuesOf(inputOf(pickedRule), fields ?? []), checked, kinds);
    // A choice is named by its name, as an institution: `Revolut`.
    const [first] = checked;
    const value = first?.values[0] ?? '';
    const named = options.find((option) => option.value === first?.field)?.choices?.find((one) => one.value === value);
    return {
      name: named?.label ?? value,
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
  /** Closes the dialog; `Don't offer this again` turns the offer off. */
  const leave = () => {
    if (stopOffer) storeOffersRule(false);
    onClose();
  };
  const { saving, fieldErrors, message, save, clearError } = useSave(async () => {
    if (!form || !fields) return null;
    notice.current = null;
    const answer = await saveRule(pickedRule?.id ?? null, ruleInputOf(form.values, fields));
    const errors = errorsOf(answer);
    if (errors) return errors;
    if (stopOffer) storeOffersRule(false);
    onSaved(notice.current);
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
                picked={pickedRule?.id ?? null}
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
