import { useEffect, useState } from 'react';
import type { StepRows } from '../../../csv';
import { ConfirmStep } from './ConfirmStep';
import { mappingOf, previewTitle } from './formatSteps';
import type { WizardField } from './MapStep';

export type PreviewAmounts = (step: StepRows) => Promise<(number | null)[]>;

const commissionDeductedNote = 'Commission was deducted from the amount';

export type StepPreviewProps = {
  fields: WizardField[];
  step: StepRows;
  previewAmounts?: PreviewAmounts;
};

export function StepPreview({ fields, step, previewAmounts }: StepPreviewProps) {
  const asked = step.amount_includes_commission === true && previewAmounts !== undefined;
  const amountInputsKey = asked ? JSON.stringify([step.name, step.columns, step.rows, step.commission_paid_by]) : '';
  const [shown, setShown] = useState<{ key: string; amounts: (number | null)[] } | null>(null);
  useEffect(() => {
    if (!asked || !previewAmounts) return;
    let current = true;
    void previewAmounts(step)
      .then((amounts) => {
        if (current) setShown({ key: amountInputsKey, amounts });
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- step is new on every render; amountInputsKey changes with what the amounts read
  }, [amountInputsKey]);
  const amounts = asked && shown?.key === amountInputsKey ? shown.amounts : undefined;
  return (
    <ConfirmStep
      fields={fields}
      rows={step.rows}
      title={previewTitle(step.name)}
      mapping={mappingOf(step)}
      amounts={amounts}
      note={amounts ? commissionDeductedNote : undefined}
    />
  );
}
