import { Check, SquarePen } from 'lucide-react';
import { Button, CutText } from '../base';
import { LevelBadge } from './LevelBadge';
import { LinkedItemCard } from './TransactionRecordsSection';

/** One match of a proposal as its card shows it. */
export type ProposalMatchItem = {
  /** Tells the cards apart. */
  key: string;
  /** The result: `Expense · Groceries`, `Ignore`. */
  label: string;
  level: 'sure' | 'suggestion' | 'choice';
  /** The conditions of its rules, a line each: `Description contains "SILPO"`. */
  lines: string[];
  /** The names of its rules: `Silpo groceries, Silpo-Food counterparty`. */
  rules: string;
  /** Whether Edit opens the record of the match: none for Ignore and for a match with a target. */
  editable: boolean;
  /**
   * The other transaction a built-in rule found: its account, its date, its amount, and its description, with an
   * arrow that opens it.
   */
  target?: { account: string; date: string; amount: string; description: string | null; onOpen?: () => void };
};

/** Why an approved or ignored transaction is asked about again: the last import that changed it. */
export type ProposalChange = {
  /** The time of the import, as the page shows times. */
  time: string;
  /** The fields it wrote, a line each: `Description: SILPO => UBER`. */
  lines: string[];
};

export type ProposalSectionProps = {
  /** What the heading adds after `Proposal ·` for several matches: `3 options`, `Several matches`; none for one. */
  options?: string;
  /** Of a review of the bank: `Changed by the bank`, before the matches; the section may then have no match. */
  change?: ProposalChange;
  matches: ProposalMatchItem[];
  /** Whether Approve and Edit of every match are disabled: during a write, and until the proposal loads after it. */
  disabled?: boolean;
  onApprove: (match: ProposalMatchItem) => void;
  onEdit: (match: ProposalMatchItem) => void;
};

/**
 * The section Proposal of the details of a transaction: the change of a review of the bank, then a card per match, in
 * the order given, with its result and level, the lines of the conditions of its rules, each with a check, the names
 * of its rules, and Approve and Edit.
 */
export function ProposalSection({
  options,
  change,
  matches,
  disabled = false,
  onApprove,
  onEdit,
}: ProposalSectionProps) {
  return (
    <section aria-label="Proposal" className="flex flex-col gap-3 border-t border-border p-5">
      {change && (
        <div role="group" aria-label="Changed by the bank" className="flex flex-col gap-1">
          <span className="flex min-w-0 items-baseline justify-between gap-2">
            <span className="font-label text-heading">Changed by the bank</span>
            <span className="font-numeric font-caption whitespace-nowrap text-text-muted">{change.time}</span>
          </span>
          <ul className="flex flex-col">
            {change.lines.map((line) => (
              <li key={line} className="font-caption break-words text-text">
                {line}
              </li>
            ))}
          </ul>
        </div>
      )}
      {matches.length > 0 && (
        <h3 className="font-overline text-text-muted uppercase">{options ? `Proposal · ${options}` : 'Proposal'}</h3>
      )}
      <ul className="flex flex-col gap-2">
        {matches.map((match) => (
          <li
            key={match.key}
            aria-label={match.label}
            className="flex flex-col gap-2 rounded-md border border-border bg-surface-muted p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <CutText className="font-label text-heading">{match.label}</CutText>
              <LevelBadge level={match.level} />
            </div>
            {match.lines.length > 0 && (
              <ul className="flex flex-col gap-1.5 rounded-md border border-border bg-surface px-3 py-2">
                {match.lines.map((line, index) => (
                  <li key={`${index}-${line}`} className="flex items-start justify-between gap-2">
                    <span className="font-caption min-w-0 break-words text-text">{line}</span>
                    <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                  </li>
                ))}
              </ul>
            )}
            <CutText className="font-caption text-text-muted">{match.rules}</CutText>
            {match.target && (
              <LinkedItemCard
                kind={match.target.account}
                label={match.target.date}
                amount={match.target.amount}
                description={match.target.description}
                surface="surface"
                onOpen={match.target.onOpen}
              />
            )}
            <div className="flex items-center gap-2 pt-0.5">
              <Button variant="success" icon={Check} disabled={disabled} onClick={() => onApprove(match)}>
                Approve
              </Button>
              {match.editable && (
                <Button variant="secondary" icon={SquarePen} disabled={disabled} onClick={() => onEdit(match)}>
                  Edit
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
