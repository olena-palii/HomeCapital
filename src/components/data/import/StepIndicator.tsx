import { Fragment } from 'react';
import { ChevronRight, CircleCheckBig } from 'lucide-react';
import { classes } from '../../../styles/classes';

/** How a step is drawn: the one shown, one passed, or one still ahead. */
export type StepState = 'current' | 'done' | 'future';

export type StepIndicatorProps = {
  /** The steps in order, each with its name and state. */
  steps: { name: string; state: StepState }[];
};

const circles: Record<StepState, string> = {
  current: 'bg-primary text-on-primary',
  done: 'bg-success text-on-primary',
  future: 'border border-border text-text-muted',
};

/** The steps of the statement wizard and of its step view ([user-interface.md 4.5](../../../../docs/design/user-interface.md#45-csv-import-wizard)). */
export function StepIndicator({ steps }: StepIndicatorProps) {
  return (
    // In the narrowest window the dialog is a little narrower than the steps with their names: the steps stand closer
    // (8px instead of 12px), so every name still shows whole.
    <div className="@container">
      <ol aria-label="Import steps" className="flex items-center justify-center gap-2 @lg:gap-3">
        {steps.map((step, index) => (
          <Fragment key={step.name}>
            {/* Only the order: the circles show the state. */}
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
