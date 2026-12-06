import { chartFallbackPalette, chartSeriesColors } from '../../styles/chart-colors';
import { classes } from '../../styles/classes';
import { Section } from '../chrome';

const surfaceRoles = [
  { name: 'surface', bg: 'bg-surface border border-border' },
  { name: 'surface-muted', bg: 'bg-surface-muted border border-border' },
  { name: 'surface-subtle', bg: 'bg-surface-subtle border border-border' },
  { name: 'surface-elevated', bg: 'bg-surface-elevated border border-border' },
  { name: 'border', bg: 'bg-border' },
  { name: 'border-strong', bg: 'bg-border-strong' },
  { name: 'border-hover', bg: 'bg-border-hover' },
  { name: 'neutral-halo', bg: 'bg-neutral-halo' },
] as const;

const inkRoles = [
  { name: 'heading', bg: 'bg-heading' },
  { name: 'ink', bg: 'bg-ink' },
  { name: 'primary', bg: 'bg-primary' },
  { name: 'primary-hover', bg: 'bg-primary-hover' },
  { name: 'action', bg: 'bg-action' },
  { name: 'action-hover', bg: 'bg-action-hover' },
  { name: 'on-action', bg: 'bg-on-action border border-border' },
  { name: 'text', bg: 'bg-text' },
  { name: 'text-secondary', bg: 'bg-text-secondary' },
  { name: 'text-muted', bg: 'bg-text-muted' },
  { name: 'text-faint', bg: 'bg-text-faint' },
  { name: 'focus', bg: 'bg-focus' },
] as const;

const semanticGroups = [
  [
    { name: 'accent', bg: 'bg-accent' },
    { name: 'accent-strong', bg: 'bg-accent-strong' },
  ],
  [
    { name: 'info-soft', bg: 'bg-info-soft border border-info-border' },
    { name: 'info-text', bg: 'bg-info-text' },
  ],
  [
    { name: 'success', bg: 'bg-success' },
    { name: 'success-light', bg: 'bg-success-light' },
    { name: 'success-soft', bg: 'bg-success-soft border border-success-border' },
    { name: 'success-strong', bg: 'bg-success-strong' },
    { name: 'success-text', bg: 'bg-success-text' },
    { name: 'success-halo', bg: 'bg-success-halo' },
  ],
  [
    { name: 'warning', bg: 'bg-warning' },
    { name: 'warning-light', bg: 'bg-warning-light' },
    { name: 'warning-soft', bg: 'bg-warning-soft border border-warning-border' },
    { name: 'warning-text', bg: 'bg-warning-text' },
    { name: 'warning-medium', bg: 'bg-warning-medium' },
    { name: 'on-warning', bg: 'bg-on-warning' },
    { name: 'warning-halo', bg: 'bg-warning-halo' },
  ],
  [
    { name: 'danger', bg: 'bg-danger' },
    { name: 'danger-light', bg: 'bg-danger-light' },
    { name: 'danger-soft', bg: 'bg-danger-soft border border-danger-border' },
    { name: 'danger-text', bg: 'bg-danger-text' },
    { name: 'danger-strong', bg: 'bg-danger-strong' },
    { name: 'danger-halo', bg: 'bg-danger-halo' },
  ],
] as const;

const textStyles = [
  { name: 'font-display', className: 'font-display text-heading', sample: 'Grand Capital 2026' },
  { name: 'font-title', className: 'font-title text-text', sample: 'Expenses' },
  { name: 'font-heading', className: 'font-heading text-heading', sample: 'Add Expense' },
  { name: 'font-subheading', className: 'font-subheading text-heading', sample: 'Spending by category' },
  { name: 'font-label', className: 'font-label text-text', sample: 'Original Amount' },
  { name: 'font-body', className: 'font-body text-text', sample: 'Weekly groceries at the market and the supermarket' },
  { name: 'font-caption', className: 'font-caption text-text-muted', sample: '248 matching records' },
  { name: 'font-overline', className: 'font-overline text-text-muted', sample: 'Expenses' },
  { name: 'font-numeric', className: 'font-numeric text-text', sample: '32,919.92 EUR  2026-11-21' },
] as const;

function Swatch({
  label,
  code,
  className,
  color,
}: {
  label: string;
  /** What the color is in code, under the label, when the label is not that already. */
  code?: string;
  className?: string;
  color?: string;
}) {
  return (
    <div className="flex w-36 flex-col gap-1.5">
      <div className={classes('h-10 rounded-md', className)} style={color ? { backgroundColor: color } : undefined} />
      <div className="font-caption flex flex-col">
        <span className="text-text-secondary">{label}</span>
        {code && <span className="text-text-muted">{code}</span>}
      </div>
    </div>
  );
}

/** The name of a chart color in code: `chart-blue` of `var(--chart-blue)`. */
function chartCode(color: string): string {
  return color.replace(/^var\(--(.+)\)$/, '$1');
}

/** Color roles from styles/index.css and chart colors from styles/chart-colors.ts. */
export function ColorsPage() {
  return (
    <div className="flex flex-col gap-8">
      <Section title="Surfaces and borders">
        {surfaceRoles.map((role) => (
          <Swatch key={role.name} label={role.name} className={role.bg} />
        ))}
      </Section>

      <Section title="Text and primary">
        {inkRoles.map((role) => (
          <Swatch key={role.name} label={role.name} className={role.bg} />
        ))}
      </Section>

      <Section title="Semantic roles" className="flex-col items-start gap-4">
        {semanticGroups.map((group) => (
          <div key={group[0].name} className="flex flex-wrap items-center gap-3">
            {group.map((role) => (
              <Swatch key={role.name} label={role.name} className={role.bg} />
            ))}
          </div>
        ))}
      </Section>

      <Section title="Chart fallback palette">
        {chartFallbackPalette.map((color, index) => (
          <Swatch key={color} label={`Series ${index + 1}`} code={chartCode(color)} color={color} />
        ))}
      </Section>

      <Section title="Chart fixed series">
        {Object.entries(chartSeriesColors).map(([name, color]) => (
          <Swatch key={name} label={name} code={chartCode(color)} color={color} />
        ))}
      </Section>
    </div>
  );
}

/** Text styles from styles/index.css. */
export function TypographyPage() {
  return (
    <Section title="Text styles" className="flex-col items-stretch gap-4">
      {textStyles.map(({ name, className, sample }) => (
        <div key={name} className="flex items-baseline gap-6 border-b border-border pb-3">
          <span className="font-numeric w-36 shrink-0 text-text-muted">{name}</span>
          <span className={className}>{sample}</span>
        </div>
      ))}
    </Section>
  );
}
