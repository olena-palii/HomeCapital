import { useState } from 'react';
import { missingGroups, missingRequired } from '../../../csv';
import type { CommissionPayer, FieldGroup, ImportMode, StepRows } from '../../../csv';
import { FileText } from 'lucide-react';
import { Button, DialogBody, DialogFooter, EmptyState, TextInput } from '../../base';
import { FilterStep } from './FilterStep';
import { commissionFits, commissionOffered, nameIssue, payerOf } from './formatSteps';
import type { StepSetup } from './formatSteps';
import { MapStep } from './MapStep';
import type { WizardField } from './MapStep';
import { StepIndicator } from './StepIndicator';
import { StepPreview } from './StepPreview';
import type { PreviewAmounts } from './StepPreview';

/** The views of a step, in order. */
const phases = [
  { phase: 'map', name: 'Map' },
  { phase: 'filter', name: 'Filter' },
  { phase: 'confirm', name: 'Preview' },
] as const;

type Phase = (typeof phases)[number]['phase'];

export type StepViewProps = {
  fields: WizardField[];
  /** The rows of the file, header first; the header alone without a file. */
  rows: string[][];
  /** A file is read: Filter and Confirm show its rows; without one, in the editor, a filter takes typed values. */
  hasFile: boolean;
  /** What Map and Filter hold. */
  setup: StepSetup;
  onChange: (setup: StepSetup) => void;
  /** The names of the other steps of the format: the step takes another. */
  others: string[];
  /** The rows the step takes as the import gets them: the count of Filter and the preview of Confirm. */
  taken: StepRows;
  /** Next of Map also asks every required field but the institution, which Format sets. */
  checkRequired?: boolean;
  /** Groups of fields of which the step has to give one, such as the fields of the account while the file has none. */
  oneOf?: FieldGroup[];
  /** The mode of the institution of the format: Map shows its groups of fields, with no toggle of modes. */
  mode?: ImportMode;
  /** What the controls of Map read besides the values set by hand: the institution of the format. */
  context?: Record<string, unknown>;
  /** Leaves the step from Map, keeping nothing of the edit. */
  onBack: () => void;
  /** Keeps the step as edited, from Confirm. */
  onDone: () => void;
  /** The amounts of a step whose amount includes the commission, as the import stores them, for Confirm. */
  previewAmounts?: PreviewAmounts;
};

/**
 * A step of a statement format open for editing, in the statement wizard and in the format editor: Map, Filter, and
 * Confirm under an indicator of their own. Rendered inside a dialog: its body and its footer.
 */
export function StepView({
  fields,
  rows,
  hasFile,
  setup,
  onChange,
  others,
  taken,
  checkRequired = false,
  oneOf = [],
  mode,
  context,
  onBack,
  onDone,
  previewAmounts,
}: StepViewProps) {
  const [phase, setPhase] = useState<Phase>('map');
  /** Next was clicked on Map with something missing: the issues show from then on. */
  const [checked, setChecked] = useState(false);
  const current = phases.findIndex((each) => each.phase === phase);
  const amountKey = fields.find((field) => field.amount)?.key;
  const issue = nameIssue(setup.name, others);
  const payer = payerOf(setup, fields, context);
  // The institution is set on Format, for every step: Map leaves it out.
  const mapped = fields.filter((field) => !field.institution);
  // Map asks the groups of `oneOf` in the words it asks them without a mode.
  const shown = mode && {
    ...mode,
    needs: oneOf.length > 0 ? [oneOf] : [],
    message: oneOf
      .map((group) => {
        const labels = group.fields.map((key) => fields.find((field) => field.key === key)?.label ?? key);
        return `Please map at least one ${group.name} field: ${labels.join(', ')}`;
      })
      .join(' '),
  };
  const missing =
    (checkRequired && missingRequired(setup.mapping, mapped, setup.fixed).length > 0) ||
    missingGroups(setup.mapping, mapped, oneOf, setup.fixed).length > 0;

  return (
    <>
      <DialogBody>
        {/*
          The whole dialog is at least 300px high, which the smallest window (400px) has room for: the header, the
          padding of the body, and the footer take 164px of it.
        */}
        <div className="flex min-h-[calc(300px-164px)] flex-col gap-6">
          <StepIndicator
            steps={phases.map(({ name }, index) => ({
              name,
              state: index < current ? 'done' : index === current ? 'current' : 'future',
            }))}
          />
          {phase === 'map' && (
            <div className="flex flex-col gap-4">
              <TextInput
                label="Step name"
                placeholder="Enter step name"
                value={setup.name}
                error={checked ? issue : undefined}
                onChange={(name) => onChange({ ...setup, name })}
              />
              <MapStep
                recordName="statement"
                fields={mapped}
                oneOf={oneOf}
                mode={shown}
                rows={rows}
                mapping={setup.mapping}
                fixed={setup.fixed}
                held={setup.held}
                context={context}
                onChange={(mapping, fixed, held) => onChange({ ...setup, mapping, fixed, held })}
                checked={checked}
              />
            </div>
          )}
          {phase === 'filter' && (
            <div className="flex flex-col gap-4">
              <h3 className="font-subheading text-heading">{setup.name}</h3>
              <FilterStep
                rows={rows}
                sign={
                  amountKey !== undefined && Object.values(setup.mapping).includes(amountKey) ? setup.sign : undefined
                }
                onSignChange={(sign) => onChange({ ...setup, sign })}
                {...(commissionOffered(setup, fields)
                  ? {
                      includesCommission: {
                        checked: setup.amount_includes_commission === true,
                        disabled: !commissionFits(setup.sign, payer),
                        onChange: (checked: boolean) => onChange({ ...setup, amount_includes_commission: checked }),
                        payer,
                        onPayerChange: (chosen: CommissionPayer) => onChange({ ...setup, commission_paid_by: chosen }),
                      },
                    }
                  : {})}
                filters={setup.filters}
                onFiltersChange={(filters) => onChange({ ...setup, filters })}
                typed={!hasFile}
                dashBlank
                kept={taken.rows.length - 1}
              />
            </div>
          )}
          {phase === 'confirm' &&
            (hasFile ? (
              <StepPreview fields={fields} step={{ ...taken, name: setup.name }} previewAmounts={previewAmounts} />
            ) : (
              <EmptyState icon={FileText} text="The preview is available only with a sample file." className="py-16" />
            ))}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button
          variant="secondary"
          onClick={() => (phase === 'map' ? onBack() : setPhase(phase === 'confirm' ? 'filter' : 'map'))}
        >
          Back
        </Button>
        {phase === 'map' && (
          <Button
            variant="primary"
            onClick={() => (issue !== undefined || missing ? setChecked(true) : setPhase('filter'))}
          >
            Next
          </Button>
        )}
        {phase === 'filter' && (
          <Button variant="primary" onClick={() => setPhase('confirm')}>
            Next
          </Button>
        )}
        {phase === 'confirm' && (
          <Button variant="primary" onClick={onDone}>
            Done
          </Button>
        )}
      </DialogFooter>
    </>
  );
}
