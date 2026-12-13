import { useEffect, useState } from 'react';
import type { StepRows } from '../../../csv';
import { ConfirmStep } from './ConfirmStep';
import { mappingOf, previewTitle } from './formatSteps';
import type { WizardField } from './MapStep';

/** Gives the amount of each row of a step as the import stores it; `null` for a row it cannot work out. */
export type PreviewAmounts = (step: StepRows) => Promise<(number | null)[]>;

/** The line beside the row count of the preview of a step whose amount includes the commission. */
const deductedNote = 'Commission was deducted from the amount';

export type StepPreviewProps = {
  fields: WizardField[];
  /** The rows and columns of the step, as the import gets them. */
  step: StepRows;
  /** Asked for a step whose amount includes the commission; without it the amounts show as the file writes them. */
  previewAmounts?: PreviewAmounts;
};

/**
 * The preview of one step: the first rows the step takes. For a step whose amount includes the commission, the
 * amounts as `previewAmounts` gives them, with a line beside the row count.
 */
export function StepPreview({ fields, step, previewAmounts }: StepPreviewProps) {
  const asked = step.amount_includes_commission === true && previewAmounts !== undefined;
  // The steps are made anew on each render: the amounts are asked again only when what they read changes.
  const key = asked ? JSON.stringify([step.name, step.columns, step.rows, step.commission_paid_by]) : '';
  const [shown, setShown] = useState<{ key: string; amounts: (number | null)[] } | null>(null);
  useEffect(() => {
    if (!asked || !previewAmounts) return;
    let current = true;
    void previewAmounts(step)
      .then((amounts) => {
        if (current) setShown({ key, amounts });
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
    // `step` is read through `key`, which changes with what the amounts read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const amounts = asked && shown?.key === key ? shown.amounts : undefined;
  return (
    <ConfirmStep
      fields={fields}
      rows={step.rows}
      title={previewTitle(step.name)}
      mapping={mappingOf(step)}
      amounts={amounts}
      note={amounts ? deductedNote : undefined}
    />
  );
}
