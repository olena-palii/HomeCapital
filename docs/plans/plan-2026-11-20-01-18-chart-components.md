# Plan: Chart components

Status: Approved (2026-11-20)

## Reference

[design-2026-11-20-01-18-chart-components.md](../design/design-2026-11-20-01-18-chart-components.md)

## Behaviors to test

Tracer through `DonutChart`, `tests/component/reports/DonutChart.test.tsx` (installs `recharts` 3.10.1):

1. a `DonutChart` draws one sector per slice and lists each slice name in its legend.

`formatCompactAmount`, `tests/unit/renderer/formatters.test.ts`:

2. a value below 1,000 has no unit and is rounded to a whole number: `750`, `801`, `845`.
3. values from 1,000 get `k` with one decimal, from 1,000,000 and 1,000,000,000 `M` and `B` with two: `1k`, `147.7k`, `1.22M`, `2.5B`.
4. trailing zeros and a trailing decimal separator are dropped: `150000` is `150k`, not `150.0k`.
5. a value that rounds up to the next unit uses it: `999.5` is `1k`, `999950` is `1M`.
6. `withSymbol` writes the currency symbol after a formatted amount with a space: `147.7k ₴`, `700.67 €`.
7. a negative value has an ASCII minus; zero is `0`.

`tooltipBox`, `tests/component/base/Tooltip.test.tsx`:

8. the base tooltip still has the `primary` box, `on-primary` Caption text, Small radius, and large shadow.

`ChartTooltip`, `tests/component/reports/ChartTooltip.test.tsx`:

9. shows the title in semibold and one "Label: value" line per row, in order.
10. a row with a color starts with an 8px dot of exactly that color; a row without one has no dot.
11. a title color puts a dot of that color before the title.
12. has the look of the base tooltip.

`DonutChart`:

13. legend rows are in slice order, each with a dot of the slice color, the name in `text`, and the share as `52.0%` in `text-muted`.
14. a long name is cut with "..." and does not push the share out of its column.
15. the center shows the total in compact form with the symbol (`1.22M $`) in Numeric `text-muted`.
16. sectors are filled with the slice colors and separated by a `surface` stroke.
17. hovering a sector shows the tooltip with a dot and the slice name as title, "Amount: 700.67 EUR", and "Share: 2.1%"; leaving the chart hides it.
18. from 640px wide the donut and the legend sit side by side; narrower, the legend is under the donut.
19. the donut is never smaller than 180px or larger than 260px across, and the center text fits inside the hole at both sizes.

`ToggleButton`, `tests/component/base/ToggleButton.test.tsx`:

20. shows its text and icon and has `aria-pressed` from `pressed`.
21. a click calls `onPressedChange` with the opposite of `pressed`; so do Space and Enter when it has keyboard focus.
22. not pressed, its text is `text-faint` and its icon at 35% opacity; pressed, `text` and full opacity.

`LineChart`, `tests/component/reports/LineChart.test.tsx`:

23. draws one line per entry of `lines` and one legend button per line, in order, all pressed.
24. each legend button shows a sample of its line in the line color, dashed for a dashed line.
25. the X axis shows the point labels and the Y axis compact amounts without currency (`50k`).
26. every point has a solid dot of its line color.
27. hovering a point shows the tooltip with the point label as title and one row per line in legend order: dot, name, `formatAmount` and the currency code.
28. clicking a legend button hides its line and removes it from the tooltip; clicking again shows it.
29. with every line hidden the axes stay, no line is drawn, and hovering shows no tooltip.
30. one point draws a dot per line and no segments.

Gallery, `tests/component/gallery.test.tsx`:

31. the Reports tab shows the donut, line chart, and tooltip examples listed in the design.

## Out of scope

- Report sections (title, export button, note, loading, empty state), report tables, Export PNG and Export CSV: the item "Report page pattern".
- The Expenses report page, loading report data through `window.api`, and mapping backend rows to chart props: the item "Expenses report".
- The bar chart of Top 10 Categories: Release 7.
- Currency symbols in tooltips and tables.
