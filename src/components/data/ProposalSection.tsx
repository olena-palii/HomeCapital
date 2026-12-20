import { Check, SquarePen } from 'lucide-react';
import { Button, CutText } from '../base';
import { LevelBadge } from './LevelBadge';
import { LinkedItemCard } from './TransactionRecordsSection';

export type ProposalMatchItem = {
  key: string;
  label: string;
  level: 'sure' | 'suggestion' | 'choice';
  lines: string[];
  rules: string;
  editable: boolean;
  target?: { account: string; date: string; amount: string; description: string | null; onOpen?: () => void };
};

export type ProposalChange = {
  time: string;
  lines: string[];
};

export type ProposalSectionProps = {
  options?: string;
  change?: ProposalChange;
  matches: ProposalMatchItem[];
  disabled?: boolean;
  onApprove: (match: ProposalMatchItem) => void;
  onEdit: (match: ProposalMatchItem) => void;
};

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
