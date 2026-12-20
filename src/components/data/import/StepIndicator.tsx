import { Fragment } from 'react';
import { ChevronRight, CircleCheckBig } from 'lucide-react';
import { classes } from '../../../styles/classes';

export type StepState = 'current' | 'done' | 'future';

export type StepIndicatorProps = {
  steps: { name: string; state: StepState }[];
};

const circles: Record<StepState, string> = {
  current: 'bg-primary text-on-primary',
  done: 'bg-success text-on-primary',
  future: 'border border-border text-text-muted',
};

export function StepIndicator({ steps }: StepIndicatorProps) {
  return (
    <div className="@container">
      <ol aria-label="Import steps" className="flex items-center justify-center gap-2 @lg:gap-3">
        {steps.map((step, index) => (
          <Fragment key={step.name}>
            {index > 0 && <ChevronRight className="size-4 shrink-0 text-text-faint" aria-hidden />}
            <li
              aria-current={step.state === 'current' ? 'step' : undefined}
              className="flex items-center gap-1.5 @lg:gap-2"
            >
              <span
                className={classes(
                  'font-label flex size-7 shrink-0 items-center justify-center rounded-full',
                  circles[step.state],
                )}
              >
                {step.state === 'done' && <CircleCheckBig className="size-4" aria-hidden />}
                {step.state !== 'done' && index + 1}
              </span>
              <span className={classes('font-label', step.state === 'future' ? 'text-text-muted' : 'text-heading')}>
                {step.name}
              </span>
            </li>
          </Fragment>
        ))}
      </ol>
    </div>
  );
}
