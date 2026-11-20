import type { ReactNode } from 'react';
import { CircleAlert, CircleCheckBig } from 'lucide-react';
import { classes } from '../../../styles/classes';
import { Spinner } from '../../base';

export type ResultPanelProps = {
  /** `running` while the import runs: a spinner in place of the icon, in grey. */
  kind: 'running' | 'success' | 'error';
  title: string;
  /** The details under the title, one line each. */
  children: ReactNode;
};

const looks = {
  running: {
    box: 'border-border bg-surface-muted',
    icon: null,
    iconColor: '',
    text: 'text-text-muted',
    title: 'text-heading',
  },
  success: {
    box: 'border-success-border bg-success-soft',
    icon: CircleCheckBig,
    iconColor: 'text-success',
    text: 'text-success-text',
    title: 'text-success-text',
  },
  error: {
    box: 'border-danger-border bg-danger-soft',
    icon: CircleAlert,
    iconColor: 'text-danger',
    text: 'text-danger-strong',
    title: 'text-danger-strong',
  },
};

/**
 * The import while it runs and its outcome: a large icon (a spinner while it runs), the title, and the details under
 * it, centered in a box tinted in the color of the outcome. An error is announced as an alert, a success as status;
 * while it runs, the spinner is the status.
 */
export function ResultPanel({ kind, title, children }: ResultPanelProps) {
  const look = looks[kind];
  const Icon = look.icon;
  return (
    <div
      role={{ running: undefined, success: 'status', error: 'alert' }[kind]}
      className={classes('flex flex-col items-center gap-3 rounded-lg border px-6 py-8 text-center', look.box)}
    >
      {Icon ? <Icon className={classes('size-12', look.iconColor)} aria-hidden /> : <Spinner className="size-12" />}
      <p className={classes('font-heading', look.title)}>{title}</p>
      <div className={classes('font-body flex flex-col gap-1', look.text)}>{children}</div>
    </div>
  );
}
