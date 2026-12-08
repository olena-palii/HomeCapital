import { CircleAlert, CircleCheck, Clock, ListChecks, Sparkles } from 'lucide-react';
import { StatusBadge } from '../base';

/**
 * How sure a proposal is: Sure, Suggestion, Choice for several results of agreeing rules, Conflict for rules that do
 * not agree, Unmatched for none.
 */
export type ProposalLevel = 'sure' | 'suggestion' | 'choice' | 'conflict' | 'unmatched';

export type LevelBadgeProps = {
  level: ProposalLevel;
  /** `dot` in a table and on a card, `soft` where the badge stands alone. */
  variant?: 'dot' | 'soft';
};

/**
 * The level of a rule or of a proposal as a status badge: green Sure, amber Suggestion and Choice, red Conflict, gray
 * Unmatched.
 */
export function LevelBadge({ level, variant = 'dot' }: LevelBadgeProps) {
  if (level === 'sure') return <StatusBadge kind="success" icon={CircleCheck} label="Sure" variant={variant} />;
  if (level === 'conflict') return <StatusBadge kind="error" icon={CircleAlert} label="Conflict" variant={variant} />;
  if (level === 'choice') return <StatusBadge kind="warning" icon={ListChecks} label="Choice" variant={variant} />;
  if (level === 'unmatched') return <StatusBadge kind="neutral" icon={Clock} label="Unmatched" variant={variant} />;
  return <StatusBadge kind="warning" icon={Sparkles} label="Suggestion" variant={variant} />;
}
