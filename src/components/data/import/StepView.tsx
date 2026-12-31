import { useState } from 'react';
import { missingGroups, missingRequired } from '../../../csv';
import type { CommissionPayer, FieldGroup, ImportMode, StepRows } from '../../../csv';
import { FileText } from 'lucide-react';
import { Button, DialogBody, DialogFooter, EmptyState, TextInput } from '../../base';
import { withCalculated } from './calculation';
import { FilterStep } from './FilterStep';
import { calculatedKeys, commissionFits, commissionOffered, nameIssue, payerOf } from './formatSteps';
import type { StepSetup } from './formatSteps';
import { MapStep } from './MapStep';
import type { WizardField } from './MapStep';
import { StepIndicator } from './StepIndicator';
import { bodyOfAtLeast300pxDialogClass } from './wizardBody';
import { StepPreview } from './StepPreview';
import type { PreviewAmounts } from './StepPreview';

const phases = [
  { phase: 'map', name: 'Map' },
  { phase: 'filter', name: 'Filter' },
  { phase: 'confirm', name: 'Preview' },
] as const;

type Phase = (typeof phases)[number]['phase'];

export type StepViewProps = {
  fields: WizardField[];
  rows: string[][];
  hasFile: boolean;
  setup: StepSetup;
  onChange: (setup: StepSetup) => void;
  others: string[];
  taken: StepRows;
  checkRequired?: boolean;
  oneOf?: FieldGroup[];
  mode?: ImportMode;
  context?: Record<string, unknown>;
  onBack: () => void;
  onDone: () => void;
  previewAmounts?: PreviewAmounts;
};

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
  const [issuesShown, setIssuesShown] = useState(false);
  const current = phases.findIndex((each) => each.phase === phase);
  const amountKey = fields.find((field) => field.amount)?.key;
  const issue = nameIssue(setup.name, others);
  const payer = payerOf(setup, fields, context);
  const fieldsBesidesInstitution = fields.filter((field) => !field.institution);
  const modeAskingOneOf = mode && {
    ...mode,
    needs: oneOf.length > 0 ? [oneOf] : [],
    message: oneOf
      .map((group) => {
        const labels = group.fields.map((key) => fields.find((field) => field.key === key)?.label ?? key);
        return `Please map at least one ${group.name} field: ${labels.join(', ')}`;
      })
      .join(' '),
  };
  const given = withCalculated(setup.fixed, setup.calculated);
  const missing =
    (checkRequired && missingRequired(setup.mapping, fieldsBesidesInstitution, given).length > 0) ||
    missingGroups(setup.mapping, fieldsBesidesInstitution, oneOf, given).length > 0;
  const amountComesFromColumns =
    amountKey !== undefined && [...Object.values(setup.mapping), ...calculatedKeys(setup)].includes(amountKey);

  return (
    <>
      <DialogBody>
        <div className={bodyOfAtLeast300pxDialogClass}>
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
                error={issuesShown ? issue : undefined}
                onChange={(name) => onChange({ ...setup, name })}
              />
              <MapStep
                recordName="statement"
                fields={fieldsBesidesInstitution}
                oneOf={oneOf}
                mode={modeAskingOneOf}
                rows={rows}
                mapping={setup.mapping}
                fixed={setup.fixed}
                held={setup.held}
                calculated={setup.calculated}
                context={context}
                onChange={(mapping, fixed, held, calculated) =>
                  onChange({ ...setup, mapping, fixed, held, calculated })
                }
                checked={issuesShown}
              />
            </div>
          )}
          {phase === 'filter' && (
            <div className="flex flex-col gap-4">
              <h3 className="font-subheading text-heading">{setup.name}</h3>
              <FilterStep
                rows={rows}
                sign={amountComesFromColumns ? setup.sign : undefined}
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
            onClick={() => (issue !== undefined || missing ? setIssuesShown(true) : setPhase('filter'))}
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
