# Design: Chart components

Status: Approved (2026-11-20)

## Problem

The Expenses report of Release 6 shows a donut chart of spending by category and a line chart of yearly spending, and both use one chart tooltip ([user-interface.md 4.7](user-interface.md#47-report-page), [6.1](user-interface.md#61-reports-expenses)). None of it exists yet, so the charts are built first as components that the report page fills with backend results, and shown in the gallery.

## Public interface

Three components in `src/components/reports/`, one in `src/components/base/`, and one formatter. The components take numbers and colors as props and format the values themselves through `src/format/formatters.ts`.

### `formatCompactAmount`

```ts
/**
 * Amount shortened to thousands, millions, or billions: `801`, `1k`, `147.7k`, `1.22M`, `2.5B`.
 * @param value - the amount.
 */
export function formatCompactAmount(value: number): string;
```

- Unit: `k` from 1,000, `M` from 1,000,000, `B` from 1,000,000,000; below 1,000 the number has no unit.
- Decimals: none below 1,000 (`801`), one in `k` (`147.7k`), two in `M` and `B` (`1.22M`), set in `formatConfigs.compactUnits`; trailing zeros and a trailing decimal separator dropped: `150k`, `1.5M`.
- The unit is chosen after rounding, so a value that rounds up to the next unit uses it: `999.5` is `1k` and `999,950` is `1M`, not `1,000k`.
- Separators from `formatConfigs`; a negative value has an ASCII minus, as in `formatNumber`.

Used for the donut center (with `withSymbol`) and the Y axis of the line chart (without a symbol).

### `withSymbol`

```ts
/** A formatted amount with the currency symbol after a space: `147.7k ₴`, `700.67 €`. */
export function withSymbol(amount: string, symbol: string): string;
```

The one place that puts the currency symbol next to an amount, full (`withSymbol(formatAmount(value), symbol)`) or compact (`withSymbol(formatCompactAmount(value), symbol)`).

### `ChartTooltip`

```ts
export type ChartTooltipRow = {
  /** Color of the 8px dot before the row; no dot without it. */
  color?: string;
  label: string;
  /** Already formatted, for example `1,234.56 €`. */
  value: string;
};

export type ChartTooltipProps = {
  title: string;
  /** Color of a dot before the title, for example the slice of a donut. */
  titleColor?: string;
  rows: ChartTooltipRow[];
};

export function ChartTooltip(props: ChartTooltipProps): JSX.Element;
```

- The look of every tooltip: `tooltipBox` (below). Title semibold; rows as "Label: value".
- Pure presentation. Each chart renders it as the `content` of the Recharts `Tooltip`, with `offset` `popupSpacing.tooltipOffset` (S) and no animation; Recharts makes it follow the cursor and flips it to the side that has room.

### `DonutChart`

```ts
export type DonutSlice = {
  key: string;
  name: string;
  /** Every slice has a color; the page gives "Other" `chartSeriesColors.other`. */
  color: string;
  amount: number;
  /** Percentage of the total, 0–100. */
  share: number;
};

export type DonutChartProps = {
  /** In the order to draw, largest first, as the backend returns them. */
  slices: DonutSlice[];
  /** Total of every slice, from the backend. */
  total: number;
  /** Currency symbol for the center and the tooltip amounts, for example `€`. */
  currencySymbol: string;
};

export function DonutChart(props: DonutChartProps): JSX.Element;
```

- **Layout** (container query on the component width): from 640px, two equal columns with the donut centered in the left one and the legend in the right one; below 640px, the donut on top and the legend under it.
- **Donut**: square, 70% of its column, at least 180px and at most 260px, measured with `ResponsiveContainer`. Inner radius 45%, outer 100%. Slices start at 3 o'clock and go counterclockwise (the Recharts defaults `startAngle` 0, `endAngle` 360), with no gap and a 2px `surface` stroke between them. Hovering a slice changes nothing but the tooltip.
- **Center**: `withSymbol(formatCompactAmount(total), currencySymbol)`, Numeric, `text-muted`, one line, drawn under the chart so a tooltip over the center covers it; the font size follows the donut size from about 11.7px at 180px to 18px at 260px, so the text fits also where Chromium rounds glyph advances to whole pixels (Linux); the longest text, such as `999.99M Kč`, fits inside the hole at 180px (container query units).
- **Legend**: a list in two columns filled row by row: an 8px dot in the slice color, the name in Body `text` (cut with "..." when it does not fit, with the whole name in a `Tooltip` from `components/base`), the share `formatPercent` in Numeric `text-muted` at the right of its column.
- **Tooltip**: title the slice name with its color dot; rows "Amount: `withSymbol(formatAmount(amount), currencySymbol)`" and "Share: `formatPercent`". The tooltip may leave the donut box (`allowEscapeViewBox` on both axes) so it fits next to a small donut.

### `LineChart`

```ts
export type ChartLine = {
  /** Key of the line's value in `ChartPoint.values`. */
  key: string;
  name: string;
  color: string;
  dashed?: boolean;
};

export type ChartPoint = {
  /** Label on the X axis and the tooltip title, for example the year. */
  label: string;
  values: Record<string, number>;
};

export type LineChartProps = {
  /** In legend order. */
  lines: ChartLine[];
  points: ChartPoint[];
  /** Currency symbol for the tooltip amounts, for example `€`. */
  currencySymbol: string;
};

export function LineChart(props: LineChartProps): JSX.Element;
```

- **Legend**: a row of `ToggleButton`s above the chart, one per line in order, each with a sample of its line (18px, its color, solid or dashed). Every line is visible at first. The component keeps which lines are hidden; any number of them, all included, can be hidden. A hidden line is not drawn and not in the tooltip; with all hidden, the axes and grid stay and no tooltip shows.
- **Chart**: full width, 320px high (`ResponsiveContainer`).
  - Straight lines (`type="linear"`), 2px; dashed lines `6 4`.
  - A solid dot of the line color, radius 3px, on every point; radius 4.5px on the hovered point.
  - Grid lines horizontal and vertical, dashed `3 3`, `border` at 60% opacity. Axes `border`, solid; axis labels Caption `text-muted`.
  - X axis: `label` of each point. Y axis: `formatCompactAmount(value)`, without currency.
  - Hover: a vertical `border` line at the hovered point.
- **Tooltip**: title the point label; one row per visible line in legend order: its color dot, its name, `withSymbol(formatAmount(value), currencySymbol)`.

### Currency symbol of the selected currency

The symbol comes with each default currency of the selection (`selection.currencies`, `{ code, symbol, disabled }`). `App` passes the symbol of the selected currency to the page in its scope, as it does for data pages, and a report page passes it to the charts: `<DonutChart currencySymbol={scope.currencySymbol} ... />`.

### Changes in `src/components/base/` and `src/styles/`

- `ToggleButton` (new, `src/components/base/ToggleButton.tsx`), on Radix `Toggle`:

  ```ts
  export type ToggleButtonProps = {
    pressed: boolean;
    onPressedChange: (pressed: boolean) => void;
    children: ReactNode;
    /** Shown before the text, for example a line sample. */
    icon?: ReactNode;
  };
  ```

  Label style, `surface` background, `border-strong` border, Small radius, `surface-subtle` on hover, focus ring. Pressed: `text` text, icon as is. Not pressed: `text-faint` text, icon at 35% opacity. `aria-pressed` from Radix.

- `src/styles/classes.ts`: `tooltipBox`, the look of every tooltip (`font-caption rounded-sm bg-primary px-3 py-2 text-on-primary shadow-lg`). `Tooltip` uses it with its own `z-50 max-w-xs`.

## Data model

No change. The currency symbol comes from the existing `currencies.symbol`.

## Module shape

- `src/components/reports/`: `ChartTooltip.tsx`, `DonutChart.tsx`, `LineChart.tsx`, `index.ts` exporting them and their types. The folder is new; `src/README.md` already lists it.
- `src/components/base/ToggleButton.tsx`, exported from `base/index.ts`.
- `src/format/formatters.ts`: `formatCompactAmount`, `withSymbol`; `src/format/configs.ts`: `compactUnits`.
- New dependency `recharts` `~3.10.1`. Recharts is imported only in `components/reports`.
- No animation in any chart (`isAnimationActive={false}`): an exported PNG never catches a chart half drawn, and tests do not wait for it.
- Gallery, Reports page (`src/gallery/pages/Reports.tsx`), with sample data:
  - Donut: 6 categories (`147.7k ₴`); 14 categories as 9 and "Other" (`1.22M $`); one category (`845 Kč`); names over 40 characters; in a 400px frame.
  - Line chart: 5 lines over 6 years; one year; all amounts zero; 15 years.
  - Tooltip alone: with a title dot and row dots; without dots; with a long name.
- [user-interface.md](user-interface.md) changes:
  - 1.4: a row "Compact amount" with the rule of `formatCompactAmount`.
  - 4.7 Charts: grid lines horizontal and vertical, dashed `border` at 60% opacity; axes solid `border`.
  - 6.1 Donut: total in the center in compact form with the currency symbol, `text-muted`; legend share `text-muted`; layout and sizes above.
  - 6.1 Expense History: legend buttons as `ToggleButton` with a line sample; straight lines with solid dots.
  - 8 Roadmap: the item "Chart components" first in Release 6; the chart tooltip moves to it from "Report page pattern".

## Boundaries

- [src/README.md](../../src/README.md): `components/` know nothing of the app; `components/reports` is built from `components/base`; Radix only in `base` (so `ToggleButton` lives there). Recharts is imported only in `components/reports`; this rule is added to the README.
- Colors only through role classes and CSS variables of `styles/index.css` (`var(--color-border)` for chart strokes); series colors come in props from `styles/chart-colors.ts` or the backend.
- Values only through `format/formatters.ts`, including the new `formatCompactAmount`.
- Every new component and state is in the gallery in the same commit.
