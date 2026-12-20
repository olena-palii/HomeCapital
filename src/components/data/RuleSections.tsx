import { CutText } from '../base';
import { LevelBadge } from './LevelBadge';

export type RuleLinesSectionProps = {
  title: string;
  lines: string[];
  emptyText: string;
};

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

export function RuleLinesSection({ title, lines, emptyText }: RuleLinesSectionProps) {
  return (
    <section aria-label={title} className="flex flex-col gap-3 border-t border-border p-5">
      <h3 className="font-overline text-text-muted uppercase">{title}</h3>
      {lines.length === 0 ? <p className="text-text-faint">{emptyText}</p> : <Lines lines={lines} />}
    </section>
  );
}

export type RuleMatchItem = {
  label: string;
  level?: 'sure' | 'suggestion';
  lines: string[];
};

export type RuleMatchesSectionProps = { matches: RuleMatchItem[] };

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
