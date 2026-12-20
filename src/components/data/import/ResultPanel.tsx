import type { ReactNode } from 'react';
import { CircleAlert, CircleCheckBig } from 'lucide-react';
import { classes } from '../../../styles/classes';
import { Spinner } from '../../base';

export type ResultPanelProps = {
  kind: 'running' | 'success' | 'error';
  title: string;
  children: ReactNode;
};

const announcedAs = { running: undefined, success: 'status', error: 'alert' } as const;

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
    text: 'text-danger-text',
    title: 'text-danger-text',
  },
};

export function ResultPanel({ kind, title, children }: ResultPanelProps) {
  const look = looks[kind];
  const Icon = look.icon;
  return (
    <div
      role={announcedAs[kind]}
      className={classes('flex flex-col items-center gap-3 rounded-lg border px-6 py-8 text-center', look.box)}
    >
      {Icon ? <Icon className={classes('size-12', look.iconColor)} aria-hidden /> : <Spinner className="size-12" />}
      <p className={classes('font-heading', look.title)}>{title}</p>
      <div className={classes('font-body flex flex-col gap-1', look.text)}>{children}</div>
    </div>
  );
}
