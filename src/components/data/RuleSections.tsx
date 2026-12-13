import { CutText } from '../base';
import { LevelBadge } from './LevelBadge';

export type RuleLinesSectionProps = {
  /** Heading of the section: "Conditions". */
  title: string;
  /** The lines, in order: `Description contains "SILPO"`. */
  lines: string[];
  /** Shown while the section has no lines: "No conditions". */
  emptyText: string;
};

/** The box of lines of a rule, as the card of a proposal draws the conditions of its rules. */
function Lines({ lines }: { lines: string[] }) {
  return (
    <ul className="flex flex-col gap-1.5 rounded-md border border-border bg-surface px-3 py-2">
      {lines.map((line, index) => (
        <li key={`${index}-${line}`} className="font-caption min-w-0 break-words text-text">
          {line}
        </li>
      ))}
    </ul>
  );
}

/**
 * A section of the details of a rule that is a list of lines, as many as the rule has: its conditions, or its
 * results.
 */
export function RuleLinesSection({ title, lines, emptyText }: RuleLinesSectionProps) {
  return (
    <section aria-label={title} className="flex flex-col gap-3 border-t border-border p-5">
      <h3 className="font-overline text-text-muted uppercase">{title}</h3>
      {lines.length === 0 ? <p className="text-text-faint">{emptyText}</p> : <Lines lines={lines} />}
    </section>
  );
}

/** One match of a built-in rule as its card shows it. */
export type RuleMatchItem = {
  /** `Exact match`, `Close match`. */
  label: string;
  /** The level the match always gives; none for a match whose level depends on what is found. */
  level?: 'sure' | 'suggestion';
  /** What the match takes, a line each: `Within 2 days`. */
  lines: string[];
};

export type RuleMatchesSectionProps = { matches: RuleMatchItem[] };

/** The section Matches of the details of a built-in rule: a card per match with its level and its limits. */
export function RuleMatchesSection({ matches }: RuleMatchesSectionProps) {
  return (
    <section aria-label="Matches" className="flex flex-col gap-3 border-t border-border p-5">
      <h3 className="font-overline text-text-muted uppercase">Matches</h3>
      <div className="flex flex-col gap-2">
        {matches.map((match) => (
          <div
            key={match.label}
            role="group"
            aria-label={match.label}
            className="flex flex-col gap-2 rounded-md border border-border bg-surface-muted p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <CutText className="font-label text-heading">{match.label}</CutText>
              {match.level && <LevelBadge level={match.level} />}
            </div>
            {match.lines.length > 0 && <Lines lines={match.lines} />}
          </div>
        ))}
      </div>
    </section>
  );
}
