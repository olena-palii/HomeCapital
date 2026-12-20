import { CircleAlert, CircleCheck, Clock, ListChecks, Sparkles } from 'lucide-react';
import { StatusBadge } from '../base';

export type ProposalLevel = 'sure' | 'suggestion' | 'choice' | 'conflict' | 'unmatched';

export type LevelBadgeProps = {
  level: ProposalLevel;
  variant?: 'dot' | 'soft';
};

export function LevelBadge({ level, variant = 'dot' }: LevelBadgeProps) {
  if (level === 'sure') return <StatusBadge kind="success" icon={CircleCheck} label="Sure" variant={variant} />;
  if (level === 'conflict') return <StatusBadge kind="error" icon={CircleAlert} label="Conflict" variant={variant} />;
  if (level === 'choice') return <StatusBadge kind="warning" icon={ListChecks} label="Choice" variant={variant} />;
  if (level === 'unmatched') return <StatusBadge kind="neutral" icon={Clock} label="Unmatched" variant={variant} />;
  return <StatusBadge kind="warning" icon={Sparkles} label="Suggestion" variant={variant} />;
}
