import { ArrowUpRight } from 'lucide-react';
import type { BalanceCheckStretch, StatementCoverage } from '@services';
import { TextButton, Tooltip } from '../../components/base';
import { countOf, formatDay, formatNumber } from '../../format/formatters';
import { classes } from '../../styles/classes';
import { CoverageBadge } from './check';

function daysBothEndsCounted({ from, to }: { from: string; to: string }): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
}

export type CoverageSectionProps = {
  year?: number;
  coverage: StatementCoverage | null;
  stretches: BalanceCheckStretch[];
  onOpenImports: (imports: BalanceCheckStretch['imports']) => void;
};

export function CoverageSection({ year, coverage, stretches, onOpenImports }: CoverageSectionProps) {
  const range = ({ from, to }: BalanceCheckStretch) =>
    `${formatDay(from, year === undefined)} - ${formatDay(to, year === undefined)}`;
  const total = stretches.reduce((sum, stretch) => sum + daysBothEndsCounted(stretch), 0);
  const covered = stretches.reduce((sum, stretch) => sum + (stretch.covered ? daysBothEndsCounted(stretch) : 0), 0);
  const gaps = stretches.filter((stretch) => !stretch.covered).length;
  const heading = year === undefined ? 'Coverage' : `Coverage ${year}`;
  return (
    <section aria-label="Coverage" className="flex flex-col gap-3 border-t border-border p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-overline text-text-muted uppercase">{heading}</h3>
        <CoverageBadge coverage={coverage} variant="soft" />
      </div>
      {coverage === null ? (
        <p className="text-text-faint">No days to check in this period.</p>
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-surface-subtle">
              {stretches.map((stretch) => {
                const told = `${range(stretch)} · ${stretch.covered ? 'Covered' : 'Gap'} (${countOf(daysBothEndsCounted(stretch), 'day')})`;
                return (
                  <Tooltip key={stretch.from} content={told}>
                    <div
                      role="img"
                      aria-label={told}
                      style={{ width: `${(daysBothEndsCounted(stretch) / total) * 100}%` }}
                      className={classes(
                        'h-full min-w-1 first:rounded-l-full last:rounded-r-full',
                        stretch.covered ? 'bg-success' : 'bg-warning-light',
                      )}
                    />
                  </Tooltip>
                );
              })}
            </div>
            <div className="font-caption font-numeric flex items-center justify-between text-text-muted">
              <span>
                {formatNumber(covered, 0)} / {formatNumber(total, 0)} days covered
              </span>
              {gaps > 0 && <span className="text-warning-text">{countOf(gaps, 'gap')}</span>}
            </div>
          </div>
          <ul className="flex flex-col gap-2">
            {stretches.map((stretch) => (
              <li key={stretch.from} className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4">
                <span
                  className={classes(
                    'font-numeric whitespace-nowrap',
                    stretch.covered ? 'text-text' : 'text-text-muted',
                  )}
                >
                  {range(stretch)}
                </span>
                {stretch.covered ? (
                  <div className="flex justify-end">
                    <Tooltip
                      content={stretch.imports.map((file) => (
                        <span key={file.id} className="block">
                          {file.file_name}
                        </span>
                      ))}
                    >
                      <TextButton
                        className="font-caption inline-flex items-center gap-1 text-right"
                        onClick={() => onOpenImports(stretch.imports)}
                      >
                        Statements
                        <ArrowUpRight className="size-3.5 shrink-0" aria-hidden />
                      </TextButton>
                    </Tooltip>
                  </div>
                ) : (
                  <span className="font-caption text-right text-text-muted">Gap</span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
