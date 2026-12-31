import { useEffect, useState } from 'react';
import type { StepRows } from '../../../csv';
import { ConfirmStep } from './ConfirmStep';
import { mappingOf, previewTitle } from './formatSteps';
import type { WizardField } from './MapStep';

export type PreviewAmounts = (step: StepRows, field: string) => Promise<(number | null)[]>;

const commissionDeductedNote = 'Commission was deducted from the amount';

export type StepPreviewProps = {
  fields: WizardField[];
  step: StepRows;
  previewAmounts?: PreviewAmounts;
};

export function StepPreview({ fields, step, previewAmounts }: StepPreviewProps) {
  const calculated = Object.keys(step.calculated ?? {});
  const amountKey = fields.find((field) => field.amount)?.key;
  const includesCommission = step.amount_includes_commission === true;
  const asked =
    previewAmounts === undefined
      ? []
      : [...new Set([...calculated, ...(includesCommission && amountKey !== undefined ? [amountKey] : [])])];
  const amountInputsKey =
    asked.length > 0
      ? JSON.stringify([step.name, step.columns, step.rows, step.commission_paid_by, step.calculated, asked])
      : '';
  const [shown, setShown] = useState<{ key: string; amounts: Record<string, (number | null)[]> } | null>(null);
  useEffect(() => {
    if (asked.length === 0 || !previewAmounts) return;
    let current = true;
    void Promise.all(asked.map(async (field) => [field, await previewAmounts(step, field)] as const))
      .then((amounts) => {
        if (current) setShown({ key: amountInputsKey, amounts: Object.fromEntries(amounts) });
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- step is new on every render; amountInputsKey changes with what the amounts read
  }, [amountInputsKey]);
  const amounts = asked.length > 0 && shown?.key === amountInputsKey ? shown.amounts : undefined;
  return (
    <ConfirmStep
      fields={fields}
      rows={step.rows}
      title={previewTitle(step.name)}
      mapping={mappingOf(step)}
      amounts={amounts}
      calculated={calculated}
      note={amounts && includesCommission ? commissionDeductedNote : undefined}
    />
  );
}
