# User Interface Guide

This document describes Home Capital from the user's point of view: what is on the screen, what each control does, and when elements appear, change, or disappear.

How this document is organized:

1. **Foundations**: colors, typography, shapes, spacing, value formats, icons, texts. Every other section refers to them by name.
2. **Components**: the building blocks (buttons, dropdowns, dialogs, message boxes) and how they behave.
3. **Application Shell**: the window, header, sidebar, and year filter.
4. **Patterns**: the shared layout and behavior of data pages, dialogs, import, export, reports, and comparisons. Patterns describe _how_ things work and contain nothing page-specific.
5. **Data Pages**: one configuration card per page with everything specific to that page.
6. **Report Pages**: the sections of each report and comparison page.
7. **Libraries Behind the UI**.
8. **Roadmap**: the planned releases and the commits in each.

---

## 1. Foundations

### 1.1 Color Palette

The interface uses a neutral gray base with a few accent colors that carry meaning. The values are those of the Tailwind v3 default palette.

**Colors are named by role.** A role says what a color is for (`surface`, `text-muted`, `danger-light`), not how it looks, so that each role can have its own value in each theme. Elsewhere in this document colors are referred to only by their roles. Hex codes appear only in this section. The only exception is a color value that the user sees as data, such as the default category color and the chart colors.

**Themes.** A theme is a set of values for the same roles, so no screen names a theme. Each theme is light or dark. [Settings](#35-settings) choose whether the app is light, dark, or follows the system, and which light and which dark theme it shows; the choice is kept after the app closes. Native controls, such as scrollbars, follow the theme too. The window opens in the background of its theme: it shows once it has painted that background, so no white window comes before the app.

| Theme    | Kind  | Look                                              |
| -------- | ----- | ------------------------------------------------- |
| Paper    | Light | Warm off-white, brown-gray text                   |
| Snow     | Light | White, neutral cool gray text                     |
| Stone    | Light | True neutral soft light, achromatic grays         |
| Linen    | Light | Warm low-glare cream                              |
| Mist     | Light | Cool blue-gray, navy primary                      |
| Sage     | Light | Green-gray, forest primary                        |
| Heather  | Light | Muted lavender-gray, deep plum-slate primary      |
| Night    | Dark  | Medium-dark grays with a slight cool tint         |
| Graphite | Dark  | True neutral medium-dark, achromatic grays        |
| Obsidian | Dark  | Deep neutral dark for high-contrast viewing       |
| Ash      | Dark  | Soft, dim neutral dark for lower-contrast viewing |
| Ink      | Dark  | Warm charcoal: the dark pair of Paper             |
| Dusk     | Dark  | Deep blue-gray: the dark pair of Mist             |
| Moss     | Dark  | Deep green-gray: the dark pair of Sage            |

Paper and Ash are the themes chosen by default. The tables below give the values of the light base (Snow) and the dark base (Night) in `src/styles/index.css`. All 14 themes are defined uniformly in `src/styles/themes.css` on top of the light or dark semantic base in `src/styles/index.css`: each theme sets only its neutral scale, elevation (`surface-elevated`), `focus` ring, and (in light themes) `overlay` tint. All semantic and status colors (`accent`, `link`, `danger`, `success`, `warning`, and `info` with all their shades) come from the light or dark base and stay the same across every theme of that kind.

In a dark theme the surfaces are dark and the texts light. `primary` is a gray lighter than the surfaces, so `on-primary` stays white on it and on the accent colors; the primary button is light with dark text (`action`), a step dimmer than white and in the tint of its theme, so it neither glares nor reads as disabled; on hover it turns lighter. Message boxes and soft status badges are a dark shade of their color with light text, the warning ones a see-through yellow over the surface; the halo of a status dot is the color of its dot at 30%, so it shows on the dark surface and the dot stands out in it. Category colors and chart colors are data and stay the same in every theme.

**Accent families.** `accent`, `danger`, `success`, and `warning` share one set of suffixes, from lightest to darkest in the light theme: `-soft`, `-light`, `-medium`, the base role, `-strong`, `-text`; `-halo` is the ring around a status dot. A family has only the shades the interface uses. `info` is a soft blue for a neutral note and has only `-soft`, `-border`, and `-text`.

#### Neutrals

| Role               | Light            | Dark             | Where it is used                                                                                               |
| ------------------ | ---------------- | ---------------- | -------------------------------------------------------------------------------------------------------------- |
| `surface`          | `#ffffff`        | `#1f1f22`        | Header bar, working area, tables, dialogs, inputs, secondary buttons                                           |
| `surface-muted`    | `#f9fafb`        | `#26262a`        | Sidebar, table header row, row hover, filter panel, comparison cards                                           |
| `surface-subtle`   | `#f3f4f6`        | `#2e2e32`        | Category badges, Total row in report tables, hidden legend buttons                                             |
| `surface-elevated` | `#ffffff`        | `#2a2a2f`        | Details panel, dropdown option lists, popovers, calendar popups                                                |
| `neutral-halo`     | `#f3f4f6`        | `#71717a` at 30% | Halo of a neutral status dot                                                                                   |
| `border`           | `#e5e7eb`        | `#3f3f46`        | Borders and dividers, row separators, sidebar item hover, future wizard steps, chart grid                      |
| `border-strong`    | `#d1d5db`        | `#52525b`        | Input, dropdown, checkbox and secondary button borders; "No" `X` icon; drop area border; neutral status badges |
| `border-hover`     | `#b4bbc5`        | `#71717a`        | Hover of clickable neutral status badges                                                                       |
| `text-faint`       | `#88909c`        | `#7d7d87`        | Placeholders, search icon, search clear icon, empty-state icon, "no change" icon, dialog close icon            |
| `text-muted`       | `#646c78`        | `#a1a1aa`        | Secondary text, percentages, inactive sidebar tab, axis labels                                                 |
| `text-secondary`   | `#4b5563`        | `#d4d4d8`        | Table header text, header icons, "no change" difference text                                                   |
| `text`             | `#374151`        | `#e4e4e7`        | Body text, labels, menu items                                                                                  |
| `primary-hover`    | `#374151`        | `#71717a`        | Hover of a pressed toggle button, of the selected day of a date field, and of the refresh pill button          |
| `primary`          | `#1f2937`        | `#52525b`        | Active menu item, selected toggles, checked checkboxes, tooltips, current wizard step                          |
| `action-hover`     | `#374151`        | `#e6e6ea`        | Hover of primary buttons                                                                                       |
| `action`           | `#1f2937`        | `#d6d6dc`        | Primary buttons, solid row icon buttons                                                                        |
| `on-action`        | `#ffffff`        | `#18181b`        | Text and icons on `action`                                                                                     |
| `heading`          | `#111827`        | `#fafafa`        | Titles and headings, active sidebar tab text                                                                   |
| `ink`              | `#1f2937`        | `#e4e4e7`        | Drawings on the surface: the column of the app mark, the Net Worth line of charts                              |
| `on-primary`       | `#ffffff`        | same             | Text and icons on dark backgrounds                                                                             |
| `overlay`          | `#000000` at 50% | `#000000` at 58% | Dimmed background behind dialogs                                                                               |
| `focus`            | `#3b82f6`        | `#60a5fa`        | Keyboard focus ring: at least 3:1 against the surfaces and `primary` of its theme                              |

#### Accents

| Role             | Light     | Dark             | Where it is used                                                                                                                    |
| ---------------- | --------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `accent`         | `#3465d8` | `#3e6bd0`        | Update button, dot on the Filters button                                                                                            |
| `accent-strong`  | `#2552c2` | `#335bb8`        | Update button hover                                                                                                                 |
| `link`           | `#2e5ec9` | `#6ba0f7`        | Text links: one blue in every light theme and one in every dark theme, whatever the `accent` of the theme is                        |
| `link-hover`     | `#224ba8` | `#93b9fa`        | Text links on hover: darker in a light theme, lighter in a dark one                                                                 |
| `danger-soft`    | `#fee2e2` | `#3a1614`        | Background of error message boxes                                                                                                   |
| `danger-halo`    | `#fee2e2` | `#cf4f4a` at 30% | Halo of a danger status dot                                                                                                         |
| `danger-border`  | `#fecaca` | `#7d2f28`        | Border of error message boxes                                                                                                       |
| `danger-light`   | `#c8322c` | `#e8847f`        | Field validation errors and the border of a field with an error, unfavorable change arrow, unfavorable difference in chart tooltips |
| `danger`         | `#bf2b26` | `#c6433e`        | Delete button, error icons, unfavorable change, danger status badges                                                                |
| `danger-strong`  | `#a3201c` | `#a83531`        | Hover of the Delete button and of clickable danger status badges                                                                    |
| `danger-text`    | `#991b1b` | `#f0aaa3`        | Title and text of error message boxes and of the failed import result, text of soft danger status badges                            |
| `success-soft`   | `#dcfce7` | `#12301f`        | Background of success message boxes                                                                                                 |
| `success-halo`   | `#dcfce7` | `#2f9f5c` at 30% | Halo of a success status dot                                                                                                        |
| `success-border` | `#bbf7d0` | `#2a6345`        | Border of success message boxes                                                                                                     |
| `success-light`  | `#39a865` | `#56c982`        | Favorable change arrow, favorable difference in chart tooltips                                                                      |
| `success`        | `#1e8246` | `#218448`        | "Yes" `Check` icon, completed wizard steps, success icons, favorable change, success status badges, Sync rates button               |
| `success-strong` | `#176b39` | `#1b6e3c`        | Hover of clickable success status badges and of the Sync rates button                                                               |
| `success-text`   | `#146c35` | `#9fd4b5`        | Title and text of success message boxes and of the successful import result, text of soft success status badges                     |
| `warning-soft`   | `#fef3c7` | `#e0a436` at 14% | Background of warning message boxes                                                                                                 |
| `warning-halo`   | `#fef3c7` | `#d69e38` at 30% | Halo of a warning status dot                                                                                                        |
| `warning-border` | `#fde68a` | `#e0a436` at 35% | Border of warning message boxes                                                                                                     |
| `warning-light`  | `#fbbf24` | `#ddad4f`        | Warning status badges                                                                                                               |
| `warning-medium` | `#e5a300` | `#d69e38`        | Hover of clickable warning status badges                                                                                            |
| `warning`        | `#b45309` | `#cd942f`        | Warning icons: mapping incomplete, unconverted amounts next to a total                                                              |
| `warning-text`   | `#78350f` | `#f0d79b`        | Title and text of warning message boxes, text of soft warning status badges                                                         |
| `on-warning`     | `#662c0b` | `#4a2f08`        | Text and icon of warning status badges                                                                                              |
| `info-soft`      | `#dbeafe` | `#14243d`        | Background of an info badge: the Average badge of a runway scenario                                                                 |
| `info-border`    | `#bfdbfe` | `#2a4a7d`        | Border of an info badge                                                                                                             |
| `info-text`      | `#1d4ed8` | `#a3c0f0`        | Text of an info badge                                                                                                               |

#### Chart Colors

**Rule:** wherever a chart shows categories, each category is drawn in **its own category color** (see [Category Colors](#category-colors)). This way a category looks the same on every report. The fallback palette below is used only for data that has no color of its own.

**Chart colors of Settings.** [Settings](#35-settings) choose how the colors below are shown, for the light and for the dark theme each, whichever theme that is. Category colors are the user's own and are drawn as chosen.

| Chart colors | Look                                                                   |
| ------------ | ---------------------------------------------------------------------- |
| Balanced     | Halfway between Soft and Vivid. The default.                           |
| Soft         | The same hues, less saturated, and a little lighter in a dark theme.   |
| Pastel       | Light tints of the same hues, the same in a light and in a dark theme. |
| Vivid        | The hex values below.                                                  |

The values of Soft, Balanced, and Pastel are in `src/styles/chart-palettes.css`.

**Fallback palette.** Colors are assigned in this order, one per series or slice, and the order starts again after the ninth color:

| Order | Name    | Hex       |
| ----- | ------- | --------- |
| 1     | Blue    | `#2563eb` |
| 2     | Red     | `#dc2626` |
| 3     | Green   | `#16a34a` |
| 4     | Mustard | `#ca8a04` |
| 5     | Purple  | `#9333ea` |
| 6     | Cyan    | `#0891b2` |
| 7     | Orange  | `#ea580c` |
| 8     | Pink    | `#db2777` |
| 9     | Indigo  | `#4f46e5` |

**Fixed series colors.** These series are not categories, so they always use the same colors:

| Name        | Hex       | Where it is used                                                                                                               |
| ----------- | --------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Gray        | `#8b929c` | Donut "Other" slice; a part without a color of its own in Year Comparison                                                      |
| Dark orange | `#ff8c00` | Total series in bar charts                                                                                                     |
| Red         | `#dc2626` | Mandatory bars/lines and Mandatory progress bar                                                                                |
| Coral       | `#fb923c` | Non-mandatory (Optional) stacked bars in Monthly Timeline and Expense History                                                  |
| Blue        | `#2563eb` | Regular bars/lines, Regular progress bar, and Fixed Essentials quadrant                                                        |
| Sky blue    | `#38bdf8` | Non-regular (One-off) stacked bars in Monthly Timeline and Expense History                                                     |
| Amber       | `#d97706` | Irregular Essentials quadrant accent                                                                                           |
| Pink        | `#db2777` | Recurring Lifestyle quadrant accent                                                                                            |
| Green       | `#16a34a` | One-off Discretionary quadrant accent                                                                                          |
| Bright blue | `#3b82f6` | First compared year (Year A) bars                                                                                              |
| Emerald     | `#10b981` | Second compared year (Year B) bars                                                                                             |
| Blue        | `#2563eb` | Active income bars and Active progress bar in Incomes Report                                                                   |
| Cyan        | `#0891b2` | Passive income bars, Dividends row, Passive progress bar, and Dividends segment in Passive Income Spotlight                    |
| Green       | `#16a34a` | Net Income stacked bars in Monthly Income Timeline and Income History, and Passive incomes segment in Passive Income Spotlight |
| Red         | `#dc2626` | Expected Tax stacked bars in Monthly Income Timeline and Income History                                                        |
| Red         | `#dc2626` | Taxes series, Withheld taxes, Tax type, and Banking fee type in Taxes & Fees Report; Taxes series in Cash Flow Report          |
| Light red   | `#f87171` | Fees series and Hidden Fee type in Taxes & Fees Report; Fees series in Cash Flow Report                                        |
| Slate       | `#94a3b8` | Direct taxes and Broker fee type in Taxes & Fees Report                                                                        |
| Cyan        | `#0891b2` | Social tax type in Taxes & Fees Report; Gross Income series in Cash Flow Report                                                |
| Orange      | `#ea580c` | Military tax type in Taxes & Fees Report                                                                                       |
| Green       | `#16a34a` | Medical tax type in Taxes & Fees Report; Net Savings series in Cash Flow Report                                                |
| Coral       | `#fb923c` | ATM fee type in Taxes & Fees Report; Expenses series in Cash Flow Report                                                       |
| Gray        | `#8b929c` | Unknown tax type and Unknown fee type in Taxes & Fees Report                                                                   |
| Blue        | `#2563eb` | Buy bars, Market Value line/bars, and Equities asset class in Investments Report; Invested series in Cash Flow Report          |
| Emerald     | `#10b981` | Liquid Cash series in Cash Flow Report                                                                                         |
| Orange      | `#ea580c` | Sell bars in Monthly Investment Timeline                                                                                       |
| Slate       | `#94a3b8` | Cost Basis line, bars, and Portfolio Structure bar in Investments Report                                                       |
| Green       | `#16a34a` | Unrealized Gain, Net Dividends, and Bonds asset class in Investments Report                                                    |
| Red         | `#dc2626` | Unrealized Loss and Trading commissions in Investments Report                                                                  |
| Light red   | `#f87171` | Service commissions in Commissions Spotlight                                                                                   |
| Purple      | `#9333ea` | REIT asset class in Investments Report                                                                                         |
| Mustard     | `#ca8a04` | Commodities asset class in Investments Report                                                                                  |
| Coral       | `#fb923c` | Cash in Capital Report                                                                                                         |
| Gray        | `#8b929c` | Unknown asset class in Investments Report                                                                                      |
| Blue        | `#2563eb` | Investments in Capital Report                                                                                                  |
| Green       | `#16a34a` | Banks in Capital Report, Market Gain in Capital Change Attribution, and Extra runway from net passive income                   |
| Red         | `#dc2626` | Market Loss in Capital Change Attribution                                                                                      |
| Slate       | `#94a3b8` | Runway without passive income in Capital Runway Scenarios                                                                      |
| Slate       | `#94a3b8` | Start and Final totals in Capital Change Attribution                                                                           |
| Ink         | `ink`     | Net Worth trend line in Capital Report, in the `ink` role of the theme                                                         |
| Amber       | `#d97706` | Borrowed debts in Debts Report, and the Debts row of Year Comparison                                                           |
| Emerald     | `#10b981` | Lent debts in Debts Report                                                                                                     |
| Slate       | `#94a3b8` | Left in Debt Progress of Debts Report                                                                                          |

#### Category Colors

Each category has its own color and its own icon, both chosen by the user. The color is shown as a swatch in the Categories table and is used for that category in all report charts. The icon, a Lucide icon from a fixed list of category icons (`Tag` when none is chosen), is shown in the category color, mixed with 35% black in the light theme so light colors stay visible, before the category name in the category badges (16px), whose background is a soft tint of the color, 24% of it over `surface` in both themes: the Category column of Expenses and Incomes, and the Name column of Categories and Income Categories. The Icon column of Categories and Income Categories shows the icon alone in `text-secondary` (20px), as the Icon field does. The built-in Unknown has no icon in a badge and keeps the `surface-subtle` background. Reports, chart legends, and the category dropdowns and filters show the color as a dot.

#### Fixed Value Badges

A value of a fixed list is not a category and has no color: the type of a tax or a commission, the asset class of a stock, the operation of an investment, the kind of an institution, the type of an account. In a table and in the details panel it is a badge on `surface-subtle` with a 16px `text-muted` icon before its name, an icon of its own for every value; Unknown has no icon. A dropdown that picks the value shows the same icon before the name of each option; a toggle group shows the names only. The colored badge with an icon in its color stays for categories alone.

**The color comes from the backend.** Report data for categories includes each category's stored color, and the interface draws it exactly as received. The interface never assigns or calculates category colors itself, and it does not use the fallback palette for categories.

A new category gets a color of its own: clear, never grey, and with a hue far from the colors of the other categories. The Add dialog starts with one, and the dice of its Color field puts in another; a category imported without a Color value gets one too ([5.2](#52-categories)). The user can change it at any time.

### 1.2 Typography

**Fonts**

| Font               | Weights            | Fallback                               | Used for                                                                                                                                                                                                                                                                                                                                                       |
| ------------------ | ------------------ | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Inter**          | 400, 500, 600, 700 | `system-ui, -apple-system, sans-serif` | All interface text                                                                                                                                                                                                                                                                                                                                             |
| **JetBrains Mono** | 400, 500           | `monospace`                            | Dates and amounts **in tables** (data and report tables) and in date and amount fields, hex color codes. Digits use tabular (equal-width) figures so numbers line up in columns. Standalone large figures, such as the total on data pages and the comparison cards, use Inter in their own text style (Title, Display) with tabular figures (`tabular-nums`). |

The fonts are bundled with the app so they display the same way offline. Text is antialiased.

**Text styles.** All sizes come from the default Tailwind scale and use Tailwind's default line height for that size.

| Style      | Font, size, weight                                   | Tailwind                                         | Used for                                                                                                              |
| ---------- | ---------------------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Display    | Inter 24px, semibold                                 | `text-2xl font-semibold`                         | Totals in comparison cards                                                                                            |
| Title      | Inter 20px, semibold                                 | `text-xl font-semibold`                          | Page titles, total amount on data pages                                                                               |
| Heading    | Inter 18px, semibold                                 | `text-lg font-semibold`                          | Dialog titles; report section titles; app title in the header (with tight letter spacing, `tracking-tight`)           |
| Subheading | Inter 16px, semibold                                 | `text-base font-semibold`                        | Titles of import result boxes                                                                                         |
| Label      | Inter 14px, medium                                   | `text-sm font-medium`                            | Buttons, form field labels, filter titles, sidebar tabs, wizard step labels, "N selected", legend buttons, Reset link |
| Body       | Inter 14px, regular                                  | `text-sm`                                        | Default text: table cells, inputs, dropdown options, menu items, messages                                             |
| Caption    | Inter 12px, regular                                  | `text-xs`                                        | Total label and scope line, tooltips, "{N} columns detected", field error texts                                       |
| Overline   | Inter 12px, semibold, uppercase, wide letter spacing | `text-xs font-semibold uppercase tracking-wider` | Table column headers, sidebar section titles                                                                          |
| Numeric    | JetBrains Mono 14px, regular, tabular figures        | `font-mono text-sm tabular-nums`                 | Dates and amounts in tables, date and amount fields, hex codes next to color swatches                                 |

Text color follows the palette: titles and headings use `heading`, body text and labels `text`, secondary text `text-muted`.

### 1.3 Shapes and Spacing

All sizes come from the default Tailwind scale, where one spacing step is 4px.

#### Corner Radius

| Radius        | Value | Used for                                                                                                                                                                                                              |
| ------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Small         | 4px   | Checkboxes, toggle button groups, tooltips                                                                                                                                                                            |
| Medium        | 6px   | Buttons, header icon buttons, inputs, search field, dropdowns and their option lists, date and text areas, category badges, color swatches, legend buttons                                                            |
| Large         | 8px   | Every bordered area that groups content: data tables, report tables, filter panel, total block, comparison cards, dialogs, and the boxes in the import wizard (drop area, status messages, preview table, result box) |
| Full (circle) | 50%   | Wizard step numbers, icon circles in Confirm Deletion and Cannot Delete, color dots in chart legends and tooltips, the import spinner                                                                                 |

The header, the sidebar, menu items, and sidebar tabs have square corners.

#### Spacing

| Spacing | Value | Used for                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| XXS     | 2px   | Vertical padding of category badges                                                                                                                                                                                                                                                                                                                                                                       |
| XS      | 4px   | Label → field, field → error text, field → its dropdown list; vertical padding of toggle buttons                                                                                                                                                                                                                                                                                                          |
| S       | 8px   | Between buttons and controls in one row (page header, toolbar, dialog button row); icon → text in buttons; filter title → control; vertical padding of buttons, text areas, dropdown options, menu items, and tooltips (6px for dropdowns and single-line fields); horizontal padding of badges; tooltip → its element                                                                                    |
| M       | 12px  | Toolbar → filter panel; between header controls; icon → text in menu items; horizontal padding of buttons, inputs, dropdowns, options, toggle buttons, and tooltips; vertical padding of table cells and sidebar tabs; report table cells on all sides; between legend buttons; filter panel title row → filter groups                                                                                    |
| L       | 16px  | Default gap between stacked blocks: title row → total block → toolbar → table → pagination row, section title row → content, between form fields, dialog content → button row, between comparison cards and between sidebar sections; padding of filter panels, cards, and message boxes; horizontal padding of table cells and sidebar items; dialog vertical padding; right padding of the working area |
| XL      | 24px  | Working area padding (top, left, bottom); header right padding; dialog horizontal padding; between the parts of the import wizard; import result box padding                                                                                                                                                                                                                                              |
| XXL     | 32px  | Between report sections; between filter groups in a row                                                                                                                                                                                                                                                                                                                                                   |

Fixed sizes: header height 56px; sidebar width 224px; dialogs 512px wide, the CSV import wizard 640px (narrower if the window is) and at least 24px from every edge of the window (if the content is longer, it scrolls between the title and the button row, which stay in place); dropdown lists up to 256px high.

#### Icon Sizes

| Size    | Used for                                                                                              |
| ------- | ----------------------------------------------------------------------------------------------------- |
| 12px    | Check and dash inside checkboxes                                                                      |
| 16px    | Icons in buttons, menu items, sidebar tabs, table cells, sort arrows, search field, difference arrows |
| 20px    | Header icons, dialog close icon, icons inside icon circles and wizard steps                           |
| 24px    | Empty-table icon                                                                                      |
| 40–48px | Upload icon in the drop area, icons in the import result box                                          |

### 1.4 Value Formats

| Kind of value                         | Display                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Date                                  | `YYYY-MM-DD`, Numeric style                                                                                                                                                                                                                                                                                                                                                                             |
| Time                                  | `YYYY-MM-DD HH:mm` in local time, Numeric style: the time of an import                                                                                                                                                                                                                                                                                                                                  |
| Amount                                | Two decimals with thousands separators (e.g. `1,234.50`). In tables: Numeric style, right-aligned. Outside tables, the text style of the element (for example Title for the total on data pages).                                                                                                                                                                                                       |
| Compact amount                        | In the donut center and on chart axes: below 1,000 a whole number (`801`); `k` from 1,000 with one decimal (`147.7k`); `M` from 1,000,000 and `B` from 1,000,000,000 with two decimals (`1.22M`); trailing zeros dropped (`150k`, `1.5M`). A value that rounds up to the next unit uses it (`999.5` is `1k`, `999,950` is `1M`). With a currency symbol, the symbol follows after a space (`147.7k ₴`). |
| Percentage                            | One decimal (e.g. `12.3%`)                                                                                                                                                                                                                                                                                                                                                                              |
| Percentage of a small share           | One decimal from 0.1, two below 0.1 (`0.04%`), three below 0.01 (`0.004%`), `0%` below 0.001: the fees of a record                                                                                                                                                                                                                                                                                      |
| Rate                                  | Up to six decimals without trailing zeros, with thousands separators (e.g. `48.9`, `0.020449`, `1,234.5`). In tables: Numeric style, right-aligned.                                                                                                                                                                                                                                                     |
| Quantity of a crypto currency         | Two to eight decimals with thousands separators, without zeros after the second (e.g. `100.00`, `0.00012345`, `1,234.5678`). In tables: Numeric style, right-aligned.                                                                                                                                                                                                                                   |
| Category name (on other pages) / type | Small "pill" badge: `surface-subtle` background, `text` text. In tables, a name longer than 30 characters is cut to 30 characters with "...", and hovering shows the full name in a tooltip.                                                                                                                                                                                                            |
| Yes/No flags (Mandatory, Regular)     | `success` `Check` for yes, `border-strong` `X` for no, centered                                                                                                                                                                                                                                                                                                                                         |
| Color                                 | Square color swatch. Hovering shows the hex code.                                                                                                                                                                                                                                                                                                                                                       |
| Long description                      | Its column is 240px wide; a longer text is cut with "..." where it runs out of room. Hovering a cut text shows the full text in a tooltip.                                                                                                                                                                                                                                                              |
| Other text in tables                  | Body style (names, currency codes). Longer than 30 characters: cut to 30 characters with "...", with the full text in a tooltip.                                                                                                                                                                                                                                                                        |

### 1.5 Texts and Plurals

- Every text that contains a count makes the noun agree with the number, using the `pluralize` package: "1 record", "3 records", "1 category", "2 categories".
- A verb that follows such a count agrees with it too: "1 record is", "3 records are".
- In this document such nouns are written as `record(s)` or `category/categories`. Neither form is ever shown to the user literally.

### 1.6 Icon Reference

All icons come from the Lucide icon set.

| Icon                                                              | Meaning / where it is used                                                                                                                                                                                    |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Menu`                                                            | Show or hide the sidebar                                                                                                                                                                                      |
| `Settings`                                                        | Settings button of the header                                                                                                                                                                                 |
| `Palette`                                                         | Appearance page of the settings                                                                                                                                                                               |
| `SlidersHorizontal`                                               | General page of the settings                                                                                                                                                                                  |
| `Monitor` / `Sun` / `Moon`                                        | Theme of the settings: System / Light / Dark                                                                                                                                                                  |
| `Database`                                                        | Data tab in the sidebar                                                                                                                                                                                       |
| `ChartColumn`                                                     | Reports tab in the sidebar                                                                                                                                                                                    |
| `Receipt`                                                         | Expenses (data, report, comparison)                                                                                                                                                                           |
| `Tag`                                                             | Categories                                                                                                                                                                                                    |
| `Wallet`                                                          | Incomes; the Incomes base of a tax                                                                                                                                                                            |
| `PiggyBank`                                                       | Balance Check                                                                                                                                                                                                 |
| `TrendingUp`                                                      | Investments (data, report, comparison); the Investments base of a tax                                                                                                                                         |
| `CircleDollarSign`                                                | Dividends; the Dividends base of a tax                                                                                                                                                                        |
| `Coins`                                                           | Currencies                                                                                                                                                                                                    |
| `ArrowLeftRight`                                                  | Exchange rates                                                                                                                                                                                                |
| `ChartCandlestick`                                                | Stocks                                                                                                                                                                                                        |
| `Percent / Users / HeartPulse / Shield`                           | The Tax, Social, Medical, and Military types of a tax                                                                                                                                                         |
| `BanknoteArrowDown`                                               | The ATM type of a commission                                                                                                                                                                                  |
| `ScrollText / Building / Gem / ChartPie`                          | The Bonds, REIT, Commodities, and Equities asset classes of a stock                                                                                                                                           |
| `ArrowDownLeft / ArrowUpRight`                                    | The Buy and Sell operations of an investment                                                                                                                                                                  |
| `WalletMinimal`                                                   | An account, in the Type badge of an account                                                                                                                                                                   |
| `ChartLine`                                                       | Stock prices                                                                                                                                                                                                  |
| `FileText`                                                        | Taxes (sidebar); the file of the CSV import wizard                                                                                                                                                            |
| `Scale`                                                           | Commissions                                                                                                                                                                                                   |
| `Building2`                                                       | Banks & Brokers (sidebar); a broker in Kind badges and institution fields; the Broker type of a commission                                                                                                    |
| `CreditCard`                                                      | A card, before its name on Cards; Cards in the menu                                                                                                                                                           |
| `WalletCards`                                                     | Accounts                                                                                                                                                                                                      |
| `Layers`                                                          | Multi-currency in the Currency field of an account                                                                                                                                                            |
| `Bitcoin`                                                         | Crypto Currencies (sidebar); a crypto exchange in Kind badges and institution fields                                                                                                                          |
| `ChartNoAxesCombined`                                             | Crypto Investments (sidebar)                                                                                                                                                                                  |
| `Banknote`                                                        | Cash in institution fields                                                                                                                                                                                    |
| `HandCoins`                                                       | Incomes (report, comparison)                                                                                                                                                                                  |
| `ArrowDownUp`                                                     | Cash Flow (report, comparison)                                                                                                                                                                                |
| `Landmark`                                                        | Capital (report, comparison); a bank in Kind badges and institution fields; the Banking type of a commission                                                                                                  |
| `Plus`                                                            | Add record                                                                                                                                                                                                    |
| `Upload`                                                          | Import CSV button; drop area in the import wizard                                                                                                                                                             |
| `Download`                                                        | Export CSV / Export PNG; download duplicates or errors after an import                                                                                                                                        |
| `Filter`                                                          | Filters button; an `accent` dot on it when a filter is changed                                                                                                                                                |
| `ChevronDown` / `ChevronUp`                                       | Dropdown or panel collapsed / expanded; column sorted descending / ascending                                                                                                                                  |
| `Calendar`                                                        | Date field: opens the calendar                                                                                                                                                                                |
| `Search`                                                          | Search field                                                                                                                                                                                                  |
| `X` (search field)                                                | Clear the search                                                                                                                                                                                              |
| `ChevronsLeft` / `ChevronLeft` / `ChevronRight` / `ChevronsRight` | Pagination: first / previous / next / last page                                                                                                                                                               |
| `SquarePen`                                                       | Bulk Update button; Edit button in each table row                                                                                                                                                             |
| `Trash2`                                                          | Delete button                                                                                                                                                                                                 |
| `Check` (`success`)                                               | "Yes" in Mandatory and Regular table cells                                                                                                                                                                    |
| `X` (`border-strong`)                                             | "No" in Mandatory and Regular table cells                                                                                                                                                                     |
| `X` (selection bar chip)                                          | Clear the selection                                                                                                                                                                                           |
| `X` (dialog corner)                                               | Close dialog                                                                                                                                                                                                  |
| `Check` / `Minus` (in a checkbox)                                 | Checked / partly selected                                                                                                                                                                                     |
| `Inbox`                                                           | Empty table: "No {records} yet" or "No matching records"                                                                                                                                                      |
| `TriangleAlert` (`danger`)                                        | Delete confirmation                                                                                                                                                                                           |
| `CircleAlert`                                                     | Error dialog (`danger`); import finished with errors (`danger`); Missing rates of the sync indicator and of a currency (`danger`)                                                                             |
| `TriangleAlert` (`warning`)                                       | Mapping incomplete; some amounts could not be converted (next to a total); rates not up to date (the sync indicator and a currency); statements of an account do not cover the year (Accounts)                |
| `ArrowUp` / `ArrowDown` (framed row icon buttons)                 | Move a default currency up / down by one position (Currencies)                                                                                                                                                |
| `RefreshCw`                                                       | Sync rates button on the Currencies and Rates pages and Sync prices button on the Stocks and Stock Prices pages; turning, the sync indicator while checking and the currency and stock statuses while syncing |
| `CircleCheck` (`success`)                                         | Synced state of the header sync indicator                                                                                                                                                                     |
| `CircleCheckBig` (`success` / `on-primary` on `success`)          | Completed wizard step; all required fields mapped; import successful                                                                                                                                          |
| `ArrowUp` / `ArrowDown` / `Minus` (`text-faint`)                  | Value went up / down / did not change (Comparison). Arrow colors depend on whether the change is favorable (see [4.8 Comparison Page](#48-comparison-page)).                                                  |

---

## 2. Components

| Control                     | Appearance and behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All clickable elements      | Everything that reacts to a click (buttons, links, tabs, menu items, toggles, dropdowns, checkboxes, and table headers that sort) shows a pointer cursor. Buttons also have a hover effect: light buttons get darker, dark buttons get lighter. The specific hover colors are listed per button below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Primary button              | `action` with `on-action` text; `action-hover` on hover                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Secondary button            | `surface` with a `border-strong` border and `text` text; `surface-muted` on hover                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Accent button               | `accent`, `accent-strong` on hover. Used for bulk **Update**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Danger button               | `danger`, `danger-strong` on hover. Used for **Delete**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Success button              | `success` with `on-primary` text, `success-strong` on hover, like a success status badge. Used for **Sync rates**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Text link                   | A button that looks like a link: `link` text in Label style, `link-hover` on hover, no underline. Used for **Reset** in the filter panel                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Row icon button             | A small square (28px, Medium radius) with a 16px icon and no border or background. The icon is `text-faint`, and `text` while the row or the button itself is hovered; the button never gets a background. A framed one is a 24px square: bordered, with a `border-strong` border and a `text` icon, `surface-muted` on hover; or solid, `action` with an `on-action` icon, `action-hover` on hover. Used for the row **Edit** and **Delete** buttons and the order buttons (framed) of [Currencies](#currency-table).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Close button                | The **X** that closes or clears something: an `X` icon without a border or a background, `text-faint`, and `text` on hover. 28px high with a 20px icon at the corner of a dialog or a panel; a 28px square with a 16px icon in a row of controls (Close filters, Clear selection), where it shows its name as a tooltip. Every X of the app is this one button.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Header icon button          | A 36px square with Medium radius and a 20px `text-secondary` icon, no border or background; a `border` background on hover. A tooltip names its action, for example "Hide menu" and "Show menu" for the sidebar toggle. A button that a key also presses shows the key after the name, as "Press" and the key in a key label: `primary-hover` background, Small radius, Caption size in the monospace font, 6px side padding.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Bordered icon button        | A 34px square, as high as a dropdown, with Medium radius, a `border-strong` border, and a 16px `text` icon on `surface` (`surface-muted` on hover): the page buttons of the pagination. As a toggle it is `primary` with an `on-primary` icon while pressed (`primary-hover` on hover). A tooltip names its action.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Status badge                | A 28px high pill (full radius) with a 14px indicator and a Caption-style Medium text 6px after it. Three pill variants scale its visual weight: `solid` (10px side padding, no border: `success` / `on-primary`, `danger` / `on-primary`, `warning-light` / `on-warning`, `border-strong` / `text`; hover `success-strong`, `danger-strong`, `warning-medium`, `border-hover`), `soft` (10px side padding, 1px tinted border: `success-soft` / `success-border` / `success-text`, `warning-soft` / `warning-border` / `warning-text`, `danger-soft` / `danger-border` / `danger-text`, `surface-subtle` / `border-strong` / `text`; hover uses the border color, or `border` for neutral), and `ghost` (8px side padding, no background or border at rest, `text-muted` text, colored 14px icon: `success`, `warning`, `danger`, or muted for neutral; hover `surface-subtle` with `text`). A compact pill, for little room, is a 28px circle with only its icon; its text stays its accessible name. A `dot` variant, for table columns, shows a 6px colored dot inside a 14px halo in the `-halo` shade of its kind (or turning `RefreshCw`) inline 6px before a short `text-muted` label with no pill chrome. A tooltip can tell more about the status, and a clickable badge shows a focus ring. Used for the sync indicator (`ghost` / `soft` / `solid`, full and compact) and the sync status of a currency (`dot`). |
| Disabled button             | Any button that cannot be used yet is shown dimmed and does not react to clicks or hover                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Single-select dropdown      | `surface` field with a `border-strong` border (`text-faint` on hover, `focus` focus ring). Shows the chosen value and a `ChevronDown` that rotates when the list opens. The chosen option is shown in bold in the list, and disabled options are greyed out; a disabled option can show a tooltip that tells why. An option can show a 16px `text-muted` icon before its label, such as the icon of a type, and a description after its label in Caption style, `text-muted`, such as what an asset class holds; the trigger shows the label only. If there is not enough room below, the list opens upward. Clicking outside closes it. A dropdown without options opens on one `text-muted` row that cannot be picked, such as "No categories" ("No options" by default).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Dropdown with search        | A single-select dropdown for a long list, such as every currency. The trigger looks the same and shows the chosen label only. The list opens with a search field on top (focused, placeholder such as "Search currency...") and every option; an option can show a description after its label in Caption style, `text-muted`, such as the name of a currency. Typing keeps the options whose label or description contains the text, ignoring case, with an option whose label is the text first, and highlights the first; ↑ / ↓ move the highlight, which stays in view, Enter picks it, and Esc or a click outside closes the list without a change. With no match the list shows "No matches" in `text-muted`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Text field with suggestions | A one-line text field that looks like the others. A click or the down arrow opens a list under it, like the list of a dropdown, which offers every stored value; the focus alone opens none, so a dialog that focuses a filled field shows no list; typing narrows it to the values that contain the text, ignoring case; with no match there is no list. A click, or the arrows and Enter, takes a value; any other text can be typed too. Esc closes the list and keeps the text. Enter without a highlighted value completes the form as in any text field.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Form fields                 | See [2.5](#25-form-fields).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Multi-select dropdown       | See [2.1](#21-multi-select-dropdown).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Checkbox                    | A square with a `border-strong` border that turns `primary` when checked (`Check` icon) or partly selected (`Minus` icon). Clicking the label also toggles it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Switch                      | A compact pill toggle (`32px × 18px`) with a `surface` sliding thumb: `success-light` (`success` on hover) when on, `border-strong` (`border-hover` on hover) when off. Optional visible label or tooltip (also shown while disabled). Used for default currencies on [Currencies](#currency-table).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Toggle button group         | A row of joined buttons. A selected button is `primary` with `on-primary` text. An unselected button is `surface` with `text` text. Buttons are separated by `border-strong` borders. A group allows either a single choice or multiple choices; each use states which. In a form it is a field with its label above it, with `*` when required. A group may be stretched: it then takes the whole width of its place, each button an equal part of it, as Sides and Type of a transfer. A group of icons shows the icon of each button alone; the name of the button is its tooltip, as Theme of the [settings](#35-settings).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Tabs                        | A row of tabs, each with a 16px icon and a Label-style name. The active tab is `heading` with a `primary` underline, the others `text-muted`. Arrow keys move between tabs.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Tooltip                     | Small `primary` box with `on-primary` text, Caption style, with a large shadow (`shadow-lg`), shown above the element (or below it if there is no room) on hover, or when Tab moves the focus to it. Focus that the app moves itself, such as back to the button of a closed dialog, shows no tooltip. Charts use the same look with their own layout ([Chart Tooltip](#chart-tooltip)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Cut text                    | A text on one line that does not fit its place is cut with "..." and shown whole in a tooltip; a text that fits has no tooltip. A value of the details panel and the account of a transfer card are such texts.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Empty state                 | A `text-faint` `Inbox` icon and `text-muted` text, centered in the area that has no content                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Spinner                     | A `border` ring with a rotating `primary` segment                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Refresh pill                | A pill at the bottom center of the working area that tells that exchange rates were updated: `primary` with `on-primary` text, full radius, large shadow (`shadow-lg`); an `Info` icon, "Exchange rates were updated" in Label style, and a **Refresh** button with a `RefreshCw` icon, outlined in `on-primary`, `primary-hover` on hover. It sticks on the bottom padding (24px) of the working area over the content while the page scrolls; at the end of the page it stands 16px under the content, so it covers none of it. It has no close button. See [4.9](#49-exchange-rates-updated).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Toast                       | A notice at the top right of the window, `surface-elevated` with a `border-strong` border, Large radius, and a shadow: an icon in the color of what happened, the message, an optional text link (**Open** or **Undo**), and a close button. It closes by itself after 6 seconds.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Notice of locked fields     | A `surface-muted` box with a `border` border at the top of a dialog: a `Lock` icon and a Caption line in `text-muted` that names the values that follow a transaction.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

Sizes and states that apply to every control above:

| What               | Look                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Button size        | Label style, padding 8px × 12px, Medium radius, 16px icon, 8px icon → text, text centered                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Toolbar size       | Buttons in the toolbar and the selection bar (Filters, Update, Delete) are 34px high, like the fields and dropdowns beside them                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Button width       | At least 100px with an icon and 80px without one (the buttons of dialogs); at least 128px for wide buttons (Import CSV, Export CSV). The Add button of a data page is as wide as its content. Buttons of one width line up; a longer text makes a button wider. The text of a button never wraps, and a button keeps its width in a narrow row                                                                                                                                                                                                                                                |
| Dropdown width     | As wide as its longest possible label (every option and the placeholder; for a multi-select also the all label and "{N} selected"), so it does not change with the choice; at most 240px. In a form it fills the width of its place instead ([2.5](#25-form-fields)). A longer label is cut with "..." and shown whole in a tooltip. The list is at least as wide as the field and at most 320px, or 480px for a multi-select; longer option names wrap, and an option with icons inside its name, such as an account, stays on one line, cut with "..." and shown whole as text in a tooltip |
| Disabled           | 50% opacity                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Keyboard focus     | `focus` outline, 2px with a 2px offset, on every focusable control, only when focused by keyboard; drawn 2px inside instead for tabs and menu items, which fill the width of their area, and for joined toggle buttons                                                                                                                                                                                                                                                                                                                                                                        |
| Highlighted option | `surface-muted` background, in single- and multi-select dropdowns                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Tooltip delay      | 300 ms                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Popup placement    | Dropdown lists 4px from their field, tooltips 8px from their element; neither comes closer than 8px to the edge of the window                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Spinner            | 16px unless the place it is used gives another size, 2px ring                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Loading indicator  | A spinner shown while the data of a page or a section loads appears only after 300 ms and, once shown, stays at least 400 ms. Spinners that show a status (syncing) or a running process (import) appear at once. A turning sync icon (the sync indicator, Sync rates, currency sync statuses) turns at least 400 ms, so a short sync is still seen                                                                                                                                                                                                                                           |
| Message box        | Large radius, 16px padding, 20px icon on the left, title in Subheading, text in Body                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Empty state        | 24px `Inbox` icon, 8px above the text in Body                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

### 2.1 Multi-select Dropdown

- A dropdown with a checkbox for each option, plus a **Select all** checkbox at the top. Select all shows a dash when only some options are selected.
- The button label depends on the selection:
  - All options selected: "All {items}" (for example "All columns", "All months")
  - No options selected: the placeholder (for example "Columns")
  - One option selected: that option's name
  - Several options selected: "{N} selected"
- The dropdown stays open while you tick boxes. It closes when you click outside it.
- **Without Select all**, for the Original Currency filter and the Currency filter of Transfers: no Select all checkbox, and all options selected show "{N} selected".
- **With search**, for a long list such as currencies: a search field at the top of the list, like the dropdown with search ([2](#2-components)); each option may show a name after it in `text-muted`, such as a currency's name, and an icon or own content like an option of a dropdown, such as an institution or an account. The search matches the option or its name, partly and ignoring case; options that do not match are hidden and stay as they were ticked. Select all is shown only while the search is empty. "No matches" is shown when nothing matches. An option name takes at most 2 lines; a longer one is cut with "..." and shown whole in a tooltip. An option may also show a text at the right end of its row in Numeric Caption style, `text-muted`, such as the time of an import on the Statement filter of Transactions, with the date and the time one under another.

### 2.2 Message Boxes

Every message box is a box with Medium radius, a soft background and a 1px border in the color of its kind, and a 4px bar on the left in the strong color of its kind, so it stands out on the surface of a dialog. A 20px icon in that color sits before the text. The title is optional, in Label style; the text is Body style. Both are in the text shade of the kind's color.

| Kind    | Background     | Border           | Left bar and icon          | Title and text |
| ------- | -------------- | ---------------- | -------------------------- | -------------- |
| Success | `success-soft` | `success-border` | `success` `CircleCheckBig` | `success-text` |
| Warning | `warning-soft` | `warning-border` | `warning` `TriangleAlert`  | `warning-text` |
| Error   | `danger-soft`  | `danger-border`  | `danger` `CircleAlert`     | `danger-text`  |

### 2.3 Dialog Frame

All dialogs share the same frame: Add / Edit, Bulk Update, Confirm Deletion, Cannot Delete, and the CSV Import Wizard.

- A centered `surface` window over the overlay, 512px wide, or 640px for the CSV Import Wizard and the welcome question of the demo; on a small window it keeps 24px from every edge. The title is at the top left in Heading style. A thin line separates the title row from the content.
- **Alert dialog**: a dialog that warns or tells what went wrong (Confirm Deletion, Cannot Delete, Could not export, Could not Update Currencies) has the same window and X, but no title row. A 20px icon in a 40px circle stands on the left, and the title (Heading style) with the content under it stands beside the circle, 16px from it; paragraphs of the content are 8px apart. The buttons sit at the bottom right under a thin line. The icon and its color are chosen by the dialog:

  | Tone    | Circle           | Icon         |
  | ------- | ---------------- | ------------ |
  | Danger  | `danger-soft`    | `danger`     |
  | Warning | `warning-soft`   | `warning`    |
  | Success | `success-soft`   | `success`    |
  | Neutral | `surface-subtle` | `text-muted` |

- A close button (`text-faint` `X` icon) at the top right.
- The dialog closes when you click **X**, click **Cancel**, or press **Esc** (if a dropdown inside the dialog is open, Esc closes only the dropdown; see [2.4 Keyboard](#24-keyboard)). While the dialog is saving, X and Esc do nothing ([4.2](#42-add--edit-dialog)).
- Clicking the overlay outside the window does **not** close the dialog, so a missed click never loses what the user entered.
- Action buttons sit at the bottom right, separated from the content by a thin line.

### 2.4 Keyboard

Only basic keyboard support is needed. Native browser behavior is used for everything else.

- **Focus**: when a dialog opens, the focus goes to its first field; a dialog without fields focuses the close button **X**. When the dialog closes, the focus returns to the element that opened it.
- **Enter** in a single-line field presses the button that completes the input: **Save** (Add / Edit), **Update** (Bulk Update), and in the CSV Import Wizard **Next** and, on Preview, **Import**. Enter does nothing while that button is disabled. Dialogs that only confirm or inform (Confirm Deletion, Cannot Delete, Add to Default Currencies, the Upload and Result steps of the wizard) have no such button.
  - Everywhere else Enter does what the focused element does: it presses the focused button (for example Back or Cancel, reached with Tab), opens a closed dropdown, picks the highlighted option in an open one, and adds a new line in a multi-line text field.
- **Esc** closes the open dialog or dropdown without changes. It closes only the topmost one: if a dropdown is open inside a dialog, the first Esc closes only the dropdown, and a second Esc closes the dialog. Esc in a search field with text only clears the search.
- **Tab** / **Shift+Tab** move between fields, buttons, and tabs in their visual order. In an open dialog they stay inside it: after the last element the focus goes back to the first. Arrow keys work as native controls normally handle them. No custom shortcuts are added.

### 2.5 Form Fields

The fields of the Add / Edit and Bulk Update dialogs. Dropdowns in a form take a label, `*`, and an error in the same way.

- **Label**: above the field, 4px from it, in Label style and `text`. A required field has `*` after its label (`Amount *`). A field without a visible label (the year and the currency in the header, the search field) still has an accessible name; a placeholder never stands in for a label.
- **Info**: a field may say what it is for with an `Info` icon (14px, `text-secondary`) 4px after its label. Hovering the icon, or focusing it with Tab, shows the text in a tooltip; the text is also the description of the field. A field without a visible label has no icon.
- **Look**: `surface` with a `border-strong` border (`text-faint` on hover, `focus` focus ring), Medium radius, 12px side padding. Single-line fields are as high as dropdowns. Placeholders are `text-faint`. Text is in Body style, in Numeric style in date and amount fields.
- **Error**: the border turns `danger-light` and does not change on hover. The error text, in Caption style and `danger-light`, is shown 4px under the field.
- **Disabled**: like every control, 50% opacity and no hover; the calendar button and the color swatch are disabled with their field.
- **Width**: in a form every field and dropdown fills the width of its place, except the date field, which is as wide as a date and its calendar button. Two fields can share a row, each taking half of it. A row can also give its fields other widths: a fixed width, the width of the content, or the room left; a field that is not shown takes no place in its row.
- **Spacing**: 16px between fields, in a row and between rows. Checkboxes in a form count as fields.

| Field        | Look and behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Text field   | One line of text.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Text area    | Three lines high, and its size cannot be changed. Longer text scrolls inside it. Enter adds a new line ([2.4](#24-keyboard)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Date field   | A text field for a date typed as `YYYY-MM-DD` (its placeholder while empty). Only digits are kept, up to 8; the dashes are put in after the 4th and the 6th digit, and the caret stays where the user types. A `Calendar` button on the right (`text-secondary`, `text` on hover, tooltip "Choose date") opens a calendar under the field: a `surface` popup with a `border` border, Medium radius, and a shadow, showing the month of the field's date (or of today while the field has no whole date) with `ChevronLeft` / `ChevronRight` to the previous and next month. Weeks start on Monday; days are in Numeric style, the field's date is `primary` with `on-primary` text, today has a `primary` ring, and days of the months around are `text-faint`. Clicking a day writes it into the field as `YYYY-MM-DD` and closes the calendar; Esc and a click outside close it without a change. Tab reaches the button after the text.                                                                                                                                                                                                                                                                                                                                                          |
| Amount field | A text field that accepts only digits and one decimal point. A typed or pasted comma becomes a point; other characters and further points are ignored, and the caret stays where the user types. The number of decimals is not limited.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Color field  | A color swatch as high as a field, with a `border-strong` border (`text-faint` on hover, focus ring). Clicking it opens the system color picker, where a hex code can also be typed. The hex code is shown next to the swatch in lowercase, in Numeric style and `text-secondary`. A color field may have a **Random color** button left of the swatch: a bordered icon button (`Dices`, 34px) that puts a new color in the field.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Icon field   | A 34px bordered button, as high as a field, with the chosen icon (20px, `text`) in the middle; `border-strong` border (`text-faint` on hover, focus ring). Clicking it opens a 440px `surface` popup under it with a `border` border, Medium radius, and a shadow: a search field ("Search icons..."), a row of group chips (28px icon buttons named by their group, with the name in a tooltip), and one grid of 10 icons a row that scrolls, every group under its name in Caption style, `text-muted`. An icon may stand in several groups. Each icon is a `text-secondary` button with its name in a tooltip, `surface-muted` on hover; the chosen one is on `surface-subtle` with a `text` icon. A chip scrolls the grid to its group; the chip of the group at the top of the grid is on `surface-subtle` and follows the scroll. The grid opens on the chosen icon. The search keeps the icons whose name, other words, or group name contains the text, ignoring case: each once, in the first group it matches in, under its group; a group without results is left out and its chip disabled; "No icons" when nothing matches. The grid is at most 320px high and scrolls inside; the popup opens where there is more room and never leaves the window. Picking an icon closes the popup. |

---

## 3. Application Shell

### 3.1 Application Window

The window has three areas:

```
┌──────────────────────────────────────────────────────────────────┐
│ ☰  Home Capital                         [Year] [Currency] [⚙]    │  ← Header
├──────────────┬───────────────────────────────────────────────────┤
│[Data|Reports]│                                                   │
│              │                                                   │
│  Menu        │                  Working area                     │
│  (sidebar)   │                                                   │
│              │                                                   │
└──────────────┴───────────────────────────────────────────────────┘
```

- **Header**: a `surface` strip across the full width at the top, with a `border` bottom border.
- **Sidebar (menu)**: a fixed-width `surface-muted` column on the left, separated by a `border` border.
- **Working area**: the `surface` area on the right that shows the current page. It scrolls on its own. When you open another page it scrolls back to the top.

When the app starts it opens on **Data → Transactions**. The window opens at 1280 × 800, or smaller to fit the screen. It cannot be made smaller than 600 × 400: the width in which the buttons of every dialog still fit in one row. Until the year list and the currencies are loaded, the working area shows a loading indicator. If they cannot be loaded, it shows an error message box titled "Could not load the app data" with the error message.

**Page titles.** A Data page is titled like its menu item ("Incomes"); EARNINGS → Categories is titled "Income Categories". Report and comparison pages are titled "{Item} Report" and "{Item} Comparison" ("Expenses Report", "Expenses Comparison"); the menu shows the item name only.

### 3.2 Header

Left side:

| Element        | Icon        | Behavior                                                                                                                                                                                          |
| -------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sidebar toggle | `Menu` (☰) | Hides or shows the sidebar. When the sidebar is hidden, the working area takes the full width.                                                                                                    |
| App title      | App mark    | Shows "Grand" (`heading`, semibold), the column of the app icon (`ink`, base included), and "Capital" (`text-muted`, medium). It cannot be clicked. In a header narrower than 600px it is hidden. |

Right side, from left to right:

| Element           | Icon                          | Behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Year filter       | `ChevronLeft`, `ChevronRight` | Picks the year shown on the current page: a dropdown with chevron, between the arrows of the previous and the next year. Its options and arrows depend on the page type. See [3.4 Year Filter](#34-year-filter).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Currency selector | none (dropdown with chevron)  | Picks the display currency from the **default currencies**, in the order set on the [Currencies](#53-currencies) page. Initially these are `EUR`, `USD`, `UAH`, `CZK`. When the app opens, the first default currency is selected automatically. It applies to all reports, to table totals, and to the Amount and Currency columns in data tables while they show converted amounts. A default currency that has no stored rate to any other default currency yet (for example, right after it was added) is disabled in the list, with the tooltip "Exchange rates for {CODE} are not downloaded yet." If the selected currency becomes disabled, the first enabled default currency is selected. If no default currency is enabled, the first default currency is selected. |
| Amounts toggle    | `ArrowLeftRight`              | A toggle [bordered icon button](#2-components) right after the currency selector, named and tooltipped "Convert to {CUR}". Pressed: the Amount and Currency columns of data pages show amounts converted to the display currency. Not pressed (the default): they show each record's original amount and currency. Shown on every page; its state is kept while moving between pages, not after the app closes. Until the data loads it is disabled and named "Convert amounts".                                                                                                                                                                                                                                                                                               |
| Sync indicator    | `RefreshCw`                   | A status badge that names the combined [sync status](#sync-status-of-a-currency) of all currencies. Clicking it opens Data → Currencies. See [Sync Indicator](#sync-indicator).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Settings          | `Settings` (⚙)                | A [header icon button](#2-components), named and tooltipped "Settings", that opens [Settings](#35-settings).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

The Year and Currency dropdowns never get narrower than their longest option, so the chosen value is never cut. As the window narrows, the header keeps its controls on one line: below 720px the sync indicator turns compact, below 600px the app title is hidden.

#### Sync Indicator

The indicator is always shown. It stays quiet (`ghost` pill) when everything is synced, while checking on startup, and while syncing, so it does not distract from page content, and escalates to a `soft` warning pill on outdated rates and a `solid` danger pill on missing rates. Its style, icon, and text show the first state in this table that applies. In a header narrower than 720px it is a compact badge: a 28px circle with the icon only, with the same tooltip. Every tooltip ends with the line "Click to open Currencies for details."

| State          | When                                       | Look            | Icon                      | Text           | Tooltip                              |
| -------------- | ------------------------------------------ | --------------- | ------------------------- | -------------- | ------------------------------------ |
| Checking       | The sync status is not known yet           | ghost (neutral) | `RefreshCw`, turning      | Checking...    | "Checking exchange rates..."         |
| Syncing        | Rates of any currency are being downloaded | ghost (neutral) | `RefreshCw`, turning      | Syncing...     | "Syncing exchange rates..."          |
| Missing rates  | Any currency has the Missing rates status  | solid danger    | `CircleAlert`             | Missing rates  | "Some amounts cannot be converted."  |
| Not up to date | Any currency has the Not up to date status | soft warning    | `TriangleAlert`           | Outdated rates | "Some rates are not up to date."     |
| Synced         | Every currency is Synced or has no status  | ghost (success) | `CircleCheck` (`success`) | Synced rates   | "All exchange rates are up to date." |

Syncing looks like Checking and shows the result again as soon as the sync finishes. The lines of a tooltip are shown one under another. Checking shows from the start of the app, and Checking and Syncing each last at least 400 ms, so they do not flash.

The indicator keeps room for its widest text, with the badge at the start of it, so the year and currency dropdowns do not move when the state changes.

The indicator updates as soon as a sync starts or ends, whenever rates downloaded in the background change the data, and after every write on a data page, which may add or remove the last records of a currency.

The year and currency settings are shared by all pages. They stay the same when you move between pages during a session. They are **not** saved when you close the app.

### 3.3 Sidebar

The sidebar has two tabs at the top:

| Tab                | Icon          |
| ------------------ | ------------- |
| **Data** (default) | `Database`    |
| **Reports**        | `ChartColumn` |

The active tab is shown in `heading` text with a `primary` underline; the inactive tab uses `text-muted` text. Switching tabs only changes the list of menu items. It does not change the page in the working area.

If you hide the sidebar and show it again, it reopens on the tab that was last open. Opening a page from outside the menu (for example, from the sync indicator) switches the sidebar to the tab of that page.

Menu items are grouped under section titles in Overline style. The item for the current page is highlighted with a `primary` background and `on-primary` text. Other items use `text` text and get a `border` background on hover.

**Data tab**

| Section     | Item                 | Icon                  |
| ----------- | -------------------- | --------------------- |
| STATEMENTS  | Transactions         | `ScrollText`          |
|             | Reconciliation       | `ListChecks`          |
|             | Balance Check        | `PiggyBank`           |
|             | Classification Rules | `ListFilter`          |
|             | Statements           | `FileStack`           |
|             | Statement Formats    | `FileCog`             |
| EXPENSES    | Expenses             | `Receipt`             |
|             | Categories           | `Tag`                 |
| EARNINGS    | Incomes              | `Wallet`              |
|             | Categories           | `Tag`                 |
| ACCOUNTS    | Transfers            | `Repeat2`             |
|             | Accounts             | `WalletCards`         |
|             | Cards                | `CreditCard`          |
|             | Banks & Brokers      | `Building2`           |
| INVESTMENTS | Investments          | `TrendingUp`          |
|             | Dividends            | `CircleDollarSign`    |
|             | Stocks               | `ChartCandlestick`    |
|             | Stock Prices         | `ChartLine`           |
| CRYPTO      | Crypto Investments   | `ChartNoAxesCombined` |
|             | Crypto Currencies    | `Bitcoin`             |
| RATES       | Currencies           | `Coins`               |
|             | Rates                | `ArrowLeftRight`      |
| FEES        | Taxes                | `FileText`            |
|             | Commissions          | `Scale`               |

**Reports tab**

| Section    | Item            | Icon               |
| ---------- | --------------- | ------------------ |
| REPORTS    | Cash Flow       | `ArrowDownUp`      |
|            | Expenses        | `Receipt`          |
|            | Incomes         | `HandCoins`        |
|            | Taxes & Fees    | `Percent`          |
|            | Investments     | `TrendingUp`       |
|            | Capital         | `Landmark`         |
| COMPARISON | Year Comparison | `GitCompareArrows` |

### 3.4 Year Filter

**Year list.** All pages use the same year list. The backend builds it:

1. It looks at every table whose records have a currency and are converted for display: Expenses, Incomes, Written Balances, Investments, Crypto Investments, Dividends, Taxes, and Commissions. Categories, Currencies, Rates, and Stock Prices are not used: they are reference data, not the user's own financial records.
2. For each of these tables it finds the year of the earliest and the latest record date.
3. Across all tables it takes the smallest and the largest of these years.
4. The list contains **every year from the smallest to the largest**, including years in between that have no records at all. Example: expenses in 2021–2022 and incomes in 2025 give 2021, 2022, 2023, 2024, 2025.

If there is no data at all, only the current calendar year is listed.

A year in the list may have no records on a particular page. Pages then show zero totals and their usual empty states, never an error.

When the app starts, the latest year in the list is selected.

The control looks different depending on the type of page:

| Page type  | Pages                             | Control                                             | Options                 |
| ---------- | --------------------------------- | --------------------------------------------------- | ----------------------- |
| Data       | All Data tab pages                | One dropdown between two arrows                     | **All**, plus each year |
| Report     | All pages in Reports → REPORTS    | One dropdown between two arrows                     | Each year (no "All")    |
| Comparison | All pages in Reports → COMPARISON | Two dropdowns separated by "vs", between two arrows | Each year in both       |

Years are listed newest first, after "All" on data pages. The "vs" between the comparison dropdowns is `text-muted`.

**Year arrows.** The dropdown, or both dropdowns of a comparison page with their "vs", stands between two [header icon buttons](#2-components): `ChevronLeft` selects the previous year, `ChevronRight` the next one, without opening a dropdown. Their tooltips are "Previous year" and "Next year", each followed by its key label, "Press [" and "Press ]". The `[` and `]` keys do the same from anywhere on the page. The keys are taken by their place on the keyboard, so they work in every keyboard layout. They do nothing while a field is typed in, while a dialog, a menu, or a list is open, or when pressed with Shift, Alt, Ctrl, or Cmd.

- **Data pages**: the years and "All" form a circle, where "All" stands between the latest and the earliest year. The next step after the latest year is "All", and the next one after "All" is the earliest year; the previous steps go the other way round.
- **Report pages**: the arrows stop at the ends of the list. The arrow that has no year to select is disabled, and its key does nothing.
- **Comparison pages**: both years move by one, so their distance and their order stay: "2020 vs 2021" becomes "2021 vs 2022", and "2020 vs 2023" becomes "2021 vs 2024". The arrows stop when either year reaches an end of the list: the arrow that would move a year out of the list is disabled, and its key does nothing. So both arrows are disabled while the earliest year is compared with the latest, and while the list has one year.

An arrow is disabled rather than hidden, so the dropdowns stay in their place. Until the data loads both arrows are disabled.

Rules when you move between page types:

- **Data → Report**: if "All" was selected, the latest year is selected instead.
- **Data or Report → Comparison**: the right dropdown gets the year you had selected ("All" becomes the latest year). The left dropdown gets the previous year in the list. If there is no earlier year, the left dropdown keeps the selected year and the right one moves to the next year. If there is only one year, both dropdowns show the same year.
- **Comparison → Data or Report**: the later of the two compared years becomes the selected year.
- **Data ↔ Data** or **Report ↔ Report**: the selection does not change.

The year list is refreshed after every change to the data (adding, editing, bulk updating, deleting, or importing records), so the range always matches the data. If the selected year is no longer in the list, the latest year in the list is selected.

Each data page card states whether the page depends on the year. A page that does not depend on it still shows the year filter, but the filter has no effect there.

---

### 3.5 Settings

A wide [dialog](#23-dialog-frame) titled "Settings", opened by the Settings button of the [header](#32-header). A change applies at once and is kept after the app closes, so the dialog has no footer; X and Esc close it.

Under the title row the dialog has two parts, 480px high:

- **Menu** on the left (176px, `surface-muted`, a `border` line on its right): the pages of the settings, each an icon and a name, styled as the items of the [sidebar](#33-sidebar). The page shown is `primary` with `on-primary` text. The dialog opens on the first page, or on Backups from the toast of a failed scheduled backup.
- **Page** on the right: the groups of the page one under another, 20px apart. It scrolls when its groups do not fit.

A **group** is a title (Label style, `heading`) above one block: `surface-muted` with a `border` line around it and rounded corners. Each setting of the group is a row of the block, its name on the left and its control on the right, with a `border` line between rows.

**Appearance** (`Palette`), the first page:

| Group       | Setting      | Control                              | Behavior                                                                                                                                                        |
| ----------- | ------------ | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| General     | Theme        | Toggle group of icons, single choice | System (`Monitor`), Light (`Sun`), or Dark (`Moon`). System (the default) shows the app light or dark as the system is, and follows the system when it changes. |
| Light theme | Theme        | Single-select dropdown               | The [theme](#11-color-palette) shown while the app is light: Paper (the default), Snow, Stone, Linen, Mist, Sage, Heather.                                      |
| Light theme | Chart colors | Single-select dropdown               | The [chart colors](#chart-colors) shown while the app is light: Vivid, Balanced (the default), Soft, Pastel.                                                    |
| Dark theme  | Theme        | Single-select dropdown               | The theme shown while the app is dark: Ash (the default), Night, Graphite, Obsidian, Ink, Dusk, Moss.                                                           |
| Dark theme  | Chart colors | Single-select dropdown               | The chart colors shown while the app is dark: Vivid, Balanced (the default), Soft, Pastel.                                                                      |

A choice in the group of the kind not shown now changes nothing on screen until the app turns to that kind.

**General** (`SlidersHorizontal`):

| Group   | Setting                         | Control                                                                                                                     | Behavior                                                                                                                                                         |
| ------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Updates | Version `<version>`             | **Check for updates** (secondary), or while an update is ready **Restart to update** (primary; **Install update** on macOS) | Under the name, `text-muted`, the line of the [update](app-updates.md) below.                                                                                    |
| Updates | Check for updates automatically | Switch                                                                                                                      | On (the default): checks at the start and once a day.                                                                                                            |
| Offers  | Offer a rule after New record   | Switch                                                                                                                      | On (the default): the toast of [New record](#522-reconciliation) of the whole amount offers **Make a rule**. Off also by `Don't offer this again` of the dialog. |

The line of an update, and its button:

| State                | Line                                                                            | Button                                     |
| -------------------- | ------------------------------------------------------------------------------- | ------------------------------------------ |
| Not checked yet      | none                                                                            | Check for updates                          |
| Checking             | `Checking...`                                                                   | Check for updates, disabled                |
| Nothing newer        | `You have the latest version.`                                                  | Check for updates                          |
| Downloading          | `Downloading <version>... <percent>%`                                           | Check for updates, disabled                |
| Ready                | `Version <version> is ready.` and the [text link](#2-components) **What's new** | Restart to update, Install update on macOS |
| Failed               | `Could not check for updates: <reason>` in `danger-text`                        | Check for updates                          |
| Run from the sources | `Only in the installed app.`                                                    | Check for updates and the switch, disabled |

When an update is ready while Settings is closed, a [toast](#2-components) `Version <version> is ready` (`Download`) with **Restart to update** (**Install update** on macOS) shows once a launch and stays until it is closed.

**Backups** (`DatabaseBackup`): backups of the database into a folder, made on a schedule. The settings are kept on the computer (`settings.json` in the folder of the app), never in the database, so a restored backup does not bring them along. A new install has the schedule off and no folder.

| Group    | Setting               | Control                                                                                        | Behavior                                                                                                                                                            |
| -------- | --------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schedule | Back up on a schedule | Switch                                                                                         | Off (the default). Turning it on needs a folder and makes the first backup at once.                                                                                 |
| Schedule | Folder                | The path (`text-muted` `No folder` without one), cut with "...", and **Choose...** (secondary) | **Choose...** opens the system folder dialog.                                                                                                                       |
| Schedule | Frequency             | Single-select dropdown                                                                         | Daily (the default) or Weekly: a backup is due a day or seven days after the last one that succeeded, or when none did. The app checks at its start and every hour. |
| Schedule | Keep                  | Text field, 80px                                                                               | How many scheduled backups stay, a whole number from 1 to 100; 3 by default. A lower Keep deletes the extra backups at the next backup.                             |
| Status   | Last backup           | Its time to the second, such as `2026-12-17 09:12:34`, or `None`                               | The last scheduled backup that succeeded.                                                                                                                           |
| Status   | Last attempt          | Its time to the second, or `None`                                                              | A failed one adds `Failed: <reason>` in `danger-text`, such as `Failed: folder not found`.                                                                          |

Under the groups, **Back up now** (secondary) makes a scheduled backup at once; it counts in Keep, and the next one is due a day or a week after it. A click clears the result to its right, and the button shows `Backing up...`, disabled, while the backup runs and for at least one second. Then it is **Back up now** again, and its result shows to its right, 12px from it: a `Check` icon and `Backup created at 09:12:34` (the time to the second) in `success-text`, or an `X` icon and `Failed: <reason>` in `danger-text`. The result stays until the next click or until Settings close; a refusal shows none. A refused change or Back up now (`Choose a folder first`, `Keep must be a whole number from 1 to 100`) shows its reason in an error [message box](#22-message-boxes) above the button, and the setting stays as it was.

A scheduled backup is the file `home-capital-auto-YYYY-MM-DD-HHmmss-<version>.db`, written as File → Create Backup... writes one, and restored by File → Restore Backup.... It never replaces a file: when one of that name is already in the folder, the attempt fails with `a file named <name> is already in the folder`. After a backup succeeds, the files of the folder named `grand-capital-auto-*.db` beyond Keep are deleted, oldest first; no other file of the folder is touched. A backup that fails deletes nothing, stays due, and is tried again at the next check. While Settings are closed, each failed attempt shows a [toast](#2-components) with a `TriangleAlert` icon in `warning`, `Scheduled backup failed: <reason>`, and **Open Settings**, which opens Settings on Backups. While Settings are open, a failure shows no toast: Status and the result of Back up now show it. A backup that succeeds shows no toast.

**Bank API** (`Landmark`): the banks whose operations the app reads with a personal token ([Bank connections](bank-connections.md)). One card per connection, then **Connect a bank** (secondary, `Plus`), disabled with a warning [message box](#22-message-boxes) above the cards while connections are off.

A card has the institution (Label style, `heading`) and after it the client name (`text-muted`), cut with an ellipsis when it does not fit, with `Connected` in `success-text` at the right while there is nothing else to say, and under them `<synced> of <total> accounts` and `synced <time>` in `text-muted`. When the last sync could not read some operations, a warning [message box](#22-message-boxes) under the summary says `3 operations could not be read. Import a statement file to add them` (`1 operation could not be read. Import a statement file to add it`); it is no problem and Sync stays enabled. During a sync a spinner shows with the account and, under it, `<from> - <to>` in Caption style, `text-muted`; a problem shows in a warning message box. At the bottom right, **Sync** (secondary, `RefreshCw`), disabled during a sync, without a token, and while the bank asks to wait, and a menu (`Ellipsis`) with **Account mapping**, **Change token**, and **Disconnect**.

| Dialog          | Content                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Buttons                                     |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Connect a bank  | First Bank (Monobank or Wise), then the address of the token of that bank, which can be selected, and the field Token. After Check (wide): Institution, a row per account of the bank with its name, currency, Account, and Import from (for an account that holds several currencies, as a Wise profile, the choices of Account are the accounts without a currency), under them the IBAN the chosen account gets (Caption) or a warning message box when its IBAN differs, and `A first import takes about a minute per account and month.` | Cancel, Check; after Check, Cancel, Connect |
| Account mapping | Wide: the rows of the accounts, as in Connect a bank.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Cancel, Save                                |
| Change token    | The address of the token and the field Token.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Cancel, Change                              |
| Disconnect      | A warning dialog `Disconnect <institution>?` with `Imported transactions stay`.                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Cancel, Disconnect                          |

**Claude MCP** (`Bot`): what Claude Desktop may read and change through the app, and how to connect it ([Claude MCP](claude-mcp.md)). The switches are kept on the computer (`settings.json` in the folder of the app), never in the database. A new install has Classification Rules and Statement Formats on Write and the other rows on Read.

| Group               | Setting              | Control                                       | Behavior                                                                                                    |
| ------------------- | -------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| What Claude may use | Classification Rules | Toggle group, single choice: Off, Read, Write | Write includes Read: export, previews, and versions, plus replacing the rules and restoring their versions. |
| What Claude may use | Statement Formats    | Toggle group, single choice: Off, Read, Write | The same for the statement formats.                                                                         |
| What Claude may use | Expenses & Incomes   | Toggle group, single choice: Off, Read, Write | Read: the two tables, page by page. Write includes Read and lets Claude update their categories and flags.  |
| What Claude may use | Other Data Tables    | Toggle group, single choice: Off, Read        | Every other table, page by page; the previews that answer transactions need it too.                         |
| What Claude may use | Reports              | Toggle group, single choice: Off, Read        | The summaries of the report pages.                                                                          |

**Add to Claude Desktop**, a group without rows: the text `Add this to <file> and restart Claude Desktop. Claude reaches your data only while HomeCapital is open. Claude Desktop asks you before each tool Claude uses, unless you allowed it always.`, with the file of Claude Desktop in Numeric style; under it the config of this install in Numeric style on a `surface` block with a `border` line, which scrolls sideways when it is wider; under it, at the right, **Copy** (secondary), which copies the config and shows `Copied` (or `Not copied`) in `text-muted` to its left. A refused change shows its reason in an error [message box](#22-message-boxes) between the groups, and the setting stays as it was.

### 3.6 Demo

The demo is a database of invented data of its own, opened from File → Open Demo and left by File → Open My Data ([Data storage](data-storage.md#demo)).

- **Welcome question.** On the launch that created a new own database, and on no other, the app opens an [alert dialog](#23-dialog-frame) with a `FlaskConical` icon in the neutral tone: `Welcome to Home Capital`, then `Look around with demo data, or start with your own.` and `You can open or remove the demo later from the File menu.`, with **Open Demo** (primary) and **Start with My Data** (secondary). It is 640px wide, so each sentence stays on one line, also in the smallest window, and it opens with the focus on Open Demo, so Enter opens the demo. Open Demo works as File → Open Demo; Start with My Data, X, and Esc close it and keep the empty own database. It never shows again.
- **Generating.** While the demo is generated, `Generating the demo...` with a turning `LoaderCircle` covers the whole window in `surface`, and the menu items of the demo are disabled. The app does not answer until it ends; then the pages load again on the demo.
- **Demo bar.** While the demo is open, a bar across the window under the header, in `warning-soft` with a `warning-border` line under it, which cannot be closed: a `FlaskConical` icon in `warning`, `You are looking at demo data. Your own data is not changed.` in `warning-text`, and on its right **Open My Data** (secondary) and **Remove Demo** (danger, `Trash2`). Remove Demo asks first: `Remove the demo?` with `This deletes the demo data.`, **Cancel** and **Remove Demo** (danger).
- **While the demo is open,** Settings → Backups shows the warning message box `Paused while the demo is open` above its groups, with Back up now disabled, and the first step of the import of a statement shows the warning message box `This goes into the demo data, which Remove Demo deletes.`

## 4. Patterns

### 4.1 Data Page

**All pages on the Data tab share the same layout and table behavior.** This section describes that behavior once. Everything specific to a page (columns, sorting, filters, dialog fields, and so on) is in that page's card in [5. Data Pages](#5-data-pages).

```
Title                                              [+ Add] [Export CSV]
Total expenses
32,919.92 EUR
248 matching records
[Filters ▾] [Columns ▾] [🔍 Search...]       ← toolbar (nothing selected)
┌ Selection bar (replaces the toolbar while rows are selected) ─────────┐
│ [3 selected ✕]                                 [✎ Update] [🗑 Delete] │
└───────────────────────────────────────────────────────────────────────┘
┌ Filter panel (only when expanded) ──────────────────────────────────┐
│ Filters                                                   Reset   ✕ │
│ Mandatory        Regular          Currency                          │
│ [All|Yes|No]     [All|Yes|No]     [EUR|UAH|USD]                     │
└───────────────────────────────────────────────────────────────────────┘
┌ Table ────────────────────────────────────────────────────────────────┐
│ ☐ │ COLUMN ▲ │ COLUMN │ ...                                       │   │
│ ☐ │ ...                                                           │ ✎ │
└───────────────────────────────────────────────────────────────────────┘
1-10 of 248   [«] [‹] 1 / 25 [›] [»]   Rows per page [10 ▾]
```

The page title is in Title style. The title row keeps the height of the page header buttons (38px), so the title and what follows stay in the same place on pages without them. The title is never broken into lines: where the working area is too narrow for the title and the buttons in one row, the buttons go to the next line, still on the right. When a report opened the page through a deep-link, a breadcrumb pill (`surface-subtle`, `border` on hover, with an `ArrowLeft` icon and "Back to Expenses Report" in Label style) sits in a row above the title row so the page heading keeps its horizontal position. See [6.1](#61-reports-expenses).

#### Page Header Buttons

| Button         | Icon       | Style     | Action                                                             |
| -------------- | ---------- | --------- | ------------------------------------------------------------------ |
| **Add**        | `Plus`     | Primary   | Opens the Add dialog ([4.2](#42-add--edit-dialog)).                |
| **Import CSV** | `Upload`   | Secondary | Transactions only: the [CSV import wizard](#45-csv-import-wizard). |
| **Export CSV** | `Download` | Secondary | Saves all matching records as a CSV file ([4.6](#46-csv-export)).  |

#### Toolbar

The toolbar is one row: Filters, Columns, and Search on the left, 8px apart, and the page's own controls, if any, on the right. Every control in it is 34px high ([Toolbar size](#2-components)), and the row keeps that height.

- **Filters** button (secondary, `Filter` icon plus a chevron): expands or collapses the filter panel below the toolbar. The chevron points down (`ChevronDown`) when the panel is collapsed and up (`ChevronUp`) when it is expanded. The panel is collapsed by default. While any filter differs from its default, a small `accent` dot sits on the `Filter` icon, and the button's accessible name is "Filters, changed". A page without filters has no Filters button.
- **Columns** dropdown: a multi-select dropdown ([2.1](#21-multi-select-dropdown)) with one option per column, named as the column header. It chooses which columns are shown: every column is ticked by default ("All columns") except those the page card hides at first, and unticking one hides it. Every column can be unticked; the table then shows only the checkbox and Edit columns. The trigger names the choice: "Columns with data" while that is on, "Default columns" while the columns are those the page opens with, "All columns" with every column ticked, and otherwise as any multi-select dropdown does. While Columns with data is on or the columns are not those the page opens with, an `X` before the chevron, with the tooltip "Reset to default columns", shows them again; its room is kept while it is hidden, so the trigger keeps its width. A page that lists records with many empty values may add **Columns with data** above Select all, then a divider: a checkbox that, while ticked, shows the columns the page opens with and every other column with a value in at least one record the filters, the search, and the year match. It follows a change of the filters, the search, the year, or the records, but not of the page or the sort. Ticking or unticking a column, or the `X`, unticks it. It is off when the page opens.
- **Search** field (`Search` icon, placeholder "Search..."): empty by default. It is 320px wide; when the row is short of room it narrows first, down to about 112px, while the buttons and dropdown keep their width. It updates the table 300 ms after the last keystroke. While it has text, an `X` button with the tooltip "Clear search" sits at its right end; it and Esc in the field clear the search at once. It matches text anywhere inside a value, ignoring case, and looks at the **raw (unformatted) values of every column the page has loaded**, including columns hidden with the Columns dropdown. Example: an amount stored as `1234.5` is found by `1234.5`, not by `1,234.50`. Yes/No flags (Mandatory, Regular) are not searched.
  The toolbar is shown only while no rows are selected. When at least one row is selected, the selection bar takes its place.

- A filter may hide columns that are empty in every record it keeps, such as the columns of what was received while Transfers shows what was sent. The columns are shown again when the filter is changed back or reset; Columns still shows and hides them one by one.

#### Selection Bar

The selection bar replaces the toolbar **while at least one row is selected**. It sits in the same place and has the same height as the toolbar, so the table below does not move. It has no background or border of its own. On the left, the count and an `X` that clears the selection sit together in a chip: a 34px box with a `border-strong` border and Medium radius, 12px padding before the count and 4px after the `X`, starting at the left edge like the Filters button.

| Position | Element             | Appearance                                                                                                                                                                                               | Action                                                                                                       |
| -------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Left     | **N selected**      | Label style, `heading`, in the chip. The noun follows [1.5](#15-texts-and-plurals): "1 selected", "3 selected". With every matching record selected, such as by the header checkbox: "All 142 selected". | Shows how many rows are selected across all pages of the table.                                              |
| Left     | **Clear selection** | `X` icon button in the chip after the count: 28px with a 16px `text-faint` icon that turns `text` on hover, no background, tooltip "Clear selection"                                                     | Deselects every row on every page. Keyboard focus moves to the first control of the toolbar that comes back. |
| Right    | **Update**          | `SquarePen` icon, accent button                                                                                                                                                                          | Opens [4.3 Bulk Update](#43-bulk-update).                                                                    |
| Right    | **Delete**          | `Trash2` icon, danger button                                                                                                                                                                             | Opens [4.4 Deletion](#44-deletion).                                                                          |

- While the selection bar is shown, the Filters button, the Columns dropdown, and the search field are hidden. Changing any of them would clear the selection anyway ([Row Selection](#row-selection)).
- An expanded filter panel stays where it is while rows are selected, so the table does not move: its filters and Reset are disabled, and its close button still closes it. When the selection ends, they work again.
- When the selection ends in any way (Clear selection, unticking the last row, after any change to the records), the toolbar comes back.
- A page without row selection has no selection bar.

#### Total

Every page whose records have amounts converted to the display currency shows a total block (Expenses, Incomes, Transfers, Investments, Dividends, Taxes, Commissions). Categories, Currencies, Rates, and Stock Prices have no total. The total block sits between the page title and the toolbar. It is a standalone card at least 320px (`min-w-80 self-start`) wide, so it keeps a constant width regardless of the window width and from `0.00 €` to `100,000,000.00 CHF` with the warning icon: `surface-muted`, a `border` border, Large radius, padding 16px. It has three lines:

| Line   | Example                                                                      | Style                                     |
| ------ | ---------------------------------------------------------------------------- | ----------------------------------------- |
| Header | "Total Expenses" on the left, "248 records" on the right                     | Caption, `text-muted`                     |
| Amount | "32,919.92 €"                                                                | Display (`text-2xl font-bold`), `heading` |
| Scope  | "2025 · EUR · Table in converted currency" (or "Table in original currency") | Caption, `text-muted`                     |

- The amount is the sum of **all matching records**, not only the current page, converted to the currency selected in the header.
- "Matching records" means everything left after the year, the filter panel, and the search are applied. The block updates as soon as any of them changes.
- The top-right count is the count of matching records (or what the page card names, e.g. `matching buy` on Investments), following [1.5 Texts and Plurals](#15-texts-and-plurals): "1 record", "248 records".
- The bottom scope line shows `{year} · {currency} · Table in converted currency` (or `Table in original currency` when the header's amounts toggle is off, and `All years` when "All" is selected in the year filter).
- The amount is followed by the symbol of the header's currency (`€`, `$`, `₴`); the warning names the currency by its code.
- If nothing matches, the block shows `0.00 {symbol}` and "0 records".
- A page with several totals (Investments) shows a block for each in one row, 12px apart, which wraps where the working area is too narrow. Each block counts its own records and has its own warning.

Pages without a total have no total block.

#### Unconverted Amounts

Conversion to the display currency can fail for a record when no exchange rate for its currency pair is stored, even an older one (for example, the app is offline and the rate was never downloaded). The page still works normally:

- The **Amount** and **Currency** cells of that record are empty. Original Amount and Original Currency are shown as usual.
- The record counts as zero in the total.
- A `warning` `TriangleAlert` icon appears right after the total amount, **only while at least one matching record is unconverted**. It is not a button: hovering it, or reaching it with Tab, shows the tooltip "N record(s) could not be converted to {CUR} and are not included in the total."
- The icon and the count follow the matching records, so they update together with the total.

#### Table Layout

- Column headers are in Overline style, `text-secondary`, on a `surface-muted` background. In table headers "Currency" is written "Ccy" and "Original" "Orig." ("Orig. Amount", "Orig. Ccy"); the Columns dropdown and exported files use the full names.
- On a page with converted amounts the Amount and Currency columns follow the [amounts toggle](#32-header): converted amounts, with empty cells for an unconverted record, or the original amounts and currencies of every record. Their headers, widths, and Columns entries stay the same, and the total block stays converted. Switching the toggle never loads the rows again: they keep their order, the selection, and the page. A sort on Amount or Currency is by the values shown when its header was clicked; after a switch the rows stay in that order and the header shows no arrow until the toggle is switched back. Clicking the header then sorts by the values shown, ascending.
- The table has no scrolling of its own. It grows with the number of rows on the current page, and the whole working area scrolls, from the page title down to the pagination row. If the columns are wider than the window, the table scrolls horizontally inside its frame; the checkbox column stays at the left edge and the edit column at the right edge, over the cells that pass under them.
- The table always fills the width of the working area. Columns are packed to the left, and any empty space is on the right, before the edit column.
- A column is as wide as the wider of its header and its widest value on the page; headers and values never wrap, and headers are never cut. Some columns have a minimum width so the table keeps its shape between pages, also when no rows are shown: a date column fits `2026-01-01`, an amount column fits `100,000.00`, a long description column, such as the Name column of Categories and of Currencies, is always 240px wide, a badge column, such as Category, is at least 192px, so names up to about 18 characters keep its width, a column of [fixed value badges](#fixed-value-badges) is as wide as the longest of its values (128px for a type or a kind, 160px for Asset Class, 96px for Operation), a column of two row icon buttons, such as Order of Currencies, keeps their width in rows without them, and a sync status column, such as Status of Currencies, fits "Outdated rates".
- The **edit column** is always the last column of the table. It has no header text and holds two row icon buttons per row, 4px apart: **Edit** (`SquarePen`) and **Delete** (`Trash2`), each with its name as a tooltip. If the table scrolls horizontally, the edit column stays at the right edge. It cannot be sorted, is not listed in the Columns dropdown, and is never exported.
- Rows are separated by `border` lines and get a `surface-muted` background on hover. Rows show the pointer cursor: a click on a row opens its [details panel](#details-panel), and the row of the open panel keeps the `surface-muted` background. The text of a row can still be selected and copied. On a table without a details panel rows show the text cursor.
- The rows take at least the height of 5 rows, so the table does not jump while a search finds few records or none. A line closes the last row; the space under it has no lines.
- Values are displayed as described in [1.4 Value Formats](#14-value-formats).

#### Empty State

If there are no rows, the area of the rows shows the empty state ([2. Components](#2-components)). The header row stays, and the header checkbox is disabled.

- While a search or a filter is set: **"No matching records"**, with a Secondary button **Clear search and filters** under it, 12px apart. It empties the search and sets the filters back to their defaults at once.
- Otherwise: **"No {records} yet"**, with the name of the table in lowercase, for example "No expenses yet".

#### Loading

- A page opened from another page keeps that page in sight, as it was, until its first rows arrive, then shows whole at once; a page already open behind a Back link shows at once. If the rows take longer than 300 ms, the page shows with the controls only. Until the first rows arrive, only the controls are shown: the page title with its buttons (Export CSV enabled) and the toolbar. The total, the table, and the pagination keep their place but are hidden, so they appear at once. If they take longer than 300 ms, a spinner appears in the middle of the working area and stays at least 400 ms ([Loading indicator](#2-components)).
- While new rows load (after a change of the search, a filter, the sort, the page, the year, or the currency), the table keeps showing the previous rows.
- If the rows take longer than 300 ms, a spinner appears in the middle of the area of the rows and stays at least 400 ms. The previous rows under it fade to 50% and do not react to clicks.

#### Load Error

If the rows cannot be loaded, the area of the rows looks like the empty state, with a `danger` `CircleAlert` icon and the `danger` text "Could not load the records". The header checkbox is disabled, the pagination reads "0 of 0", and the selection is cleared. The next change of the search, a filter, the sort, or the page tries again.

#### Sorting

- Click a column header to sort by that column. Clicking again cycles through ascending, descending, and unsorted. A header that sorts can also be reached with Tab and pressed with Enter or Space, and it gets darker (`text`) on hover.
- The sort direction is shown next to the header name: `ChevronUp` for ascending and `ChevronDown` for descending. An unsorted column shows no arrow but keeps its room, so sorting never changes the width of a column. In a right-aligned column (amounts) the arrow is on the left of the name, so the name stays above the numbers.
- The default sort is defined in the page card.
- The checkbox column cannot be sorted.
- Hiding a sorted column with the Columns dropdown keeps the sort; its arrow shows again when the column is shown.

#### Row Selection

- Each row has a checkbox in the first column.
- The header checkbox selects all matching records, on every page of the table:
  - Empty: no records are selected.
  - `Minus` (dash): some records are selected.
  - `Check`: every matching record is selected.
- Clicking it when it is empty or shows `Minus` selects every matching record; clicking it when it is checked deselects all.
- The header checkbox has no state of its own. It always reflects the whole selection: unticking rows after selecting all shows `Minus`, and ticking them again shows `Check`; ticking every record one by one also shows `Check`. Any change to the selection (including **Clear selection**, a bulk update, or a delete) updates it immediately.
- The selection is kept when you move to another page of the table or change rows per page, so you can select rows across several pages. The "N selected" count in the [selection bar](#selection-bar) includes rows on all pages.
- **The selection is cleared** when the search, any filter, or the year changes, so a bulk action never applies to rows that are no longer visible.
- After a bulk update, a delete of the selection, or an import, the selection is cleared. Adding or editing a record, deleting one record with its row's Delete button (the record leaves the selection), or Refresh ([4.9](#49-exchange-rates-updated)), keeps it. The search, filters, sorting, and current page stay.

#### Editing a Row

A row's Edit dialog ([4.2](#42-add--edit-dialog)) opens by the **Edit** button (`SquarePen` icon) in the row's last column, or by the Edit button of its [details panel](#details-panel). A double-click on a row opens nothing.

The Edit and Delete buttons do not change the row selection, and editing one row does not clear the selection of others.

#### Details Panel

Every data page has a details panel: the values of one record and, where other records can point at it, those records. The title is the record name and "Details", such as "Expense Details"; a page card names another title. On Currencies, whose rows are not edited or deleted, the panel has no Edit and no Delete ([Currency Details](#currency-details)).

- A click on a row opens the panel for that row. A click on the checkbox or the buttons of the row, or one that ends a text selection, does not. A click on another row shows that row.
- From the keyboard: Tab stops at every row, before its checkbox and buttons; the row shows a 2px `focus` ring inside its edges, the same over its pinned checkbox and edit cells. The ring of the last row of a full table follows the rounded corners of the table frame. **Enter** or **Space** on a row opens its panel. While no panel is open, **Up** and **Down** move the focus to the previous or the next row of the page. While a panel is open, **Up** and **Down** show the previous or the next row in it and move the focus to that row, wherever the focus is, unless a field, a dialog, or an open dropdown takes the keys. Up and Down stop at the first and the last row of the page. While a panel is open, **Left** and **Right** open the previous or the next page of rows and show its first record in the panel; they do nothing on the first and the last page. A panel closed while that page loads stays closed. An arrow pressed with Alt, Ctrl, or Cmd is left to the system.
- The panel lies over the right side of the working area, 400px wide in a window of 1250px and wider, 32% of the width of a narrower window, and 360px at least, from the header to the bottom of the window, on a `surface` background with a `border` line on its left and a shadow. The page under it keeps its width and is not dimmed, but the pagination row ends left of the panel, so the page of rows stays in sight; the part of the page left of the panel still takes clicks.
- Top to bottom: the title in Heading style, such as "Account Details", with the close button of a dialog on the right; a `border` line across the panel; the values of the record, each as its name in `text-muted` on the left and the value on the right, by the rules below; the names stand in a column as wide as the longest name, and the values in the rest of the width, 16px after it and aligned to the right, so no value starts left of where the names end; a Secondary **Edit** button (`SquarePen`), which opens the Edit dialog of the record, and 8px after it a Danger **Delete** button (`Trash2`), which opens [Confirm Deletion](#confirm-deletion) for the record; a `border` line across the panel; **Related Records** in Overline style, `text-muted`; then one text button per table of related records. A page may add a section of its own under Related Records, after a `border` line across the panel: its title in Overline style, `text-muted`, then its lines, each a name in `text-muted` on the left and a value on the right, or one text in `text-faint` while it has none; a Secondary button with the title of the section (`SquarePen`) stands between Edit and Delete and opens the dialog that edits the lines. Income Categories have such a section, Taxes ([5.6](#56-income-categories)).
- **Loading**: every section of the panel loads what it shows of the record, such as its related records, its history, its fees, or the accounts of a statement. A panel opened while none is open shows once all of them are loaded, so it opens whole and nothing moves in after; if they take longer than 300 ms, it shows without them and each fills in as it loads. When the panel moves to another record, the whole panel, its values and every section, keeps showing the record before until all the sections of the new record load, or 300 ms pass, so it changes in one step: a section that loads first waits for the others. Back to the record shown before, while the next one still loads, waits for its sections too. Until then the links of a section do nothing.
- The values follow these rules on every page; a page card names only what it does differently:
  - **Which values**: every column of the table, hidden ones too, and never the edit column. A value is left out for a record when the Add / Edit dialog does not show its field for such a record: an account of Cash has no Account Number and no IBAN.
  - **Order**: the order of the fields in the Add / Edit dialog.
  - **Name**: the full name, never the short header of the table ("Currency", not "Ccy"). When the dialog, the Columns dropdown, or an exported file names the value more fully than the table header, the panel uses that name: "Last Four Digits" for the Number column.
  - **Value**: as the table cell shows it, with its icons, badges, and formats, and in the font of the cell: a date, an amount, and a rate in Numeric style, as in the table.
  - **Amount and currency**: always the original amount and the original currency of the record, whatever the [amounts toggle](#32-header) makes the table show, under their own names, "Original Amount" and "Original Currency".
  - **Icon alone**: what the table shows as an icon or a swatch alone has its value in words 8px after it: "Yes" or "No" after a flag, "Bank" or "Broker" after the icon of a kind, the hex code after a color, written as the color field of the Add / Edit dialog writes it: lowercase, in Numeric style and `text-secondary`.
  - **Empty value**: an em dash in `text-faint`.
  - **Long value**: a text is whole in the panel, not cut at the length the table cuts it at. The value of a long text column, such as a Description or a Name, stands right of its name while it fits there on one line; a longer one, or one with line breaks, stands under its name, 4px below it, across the whole width of the panel and aligned to the left, on as many lines as it needs, keeping the line breaks it was written with. Any other value stays on one line; one that does not fit the room right of its name is cut with "..." and shown whole, as text without icons, in a tooltip. The name of the value is never cut.
  - **Several values in one column**: a column that shows several values has a row for each: an account column gives "Institution" and "Account".
  - **Groups of values**: a page may list the values in groups with a `border` line between two groups, such as what was sent and what was received of a transfer.
  - **A value the table does not show**: a page may add a row after a column for a value computed from it, such as "Expected Taxes (6%)" under the Category of an income; its name may carry something of the record. The row is left out for a record without that value.
- A page may show the status of the record after the title, as a status badge: "Linked" or "Unlinked" for a transfer.
- A page may add a button of its own between Edit and Delete, with its own icon and a name that says what it does for this record: **Link** or **Split** for a transfer, **Split** for an expense, an income, and a tax made of a transaction, **Resync** for a stock and a currency.
- A page may add sections at the end of the panel that load and write by themselves: [Fees](#fees) of an income, a transfer, an investment, and a dividend.
- **History**: a page of transactions, Transactions and Reconciliation, adds this section as the last one of the panel, after its own sections, after a `border` line across the panel: the title in Overline style, `text-muted`, then one entry per write, newest first: what it is about on the left, cut where its place ends, and its [time](#14-value-formats) on the right in Numeric Caption style, `text-muted`; under them the operation in Caption style, `text-muted`, wrapping; and under that, for an import, a line in Caption style per value it wrote, as its name with the value before and after: `Amount: 10.00 => 11.00`; a value empty before as its name with the value after: `Bank Category => 5411`; an empty value after as an em dash. An import is named by its file, with the operation Created, Updated, or Changed. A record of the transaction is named by its kind and its present label, `Expense · Groceries`, with its amount when the transaction has several records, `Expense · Pharmacy · 20.00`, and the operation Created, Approved (the answer of a review), or Edited, with Manual or Automatic and the rules for the first two: `Created · Automatic · Rule: Groceries`, `Rules: Groceries, SILPO`. An ignored transaction is `Transaction`, with `Ignored · Manual` or `Ignored · Automatic · Rule: Own cards`. A record without entries has no such section.
- A related-records button shows the count with its noun and, for records with a currency, their original currencies A→Z in brackets: "13 balances (UAH, USD)", "2 accounts", "1 expense (EUR)". Records of every year are counted. A record nothing points at shows "No relations" in `text-faint`. A page whose records nothing can point at, such as Expenses, has no Related Records and no line above it.
- A table listed once per operation, such as the transactions of a statement, has a button per operation that has records: "3 transactions created", "1 transaction changed".
- Clicking a related-records button opens the page of those records with the filter of this record applied and the filter panel open. A filter that has no control in the panel, such as the account on Statements, is still applied: the Filters button shows its dot and the panel its Reset, and Reset or Clear search and filters clears it. On a page that depends on the year the Year filter is set to All, so the page lists every counted record. The [coverage warning](#coverage-warning) of an account is about the selected year, so it keeps the Year filter as it is. The opened page shows a breadcrumb pill above its title row, as a page opened from a report does: "Back to Accounts", with the title of the page the link was on. While the pill is shown, that page stays mounted in memory (hidden), so Back shows the same page as it was left: its search, filters, sort, page of rows, details panel, and scroll position, and the Year filter as it was. A write on the opened page (add, edit, bulk update, delete, import) or opening a page from the menu removes the pill and lets the kept page go. Only the page of the last link is kept: a link on a page that has a pill keeps that page and lets the earlier one go.
- **X** or **Esc** closes the panel; Esc first closes an open dialog or dropdown. Leaving the page closes it.
- After a write on the page the panel shows the record and its related records as they are now; when the record is no longer among the rows shown, the panel closes.

#### Fees

The details panel of an income, a transfer, an investment, and a dividend ends with the section **Fees**, after a `border` line across the panel: what the record was charged ([fees.md](fees.md)). The Add and Edit dialogs of these records have nothing of fees: a record is added first, and its fees are linked in its details.

- The title in Overline style, `text-muted`: "Fees (1.4%)" with the [percent](fees.md#percent) in the currency of the header, or "Fees" when there is none. A small percent has more decimals: two below 0.1 ("0.04%"), three below 0.01 ("0.004%"), and "0%" below 0.001.
- A line per fee, in the order of [fees.md](fees.md#fees-of-a-record): on the left its kind ("Commission", "Tax", or "Hidden fee") with the type of the commission or of the tax after it in Caption style, `text-muted`, and under them its date in Numeric Caption style, `text-muted`; on the right its amount with the code of its own currency in Numeric style, then a **Remove** button, the small X of the app (16px icon, named "Remove Commission 5.00 EUR" in its tooltip). An [External](fees.md#external-fees) fee says so where its type stands, in the same style: "External" in place of the type Unknown, which would read as an unknown account, and after any other type ("Banking, External"); the cards of the choosers of fees and of Link Transaction name it the same way. The hidden fee has no button and keeps the place of one, so the amounts stand in one column. A record without fees shows "No fees" in `text-faint`.
- While the fees of another record load, the section keeps showing the fees it had, so it never empties and fills again and its buttons do not move; nothing is removed through a line until the fees of the open record are there. The same holds for the refund sections of a record.
- Under the lines, two Secondary buttons with a `Plus` icon: **Commission** and **Tax**. Each opens the chooser of the commissions or of the taxes; of the taxes only withholding taxes are offered. No commission and no tax is added or deleted here.
- **Chooser of fees**, a dialog "Add Commission" or "Add Tax": a `text-muted` line that says which fees are listed, a **Search** field, and a card per [candidate](fees.md#candidates) with a checkbox, its amount with its currency in Numeric style, its type, its date on the right, and its description under them. A click anywhere on a card ticks or unticks its fee; the card has a pointer cursor and a `border-strong` border on hover. Without a search text it lists the candidates of the record: commissions on its date and in its currency, taxes on the date and in the currency of what it received and below half of that amount; a search text, sent 300 ms after the last keystroke, looks further by the [rules of a search](fees.md#candidates): fees dated no earlier than the record and in its currency, taxes up to the amount they are taken from. "No matching commissions" (or taxes) in `text-faint` when the list is empty. Buttons: **Cancel** and **Add**, disabled until a fee is ticked. Add links the ticked fees at once, closes the chooser, and the section shows them. A failure stays in the chooser as an error message.
- **Remove Fee**: the Remove button of a line opens an alert dialog ([2.3](#23-dialog-frame)), Warning, with an `Unlink2` icon and the title "Remove Fee". The text: "Remove **Commission 5.00 EUR** from this transfer? The commission stays in Commissions, linked to nothing." Buttons: **Cancel** and **Remove** (danger button). Remove unlinks the fee at once and the section shows the fees as they are now.
- **Commission For** and **Tax For**, on Commissions and Taxes, are the other end: the record a fee is for. The Add and Edit dialogs of a commission and of a tax have nothing of it.
  - After the title of the details panel stands a status badge, as for a transfer: "Linked" (`Link2`, success) for a fee with a record, "Unlinked" (`Unlink2`, warning) for one without.
  - The panel has the section **Commission For** or **Tax For**, after a `border` line across the panel, with its title in Overline style, `text-muted`. With a record it shows the record as a card, as the chooser draws it, with its table in the singular in Caption style ("Transfer") 4px above its name; on the right the small X of the app, named "Unlink transaction". Without a record it shows "No linked transaction" in `text-faint` and, under it, a Secondary **Link** button (`Link2`).
  - Link opens the dialog "Link Transaction", laid out as Link Transfer ([5.16](#516-transfers)). Top to bottom: the fee itself as a card, as the chooser of fees draws it, with "This commission" or "This tax" under its date; a **Search** field; a toggle group of the tables, `Incomes / Transfers / Investments / Crypto Investments / Dividends`, single choice; and a card per [candidate](fees.md#candidates) of the chosen table, with its description under its values when it has one, and a Secondary **Link** button, which links the record at once and closes the chooser; while it is linked, the search, the toggle, and the Link buttons are disabled. Another table keeps the search text, and the records shown stay, dimmed and with Link disabled, until those of the chosen table arrive, so the dialog does not change its height in between. The table chosen when the dialog opens: Incomes for a tax; for a commission, Investments when its type is Broker, else Transfers. "No matching records" in `text-faint` when the list is empty. A failure stays in the chooser as an error message.
  - The X of the card opens an alert dialog ([2.3](#23-dialog-frame)), Warning, with an `Unlink2` icon and the title "Unlink Transaction". The text: "Unlink this commission from **Transfer Black -> Wise**? Both stay, and the commission is linked to nothing." Buttons: **Cancel** and **Unlink** (danger button). Unlink writes at once.
  - After a link or an unlink the rows load again, so the badge, the section, and the For column show the record as it is now.
  - The table has the column **For**, hidden until ticked in Columns, with the record as one line, such as "Transfer: Black -> Wise, 2026-03-30 1,000.00 EUR -> 2026-04-02 1,080.00 USD"; an exported file does not have it.
  - The filter **Link Status** (toggle group `All / Linked / Unlinked`; All), before Original Amount, as on [Transfers](#516-transfers): the fees with a record, or without one.

#### Refunds

On Expenses, Commissions, Taxes, Incomes, and Dividends a record with an amount below zero is money that came back. The page names it: a **Refund** of an expense or a commission, a **Return** of a tax, a **Reversal** of an income or a dividend. Transfers and Investments take no amount below zero.

- **Table**: the amount and the original amount of a refund are shown with their minus, and the total of the page is what was paid less what came back.
- **Add / Edit dialog**: a checkbox named Refund, Return, or Reversal stands after the row of Original Amount and Original Currency, unchecked. The amount is typed without a minus, and a ticked checkbox saves it as a refund; an amount of 0 is never one. Edit of a refund shows the amount without the minus and the checkbox ticked. Bulk Update has no such checkbox, as it does not change the amount.
- **Details panel**: a refund names its amount and currency after the page, "Refund Amount" and "Refund Currency" on Expenses, with the amount without the minus. Any other record shows Original Amount and Original Currency.
- **Filter**: a toggle group `All / Yes / No` (single choice, All) named Refund, Return, or Reversal, before Original Amount: the refunds, or the others.
- **Card of a record**, in Link Transaction and in the sections that show a linked record: laid out as a card of Link Transfer ([5.16](#516-transfers)). Its name in Label style, `heading`, with its date in Numeric Caption style, `text-muted`, at the right; under them its amount with the code of its currency in Numeric style, semibold, `heading`, with the button of the card at the right; and under them its description in Caption style, `text-muted`, whole, when it has one. A record of several parts, such as a transfer with both sides, has no date at the right and a line per part: its amount, then its date. A card with the small X that unlinks its record has the X in its top right corner, level with the first line of the card, and its date at the right of the amount.
- **Files**: a refund is an amount with a minus in an exported file and in an imported one. The file has no other mark of it.
- **Refund For**, **Return For**, or **Reversal For**: the details panel of a refund has this section, after a `border` line across the panel, laid out as [Tax For](#fees): the record it gives back ([refunds.md](refunds.md)) as the card the chooser draws, without its table, which is the one of the page, and with the small X on the right; or "No linked transaction" in `text-faint` and a Secondary button **Link** (`Link2` icon). On Commissions and Taxes it stands before Commission For or Tax For.
  - Link opens the dialog "Link Transaction": the refund itself as a card with "This refund", "This return", or "This reversal" under its date; a **Search** field; and a card per [candidate](refunds.md#candidates) with a Secondary button **Link** and its description under its values, or "No matching records". It has no toggle of tables: the records are of the page. In a window 560px high and more the card of the refund and the search stay in place while the candidates scroll under them, as in Link Transfer; in a lower window they scroll with the list. The same holds for the fee, the search, and the tables of Link Transaction of a fee. Link writes at once and closes the dialog.
  - The X opens the alert dialog "Unlink Transaction", Warning, with an `Unlink2` icon: "Unlink this refund from **Expense Clothing 200.00 EUR**? Both stay, and the refund is linked to nothing." Buttons: **Cancel** and **Unlink** (danger button).
- **Total and net**: under the Original Amount of a record that has refunds the details panel has two more values, each an amount with the currency of the record: "Total Refunded", "Total Returned", or "Total Reversed", what its refunds give back, and "Net Amount", what is left of the record. A record with a refund in another currency has neither.
- **Refunds**, **Returns**, or **Reversals**: the details panel of a record that has refunds lists them in this section, laid out as [Fees](#fees): the title with the percent given back, "Refunds (75%)", and a line per refund as a fee has, "Refund" with its date under it and its amount on the right without the minus, "50.00 EUR", and without its description, and a button that unlinks it after the same confirmation. The section has no button that adds: a refund is linked from its own details. A record without refunds has no such section.
- **Status badge and Link Status**: after the title of the details panel of a refund stands "Linked" (`Link2`, success) when it has its original and "Unlinked" (`Unlink2`, warning) when it has none; a record that is not a refund has no badge, but for the badge of a fee on Commissions and Taxes. The filter **Link Status** (toggle group `All / Linked / Unlinked`; All), before the filter of refunds, lists the refunds with an original, or without one; on Commissions and Taxes it also lists the fees that are not refunds by their record.
- **Mirrored fields**: a linked refund is classified as its original ([refunds.md](refunds.md#mirroring)). In Edit of a linked refund the mirrored fields are disabled, and under the first of them a Caption line in `text-muted` says "Follows the linked expense", with the noun of the page. Unticking the checkbox of a refund there enables them at once: saved so, the record is no refund and follows nothing. After a Bulk Update that left such values as they were, an alert dialog "Updated" says "2 refunds follow their linked expense: the values they share with it were not changed." with **OK**.
- **A refund of a fee**: in its details Refund For or Return For comes first, before Commission For or Tax For. It takes the record of the fee it is linked to, so its Commission For or Tax For is never empty and never has Link: the section is there only when the refund has a record. For a linked refund the section has no X either, and its line among the [Fees](#fees) of that record has no Remove button.

#### Linked Records and Transaction

A record made of a transaction ([Transaction Links](transaction-links.md)) and the transaction it was made of show each other:

- **Transaction**: the details panel of an Expense, Income, Tax, Commission, Dividend, Investment, or Crypto Investment made of a transaction has this section first, after a `border` line across the panel: Bank Description, Counterparty, and Operation Amount (`45.00 EUR` on a record of `1 152.30 CZK`) when the transaction has them, and the text link **Open transaction**, which shows [Reconciliation](#522-reconciliation) on the tab of the status of the transaction with its details open. A transfer has a section per side made of a transaction: **Sent Transaction** and **Received Transaction**.
- **Linked Records**: the details panel of a transaction lists its records, a card per record: the table ("Expense", "Transfer (outgoing)"), the label (the category, the type, the stock, the code of a crypto currency, or the other account of a transfer), the description, and the amount as its table stores it. A card opens the record on its own page, showing the records of the transaction with the details of the record open. Under the cards a Caption line says how much is linked, "Linked 100.00 of 105.00 EUR", and a pending transaction says what is left in `warning-text`, "5.00 EUR left". An ignored transaction without records says "Transaction is ignored".
- **Edit of a linked record**: Account, Date, and Original Currency are disabled under the [notice of locked fields](#2-components): "Account, Date, and Currency follow the linked transaction."; the amount may be changed. On Transfers only the account, the date, and the currency of the side made of a transaction are disabled. On Investments Date, Original Currency, Broker, and Operation are disabled under "Date, Currency, Broker, and Operation follow the linked transaction.", on Crypto Investments with Crypto Exchange and "Exchange" in its place; the quantity, the amount, and the stock or the asset may be changed.
- **Split of a linked record**: on Reconciliation, and in the details panel of an Expense, Income, or Tax made of a transaction that is not a linked refund (**Split**, `Split`, between Edit and Delete), Split opens the Add dialog of the table titled "Split Expense", "Split Income", or "Split Tax", with the values of the record, its description, and the amount empty; Account, Date, and Original Currency are disabled under the notice "Account, Date, and Currency follow the transaction.", and the primary button is **Split**. A refusal stays in the dialog on the amount: "Must be less than 50.00". After a split the details of a transaction stay open with both records, and a page of records loads its rows again.
- **Bulk Update** of records some of which are made of a transaction leaves their locked values and their amount as they are and says so in an alert dialog "Updated": "Skipped the locked fields of 3 linked records".
- **Filter**: a toggle group `All / Yes / No` (single choice, All) named **Linked to a transaction**: the records made of a transaction, or the others; on Transfers a transfer with a side made of one.

#### Pagination

The table shows one page of records at a time. The pagination row is at the very bottom of the page, under the table.

- The row starts at the left edge of the table and its three parts follow each other 16px apart, so nothing in it moves when the [details panel](#details-panel) takes the right side of the page:
  - The range: "**A**-**B** of **N**", where A-B is the range of records on the current page and N is the number of matching records. Example: "1-10 of 248". With no matching records it reads "0 of 0".
  - **First** (`ChevronsLeft`) and **Previous** (`ChevronLeft`) buttons, both disabled on the first page; the current page and the page count, for example "1 / 25" ("0 / 0" with no matching records, when all four buttons are disabled); **Next** (`ChevronRight`) and **Last** (`ChevronsRight`) buttons, both disabled on the last page.
  - **Rows per page** dropdown: 5, 10, 20, 50, 100. The default is **10**.
- The range and the page number keep the width of the longest ones the records can give, so the buttons stay in place from page to page; a shorter range ends at the buttons, so the gap before them stays 16px.
- The four buttons are 34px squares with a `border-strong` border and Medium radius, as high as the dropdown, with a 16px icon and a tooltip naming them: "First page", "Previous page", "Next page", "Last page". They are `surface-muted` on hover.
- The texts are in Body style, `text-muted`, and their numbers in Numeric style.
- On a narrow page the row wraps by whole parts, up to three lines: the range, then the four buttons with the page between them, which always stay on one line, then Rows per page with its dropdown. The dropdown is never narrower than "100".
- Sorting applies to all matching records, and the pages are cut from the sorted result.
- Changing the search, a filter, the year, or rows per page returns the table to page 1.
- After adding, editing, bulk updating, or deleting records, the table stays on the current page. If that page no longer exists (for example, updated records no longer match the filters), it moves to the last page.

#### Filter Panel

The panel is a `surface-muted` box with a `border` border under the toolbar, with 12px padding at the top and 16px on the other sides. Its first row holds the title **Filters** in Label style, `text`, like the titles of the filters, on the left, and on the right a **Reset** text link ([2. Components](#2-components)) and a close button, 8px apart. The row is as high as the title; the close button stands out of it evenly above and below. The filter groups start 12px below that row. Each filter is a group: its title in Label style, 8px above its control; while that filter differs from its default, a small `accent` dot (like the dot on the Filters button) sits 6px after its title. The groups stand in a row, 32px apart, and wrap to the next row, 16px below, when the panel is too narrow.

- **Reset** resets every filter to its default value. It is shown only while a filter differs from its default. The table updates right away after any filter change.
- The **close button** (`X` icon, tooltip "Close filters") collapses the panel, like the Filters button. It is 28px with a 16px icon and no background, like the X of a dialog: the icon is `text-faint`, and `text` on hover. Keyboard focus moves to the first control of the row above: Filters, or Clear selection while rows are selected.

Filters use toggle button groups and multi-select dropdowns ([2. Components](#2-components)). The filters of each page, with their defaults, are listed in its card.

An **amount range** filter is two amount fields ([2.5](#25-form-fields)) in one row, 8px apart, each 112px wide, with the placeholders "From" and "To" and the accessible names "{Filter} from" and "{Filter} to". Both are empty by default, and an empty field does not limit. It keeps the amounts between the two bounds, both included; a From above the To keeps nothing. The table updates on every typed character, as for search, and shows only the answer to the latest change.

#### State Persistence

Search text, filters, sorting, column choice, row selection, the current page, rows per page, and whether the filter panel is open are **reset whenever you leave the page**. They are not saved. The exceptions are going back to a report from a deep-link ([6.1](#61-reports-expenses)) and going back to the page of a related-records link ([Details Panel](#details-panel)): the page opens as it was left.

#### Exchange Rates Updated

When exchange rates change, the page keeps its rows and shows the refresh pill ([4.9](#49-exchange-rates-updated)).

### 4.2 Add / Edit Dialog

Uses the [dialog frame](#23-dialog-frame). The title is "Add {Record}" or "Edit {Record}" (for example "Add Expense", "Edit Category"). The fields are listed in the page card.

- **Add** opens with the default values from the page card. **Edit** opens with the same fields, filled with the row's current values.
- The fields are those of [2.5](#25-form-fields). Required fields have `*` after their label.
- Buttons: **Cancel** and **Save**.
- **Validation**: Save sends the form to the backend, which checks it. Errors appear in `danger-light` text under the field. An error disappears as soon as you change the field. The error texts are listed in the page card.
- **Saving**: while saving, all fields and both buttons are disabled, X and Esc do nothing, and Save reads "Saving...".
- **Success**: the dialog closes and the table refreshes. The table stays on the current page if it still exists ([Pagination](#pagination)).
- **Save error**: if the backend returns an error, an error message box ([2.2](#22-message-boxes)) without a title, with the error message, appears at the top of the dialog. The error of a field the dialog does not show is in that box too. The dialog stays open with the entered values, so the user can fix them and try again.

### 4.3 Bulk Update

This dialog opens from the **Update** button when at least one row is selected. Its title is "Bulk Update".

- Text: "Update **N selected record(s)**". Below it: "Select the fields you want to update and provide new values."
- The dialog lists one checkbox per field that can be bulk-updated (listed in the page card). **By default no field is ticked.**
- Ticking a field shows an input for it underneath. The user can change it. Unticking the field hides the input again.
- An input starts with the value every selected record has in that field, so a field left unticked is known to be the same on all of them. When the records differ in the field, or the value is empty, a date, a dropdown, and a text field start empty, and a toggle group, a checkbox, and a color start with the default the page card names in brackets. Ticking and saving an empty required field shows its required error.
- A field that shows nothing for the selected records is not offered and not saved. A field that depends on another depends on the value of a ticked field, and on what the selected records share in an unticked one.
- A field's checkbox shows the field's label and is named "Update {label}" for screen readers, so it is told apart from the input under it, which has the same label.
- When the user clicks **Update**, only the ticked fields are applied to all selected records, with the values shown in their inputs. Fields that are not ticked keep their previous values in each record.
- The **Update** button is disabled until at least one field is ticked. **Cancel** closes the dialog without changing anything.
- Saving and save errors work as in [4.2](#42-add--edit-dialog): while saving, Update reads "Saving..."; a backend error is shown in an error message box and the dialog stays open. The error of a field that is not ticked is in that box too.
- **Success**: the dialog closes, the table refreshes, and the selection is cleared. The table stays on the current page if it still exists ([Pagination](#pagination)).

#### Cannot Update

A page card can define records a bulk update keeps as they were (for example, a transfer the new account breaks a rule of). The other selected records are still updated, and then this dialog appears:

- Title: "Cannot Update", an alert dialog ([2.3](#23-dialog-frame)), Warning, with a `TriangleAlert` icon: the records that were kept are not an error.
- Text: "**Cannot update N {records}**: {reason}", with the reason of the page card.
- Button: **OK**.

### 4.4 Deletion

#### Confirm Deletion

This dialog opens from the **Delete** button of the selection bar, or from the **Delete** button of a row, which deletes that record only. Its title is "Confirm Deletion". A dialog with a second paragraph opens once that paragraph is known, so it opens whole.

- An alert dialog ([2.3](#23-dialog-frame)), Danger, with a `Trash2` icon. The text: "Are you sure you want to delete **N selected record(s)**? This action cannot be undone." From a row, it names the record as Cannot Delete does: "Are you sure you want to delete **Groceries**? This action cannot be undone."
- On Incomes, Transfers, Investments, Crypto Investments, and Dividends, when commissions or taxes are linked to the records, a second paragraph says that they stay: "2 commissions and 1 tax charged on them will stay, linked to nothing." ("charged on it" for one record).
- On Statements a second paragraph says what the undo does: "3 transactions they created will be deleted, 1 value they wrote will go back to what it was before, and 2 values written again later will stay." A count of values that is 0 is left out: "64 transactions they created will be deleted."
- Buttons: **Cancel** and **Delete** (danger button).
- Saving and save errors work as in [4.2](#42-add--edit-dialog).
- **Success**: the dialog closes, the records are removed, the table refreshes, and the selection is cleared (from a row, only that record leaves it). The table stays on the current page if it still exists ([Pagination](#pagination)).

#### Cannot Delete

A page card can define records that cannot be deleted (for example, a category that still has expenses). If such records were part of a delete, the other selected records are still deleted, and then this dialog appears:

- Title: "Cannot Delete", an alert dialog ([2.3](#23-dialog-frame)), Warning, with a `TriangleAlert` icon: the records that were kept are not an error.
- Message: defined in the page card. It names the records that were not deleted and explains why.
- Button: **OK**. It also closes with X or Esc.

#### Resync

This dialog confirms deleting data the app downloaded and downloading it again: the prices of a stock ([Resync Prices](#resync-prices)) or the exchange rates of a currency ([Currency Details](#currency-details)). It opens from the **Resync** button of the details panel.

- An alert dialog ([2.3](#23-dialog-frame)), Danger, with a `RefreshCw` icon. The page card gives the title and the text, which names what is deleted in bold and ends with "This action cannot be undone."
- Buttons: **Cancel** and **Resync** (danger button).
- Saving and save errors work as in [4.2](#42-add--edit-dialog). A refused resync, such as "No network connection", is shown in the dialog, and nothing is deleted.
- **Success**: the dialog closes at once, and the download runs in the background. The statuses of the page show it as any sync.

### 4.5 CSV Import Wizard

Only Transactions imports a file, through the wizard of statements, which opens from **Import CSV**. Its title is "Import Statement". A file is read by a statement format: how the files of one kind of one institution are read, as one or more steps. A step is one named reading of the file (its Map and its Filter); a row taken by several steps gives a transaction per step, and a row no step takes is not imported.

A step indicator at the top shows **1 Upload → 2 Format → 3 Steps → 4 Preview → 5 Result**:

- The current step has a `primary` circle with its number in `on-primary`.
- Completed steps have a `success` circle with a `CircleCheckBig` icon.
- Future steps have a `border` circle with a `text-muted` number.
- Between the steps is a 16px `text-faint` `ChevronRight`, 12px from the steps beside it, the same in every state; the indicator is centered. Where the indicator is narrower than 512px, as in the narrowest window, the steps and chevrons are 8px apart and a name 6px from its circle, so every step name still shows whole.
- In a dialog narrower than a standard one, the fields of a step take new lines instead of being squeezed: the file settings stand one under another, and the value of a filter goes under its column and condition. Nothing scrolls sideways but a wide preview table.

Closing the wizard in any way resets it to the Upload step. The wizard can be closed at any step except while an import is running: then X is disabled and Esc does nothing, so the outcome of the import is not lost.

**After an import finishes**, whether it worked or failed:

- the table refreshes and returns to page 1;
- the selection is cleared;
- the year list is refreshed ([3.4 Year Filter](#34-year-filter)).

The file is read on the user's computer; only the rows each step takes and its column mapping are sent to the import. A value set by hand is sent as a column of its own, after the columns of the file.

#### Upload

- A dashed drop area with a `border-strong` border, a 40px `text-faint` `Upload` icon, the text "Drop your CSV file here" in Subheading style, the `text-muted` hint "One .csv file, comma, semicolon, tab, or pipe separated", and a wide primary **Browse Files** button.
- While a file is dragged over the area, the border turns `primary` and the background `surface-muted`.
- Only `.csv` files are accepted, by the `.csv` extension ignoring case:
  - **Browse Files** opens the system file dialog limited to `.csv` files, so other files cannot be picked there.
  - A file of another type dropped on the area is not opened. Instead, the `danger-light` text "Only CSV files can be imported." appears under the drop area. It disappears as soon as a `.csv` file is dropped or picked. Only one file can be imported at a time; if several files are dropped, only the first `.csv` file is used.
- A file with nothing to import stays on Upload with a `danger-light` text under the drop area: "The file is empty." when it has no rows, "The file could not be read." when it cannot be opened, such as a file deleted after it was picked. A file with only a header goes on: it is a statement without transactions ([Preview](#preview)).
- Headers are trimmed. An empty header is named `Column {N}` (counting from 1), and a header that repeats an earlier one, ignoring case, gets a number: `Name (2)`, `Name (3)`, skipping a name the file already has.
- Button: **Cancel**, and **Next** after Back from Format.

#### Format

- **Format**: one framed block (`surface-muted`, `rounded-lg`) named "Format and account". Its first row: **Format** (dropdown of the stored formats that fit the file, the one used last chosen, and **No format**) with a soft green `found` badge while a stored format is applied; and on the right the institution of the format as text, after the icon of its kind, or with No format the **Institution** dropdown (with the icons of the kinds; "Institution is required" after Next without one). Under them, in one row, **Account**, the account of the file: **From the rows** first, then the accounts of the institution, each without the institution (`Main CZK 47••••3344`); and **Card**: **No card** first, then the cards of the institution, or of the account chosen, active first, each as `Black UAH •• 0727` with Closed after a closed one. Picking a card sets Account to its account; picking another account, or From the rows, clears a card not of it; No card clears the card and keeps the account; another institution shows no card. A format stores the account and the card and opens with both; the import sends the card, whose currency the rows of the account of the file without a currency take. A Caption hint under the row, "Used for rows that get no account from their step". Under it **Time zone**, the zone the file writes its dates and times in: a searchable dropdown of the catalog of time zones, `UTC` first, then in the alphabetical order of region and city; an option reads `Europe, Prague` with `UTC+01:00 / +02:00` after it in muted Caption (`UTC+04:00` for a zone with one offset), and `UTC` alone; the search finds a zone by its region, its city, its country, and its name ([Import formats](import.md#time-zones)). A format that fits the file fills it; a file no format fits starts with the zone of the computer. Then the button **File: {name}** (`FileText`), which picks another file, the [file settings](#file-settings), and "Preview (first 5 rows)" of the table. A format fits a file when every column its steps map and every column they filter by is a header of one of its top 50 rows; headers are compared ignoring case, surrounding spaces, and text in round brackets, so `Amount (EUR)` and `Amount (USD)` are one column.
- Buttons: **Back** (returns to Upload) and **Next** (goes to Steps).

#### File Settings

Three single-select dropdowns in one row, each a third of it (one under another where the row is narrower than 448px). All are detected automatically when the file is uploaded, and the detected value is selected.

| Setting        | Options                                                                                               | Automatic detection                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Separator**  | Comma `,` / Semicolon `;` / Tab / Pipe `\|`                                                           | The character that splits the most of the 10 rows after the header row into as many columns as it; the header row is found as for **Header row**, among the rows this character gives. A character that does not split the header does not count. A tie goes to the first in the list; Comma when none splits the header.                                                                                                                                                                                                                                                                                                                                |
| **Encoding**   | UTF-8 / Windows-1251 (Cyrillic) / Windows-1250 (Central European) / Windows-1252 (Western)            | UTF-8 if the file starts with a UTF-8 byte order mark or the whole file is valid UTF-8. Otherwise the Windows encoding whose first 64 KB have the most plausible words: words with letters outside ASCII whose letters are all Cyrillic, or all Latin with at most half of them outside ASCII. A tie goes to Windows-1251, then 1252, then 1250. Central European text reads as plausible words in 1252 too ("Příchozí" as "Pøíchozí"), so a tie between 1252 and 1250 goes to 1250 when at least a tenth of the words have a sign of it: the letters ý, š, ž, or two letters outside ASCII side by side of which 1250 reads one otherwise ("øí", "Èá"). |
| **Header row** | The top rows of the file, 50 at most, each named by its number and its cells: `3: Date, Amount, Kind` | The first of the top 50 rows with as many cells as most rows of the file have, more than half of them filled; of two numbers of cells as common, the larger. Row 1 when none of them has.                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

- Changing a setting reads the file again with the new value and keeps the other two. The formats that fit are found anew, and the steps keep their columns, which they name by header.
- The table starts at the header row: the rows above it, such as the summary of a bank statement, are not shown, counted, or imported. Rows are numbered without the empty lines of the file.

#### Steps

- **Steps**: a table of the steps, Step, Account (the step's own account, named with its institution when it is of another one, `Binance - Main`; `From the rows`; or the account of the file with ` (file)`), Rows, and In other steps, with Edit and Delete icon buttons; a click on a row opens its details (Filter, Sign, Set, Columns, a calculated field with its formula in place of a column); a step whose amount includes the commission shows a second pill "Includes commission" next to its Sign, or "Includes commission paid by the other side". A step that names no account while the file has none is marked `Maps no account`. Under the table **Add step** and "Unmatched Rows Preview (first 5 rows)" with **Download** and "25 rows are not taken by any step". Next with no step stays with an error, but a file with only a header needs no step. When no step takes a row, Next goes to Preview as for a statement without transactions.
- Buttons: **Back** (returns to Format) and **Next** (goes to Preview).

A step opens in a view of its own with Map, Filter, and Preview under an indicator of their own. **Back** on its Map leaves the step as it was; **Done** on its Preview keeps it and returns to Steps.

#### Map of a Step

- **Step name**, `Transactions` for a new step. A new step starts with the columns mapped by the names and the aliases of the fields.
- A message box shows whether the mapping is complete:
  - Success: "All required fields are mapped".
  - Warning: "Please map all required fields: …", the missing fields separated by commas.
  - While the file has no account, a step has to give the account of its rows: "Please map at least one account field: Account, Account Number, Card Number". Success shows only when no warning does.
- A list, "Map statement fields to CSV columns", shows the fields in the groups of the mode of the institution chosen on Format ([5.19](#519-transactions)), each group under its name in Label style, `text-heading`; another institution regroups the fields and keeps what the steps map. Each row shows the field name on the left, required fields marked with `*` (`Date *`), and on the right a dropdown of where its value comes from:
  - **Do not import**: the field takes no value from the file.
  - **Set a value**: the field takes one value set by hand for every row, such as a currency the file does not name. The row gets a second line: "Value for every row" in `text-muted` on the left, and on the right, under the dropdown and up to 240px wide, the input of the value: for Account the accounts of the institution first, then those of Cash and of the crypto exchanges, each with its institution, a dropdown with search of every currency for a currency, a text field for any other field. A required field counts as mapped once the value is not blank; a blank value of an optional field is not imported.
  - **Calculate a value**, for a field that is a number only (Amount, Quantity, Price, Commission Amount, Bank Original Amount, Exchange Rate, Balance After, Counterparty Amount): the value is worked out from columns of the row. The row gets a second line like that of Set a value: "Calculated for every row" in `text-muted` on the left, and on the right, under the dropdown, a chain of lines: the first is a dropdown of every column of the file ("Choose column" while none is chosen), each next one a dropdown of **×** (Multiply) and **÷** (Divide) before such a dropdown. It starts with two lines, the first with the column the field was mapped to, if any; **Add column** adds a line, and while there are more than two, each has a Remove column icon button; the line left first is always multiplied. In a narrow window the chain goes under its name. Under the chain, on the right in Caption style, `text-muted`, the formula, its columns to multiply first: "Amount = Quantity × Price ÷ Gross Amount". A line without a column is left out. A required field counts as mapped once a column to multiply is chosen; without one nothing is saved for the field. Columns mapped to other fields can be chosen, and the chosen ones stay free for other fields.
  - Every column of the file, by its header. A field that takes only a value set by hand offers none.
  - Each column goes into only one field. A column already mapped to another field is greyed out and cannot be picked; a hint names that field: "Mapped to {field}".
- If the file has only one column, a warning message box appears above the list: "Only one column was found. Check the separator."
- Under the list, "Not imported: …" in Caption style, `text-muted`, names the columns of the file mapped to no field and read by no calculation, separated by commas. It is not shown when every column is mapped.
- Buttons: **Back** and **Next** (goes to Filter). Next is always enabled. While the step has no name or another step has it, a required field is not mapped, or the account is not given, Next stays on Map and each warning becomes an error message box.

#### Filter of a Step

Says which rows of the file the step takes. A statement mixes rows of different meaning, such as money spent in one column and money received in another; a step takes the rows of one of them.

- **Amount**: a single-select dropdown of what the import does with the sign of the amount, shown when Amount is mapped to a column of the file or calculated from columns. It starts with **As is**.

  | Option            | Rows that pass | Sign of the amount  |
  | ----------------- | -------------- | ------------------- |
  | **As is**         | all            | kept as in the file |
  | **Absolute**      | all            | minus removed       |
  | **Invert**        | all            | turned around       |
  | **Only negative** | less than 0    | minus removed       |
  | **Only positive** | greater than 0 | kept                |
  | **Non-negative**  | 0 and greater  | kept                |
  | **Non-positive**  | 0 and less     | minus removed       |
  - The options are the same for every table. Invert removes the minus of a negative amount and gives one to a positive amount, so a statement that lists payments with a minus and returns without one is read the other way around; zero stays as it is.
  - An amount is negative when its cell starts with `-` or `−`, spaces aside; it is zero when the cell has no digit from 1 to 9; otherwise it is positive. The number format of the file does not matter.
  - A cell with no digit at all (blank, text) passes every option, so the import reports it as an error.

- **Filters**: a list under the heading "Filters", empty at first. **Add filter** (`Plus` icon, secondary) adds a line: the column, the condition, the value, and a **Remove filter** icon button (`Trash2`), as in the Category Taxes dialog. The value takes the rest of the line, so the remove buttons line up on the right. A long name of a column is cut in its dropdown, so the line stays on one row whatever the column and the condition. Where the dialog is too narrow for one line, the value goes to a line of its own together with its remove button, which never stands on a line alone.

  - The column is a dropdown of every column of the file, mapped or not.
  - **is one of** and **is not one of** are offered only for a column with at most 50 distinct values. Their value is a [multi-select dropdown](#21-multi-select-dropdown) of those values, trimmed, in file order, with the labels "Choose values" and "All values"; a blank value is shown as `(blank)`.
  - **contains** and **does not contain** are offered for every column. Their value is a text field for one phrase, with the placeholder "Enter text", matched ignoring case.
  - A new line takes the first column, with **is one of** when that column allows it, else **contains**.
  - Another condition keeps the value while it takes the same kind of value. Another column keeps a text condition with its phrase; a choice of values starts empty, or becomes **contains** with an empty phrase when the column has more than 50 distinct values.
  - A cell of a dash alone is a blank value.
  - A row is taken when it passes the Amount option and every filter. A filter with no values chosen, or with a blank phrase, is not applied.

- Under the filters, a `text-muted` line counts the rows, updated on every change: "128 of 540 rows will be imported". Without a file, in the format editor, there is no count, and the values of a filter are typed, separated by commas.

- **Amount includes commission**: on Filter of a step, under Amount, an unchecked checkbox with a Caption hint "The commission is taken out of the amount: -1010 with a commission of 10 is imported as -1000." It shows while the step maps or calculates Amount and gives Commission Amount by a column, a calculation, or a value set by hand. Back and Next keep it, as they keep Amount. The preview of such a step, in the step and on Preview of the wizard, shows Original Amount as the import stores it, without the commission, and "Commission was deducted from the amount" to the right of the row count; a row whose amount cannot be worked out shows it as the file writes it.
  - While it is ticked, a toggle group **Commission paid by** (`This account / The other side`, single choice) under it takes the place of the hint, with a Caption line for each choice: "This account: -1010 with a commission of 10 is imported as -1000." and "The other side: 1010 with a commission of 10 is imported as 1000, without the commission."
  - A step that sets an account of another institution starts with The other side, any other step with This account. The choice follows the account of the step until it is made by hand. A saved step whose choice is not the one its account starts with counts as chosen by hand.
  - With This account under Absolute, Only negative, and Non-positive the checkbox is disabled and keeps its state, and the hint reads "Not available while Amount removes the minus."; the step is saved without it then. The other side can still be chosen, and takes every option of Amount.

- Buttons: **Back** (returns to Map) and **Next** (goes to Preview). Back and Next between Map, Filter, and Preview keep the mapping, the values set by hand, the Amount option, and the filters.

#### Preview

- The preview of a step, "{Step} Preview (first 5 rows)": a small table that shows the first 5 rows the step takes, and only the fields with a column, a calculation, or a value set by hand, in the standard field order, leaving out a field that takes only a value set by hand, headed by the field names in the style of the data table headers (Overline). Cells are shown as they are in the file, an amount with its sign as the Amount option leaves it, a calculated amount as the import stores it, or "Cannot be calculated", and a value set by hand is in every row; long ones are cut with the whole text in a tooltip. A wide table scrolls sideways. Under it, "128 rows to import".
- **Preview** of the wizard: **Statement From** and **Statement To** side by side, each as wide as its field, filled with the dates of the first and the last transaction of every step each time it opens from Steps; the user may change them. Under them the preview of every step and the rows no step takes.
- **A statement without transactions**: when the file has only a header, or no step takes a row of it, Preview starts with a warning message box: "The file has no transactions." or "No step takes a row of the file.", then "Import it only if the account had no transactions in this period: its days will count as covered." Under it are **Account** and **Card** as on Format, with **No account** first, filled with the account of the file or else with the one account of the institution the steps set. Statement From and Statement To start empty. Import with one of them missing stays on Preview with an error message box: "Account is required", "Statement From is required", "Statement To is required".
- Buttons: **Back** (returns to Steps) and **Import**.

#### Result

- While the import runs, the same panel as the outcome, in grey (`surface-muted` background, `border` border), shows a 48px spinner, "Importing data...", the file name and the number of rows being imported ("march.csv · 124 rows", with a `FileText` icon), and "This may take a few moments". It shows for at least 400 ms, like every loading indicator, so a quick import does not flash. The footer stays, as high as with buttons, but shows no buttons during this time.
- The outcome is a centered panel with a rounded border, tinted in its color (`success-soft` background with a `success-border` border, or `danger-soft` with `danger-border`): a 48px icon, the title in Heading style, and the details under it, one per line, the icon in the bright color (`success` or `danger`), the title and the details in the text shade (`success-text` or `danger-text`).
- **Success** (`CircleCheckBig`): "Import Successful!" followed by "Successfully imported N record(s)", then "N record(s) updated" and "N record(s) changed", and, for what the rules with auto approval did, "N record(s) approved automatically", "N record(s) ignored automatically", and "N record(s) could not be approved automatically", each shown only when its count is above 0. After their undo, "N approval(s) undone" takes the place of the last three. If any duplicates were skipped, the panel also shows "N duplicate(s) skipped".
- **Error** (`CircleAlert`): "Import Completed with Errors!" followed by the same counts and "N error(s) occurred".
- If the import could not run at all, an **error** panel "Import Failed" shows the reason. Only **Close** is shown.
- Under the panel, a table "Result by step" (Step, Imported, Updated, Changed, Duplicates, Failed). While a step imported, updated, changed, or matched a duplicate, **Format name** with **Save format** saves the steps as a format; after an import by a stored format that was changed, its time zone included, **Update** replaces it and **Save as new** saves another. Both store the time zone. A saved format says `Format "Name" saved` or `updated`; the next file of the kind finds it.
- Buttons, in the footer in this order:
  - **Download Duplicates** (`Download` icon) appears only if duplicates were skipped. It saves `transactions-duplicates-{today}.csv`.
  - **Download Changed Rows** (`Download` icon) appears only if some rows changed a stored transaction.
  - **Download Errors** (`Download` icon) appears only if some rows failed. The downloaded file contains the original rows plus an `Error` column. It saves `transactions-errors-{today}.csv`.
  - Each opens the system save dialog and writes UTF-8 with a byte order mark and commas, like the export ([4.6](#46-csv-export)), whatever separator and encoding the imported file used. If the file cannot be saved, an error message box appears under the result: "Could not save the skipped duplicates", "Could not save the changed rows", or "Could not save the rows with errors", with the reason the system gave and then "Choose another folder and try again." A canceled save shows nothing.
  - **Undo Approvals** (`Undo2` icon) appears while the automatic approvals of the import are not undone. It asks in the dialog of Undo of [Reconciliation](#522-reconciliation), over the wizard; a refusal is shown in that dialog.
  - **Close** closes the wizard.

#### Format Editor

The editor of a statement format, titled "Add Statement Format" or "Edit Statement Format", with the steps of the wizard of statements without Upload and Result: **Format** (Format name, "Enter format name"; Institution; Account of the file, From the rows first, and Card beside it, as in the wizard; **Time zone** as in the wizard, the zone of the computer for a new format; and **Columns** typed, or a sample file opened with **Open a sample file**), **Steps** (as in the wizard; the counts and the unmatched rows only with a sample file), and **Preview**, whose **Save** stores the format. Save names the issues of the format: "Name is required", "Institution is required", "Add at least one step", `Step "Fees" maps no date`, `Step "Fees" maps no amount`, `Step "Fees" maps no commission` for a step whose amount includes the commission, and, while the format has no account, `Step "Fees" maps no account`; a taken name shows "A format with this name already exists".

### 4.6 CSV Export

**Export CSV** opens the system save dialog with the file name filled in; the user picks where to save it, or cancels. The file contains:

- all matching records from every page, which reflects the year, filters, and search. **The row selection is ignored**: selected and unselected rows are exported alike;
- the records in the current sort order;
- only the columns currently displayed, in table order, with a header row of their full names. The Amount and Currency columns of a page with converted amounts are headed "Converted Amount" and "Converted Currency", or, with original amounts shown, "Original Amount" and "Original Currency" with the original values.

Yes/no values are written as `Yes` / `No`.

Values are exported as the table shows them, with one exception: **amounts are written without thousands separators** and with a point as the decimal separator (`1234.50`, not `1,234.50`), so the file reads as numbers wherever it is opened.

The file is UTF-8 with a byte order mark, so spreadsheet programs open Cyrillic text correctly, and comma-separated; a value with a comma, a quote, or a line break is quoted.

While no rows or no columns are displayed, **Export CSV** is disabled. A save shows no notice. If the export or the save fails, a "Could not export" alert dialog ([2.3](#23-dialog-frame)) opens: Danger, with a `CircleAlert` icon, the error message, and an **OK** button; X and Esc close it too.

File names:

- Pages that depend on the year: `{page}-{year}-{today}.csv`, or `{page}-{today}.csv` when "All" years is selected. Example: `expenses-2025-2026-10-18.csv`.
- Pages that do not depend on the year: `{page}-{today}.csv`. Example: `categories-2026-10-18.csv`.

### 4.7 Report Page

A report page starts with the page title, optional context strip (such as the Report Period bar and unconverted-amounts warning), and either stacked sections or tabs containing sections, with spacing XXL between sections. Every section has:

- a title row: the title (and optional Caption `text-muted` subtitle) on the left in Heading style, `text`; optional view controls and an export button on the right (Secondary, `Download` icon; "Export PNG" for charts, "Export CSV" for tables), enabled only while the section shows its data; view controls sit outside the PNG capture region;
- its content, spacing L under the title row.

**Export**: the export button opens the system save dialog with the file name of the section filled in; the user picks where to save it, or cancels. While the export runs, the button is disabled. A save or a cancel shows nothing. If the export or the save fails, the "Could not export" alert dialog of data pages opens ([4.6](#46-csv-export)).

**All values in reports are calculated by the backend**: totals, monthly averages, percentages, differences, annualized run-rates, quadrants, and default row order. The interface never sums records, converts currencies, or works out a figure the backend owns; it rounds, formats, optionally re-sorts displayed table rows ([1.4 Value Formats](#14-value-formats)), and may derive a display value from figures the backend already returned (such as an average per record, the other part of a two-part share, or a subtitle built from the returned rows).

All amounts are in the currency selected in the header. Any change to the year or currency reloads every section.

**Loading**: as on data tables, a section keeps showing its previous content while it reloads; if the load takes longer than 300 ms, the content fades to 50%, does not react to the pointer, and a spinner shows over it ([Loading indicator](#2-components)). Before the first content arrives, the spinner is shown in an empty area as high as the content will be.

**Empty and error**: a section with nothing to show has its empty state (the text is listed with each section). If a section cannot be loaded, it shows the empty state with a `danger` `CircleAlert` icon and the `danger` text "Could not load the report". The next change of the year or currency, or Refresh, tries again.

When exchange rates change, the report keeps its numbers and shows the refresh pill ([4.9](#49-exchange-rates-updated)); Refresh reloads every section.

**Links to Data**: a report opens a Data page through one `ReportLink` (`page` and `filters`), and `App` keeps one report at a time mounted and hidden while the opened Data page shows its "Back to {report title}" link, restoring the report's year, currency, and scroll position on Back.

**Report tables**:

- The table fills the width of the section, in a `border` frame with a Large radius. Columns are packed to the left, and any empty space is on the right. A column is as wide as its widest header or value; nothing wraps.
- Column headers are in Overline style, `text-secondary`, on a `surface-muted` background. Click a sortable header to sort by that column: a text column ascending first, any other column descending first. Clicking again cycles through the other direction and unsorted, which is the default order the backend gave the rows; a click on another column starts the cycle of that column. A sorted header shows `ChevronUp` or `ChevronDown`, an unsorted one no arrow. The Total row and the rows of the footer keep their place. Rows are separated by `border` lines. Every cell has M (12px) padding on all sides.
- The first column (Category) is Body `text`, left aligned, optionally prefixed by an 8px category color dot; a value longer than 30 characters is cut with "..." and shows the whole text in a tooltip. The other columns are amounts, counts, or percentages in Numeric style, right aligned, and fit at least `-12,345.67`. Percentages are `text-muted`, and share columns may include an inline bar. Zero amounts/percentages on non-Total rows may be muted as `—` in `text-faint`.
- A bold **Total** row with a `surface-subtle` background is at the bottom, every value in `text`.
- If the columns are wider than the section, the table scrolls horizontally inside its frame; the first column stays at the left edge.
- Interactive tables highlight rows on hover (`surface-muted`), mark the selected row (`surface-subtle`), and may render an expanded drill-down panel below the selected row. Static tables have no hover background. Text can always be selected and copied.
- An exported CSV file has the visible columns of the table with their full names (Mandatory %, Non-Mandatory), the currency in the headers of amounts (Total (EUR)), one row per row in the order the table shows, the default order when it is unsorted, and the Total row. Amounts and percentages are written as numbers, without thousands separators and with a point: amounts with two decimals (`1234.50`), percentages with one decimal and no `%` sign (`66.7`).

**Charts**: axes are solid `border`; grid lines run horizontally and vertically, dashed, in `border` at 60% opacity; axis labels are `text-muted` in Caption style. An exported PNG is the chart as the section shows it, legend included, on `surface`, at twice the screen resolution; its file name tells the year and the currency.

#### Chart Tooltip

All charts use one tooltip component. It looks the same everywhere; only its content differs per chart (the content is listed with each chart).

```
┌───────────────────────────┐
│ 2025                      │  ← title
│ ● Total: 12,345.67 €      │  ← one row per value
│ ● Mandatory: 8,000.00 €   │
└───────────────────────────┘
```

- **Look**: the [tooltip](#2-components) style: `primary` box, `on-primary` text in Caption style, Small radius, large shadow.
- **Title**: the first line, semibold. What it shows depends on the chart.
- **Rows**: one per value, as "Name: value". A row about a series starts with an 8px color dot.
- **Colors**: every dot has exactly the color of its slice, line, or bar in the chart, including category colors and the "Other" slice.
- **Values**: amounts as in [1.4 Value Formats](#14-value-formats), followed by a space and the currency symbol of the [Currencies](#53-currencies) page (`1,234.56 €`, `845.10 Kč`); percentages with one decimal.
- **Positioning**: the tooltip follows the cursor, offset from it by spacing S, so it never covers the hovered point. It opens on the side that has room: to the right of the cursor by default, to the left near the right edge, and above or below depending on the vertical space. It is never cut off by the chart frame or the window edge.
- **Hover highlight**: in bar charts a band of `border` at 50% opacity is drawn behind the hovered group.
- The tooltip disappears when the cursor leaves the chart.

### 4.8 Comparison Page

Pick the two years with the "{Year A} vs {Year B}" dropdowns in the header. Year A is treated as the baseline and Year B as the year being compared to it. Sections follow the [report page](#47-report-page) pattern.

**Color and icon conventions for differences.** Each comparison page states which direction of change is favorable (for example, for expenses a decrease is favorable).

| Change      | Text             | Icon                                                  |
| ----------- | ---------------- | ----------------------------------------------------- |
| Unfavorable | `danger`         | Arrow in the direction of the change, `danger-light`  |
| Favorable   | `success`        | Arrow in the direction of the change, `success-light` |
| No change   | `text-secondary` | `Minus`, `text-faint`                                 |

Increases get a `+` prefix and decreases a `-` prefix. A value that was zero in Year A but not in Year B shows **+100.0%**. A change without a percent (when the base is not above zero) shows the amount only. A share shift is shown in percentage points (`+2.4 pp`) without a color.

A comparison page starts with the **Comparison bar**, naming the two periods, the currency, and any records without a rate on either side.

### 4.9 Exchange Rates Updated

Converted amounts change after every write of exchange rates: adding, editing, deleting, or importing rates, Sync rates, and rates downloaded in the background (for a new default currency, or for records in a currency without stored rates). Writes often come many in a row, for example during a sync. Each changes the converted amounts of every data, report, and comparison page, but **a page never changes its numbers under the reader**:

- The open page keeps what it shows and the [refresh pill](#2-components) appears. Many writes in a row show one pill. Rates written while a download runs (Sync rates, a new default currency, the start of the app) show the pill once, when the download ends, so Refresh loads the final amounts.
- **Refresh** loads the data of the page again with the new rates.
- The pill goes away when the page loads its data again: Refresh, a change of the year or currency, and on a data page any other load of the rows (a change of the search, a filter, the sort, the page, or rows per page, and a write).
- On a data page, Refresh keeps the search, filters, the open filter panel, sorting, column choice, rows per page, the current page, and the row selection ([4.1](#41-data-page)). If the current page no longer exists, the table moves to the last page ([Pagination](#pagination)).
- While the pill is shown, the page works as usual.
- A page opened after the writes shows no pill: it loads the new rates.

#### Tables That Load Again by Themselves

Rates, Stock Prices, and Stocks show stored reference data, not converted amounts, so they show no refresh pill. Their table loads again by itself when the data changed in the background: Rates after rates were written, Stock Prices after a sync stored prices, Stocks whenever a price download starts or ends.

- The load keeps the search, filters, sorting, column choice, rows per page, the current page, and the row selection, as Refresh does.
- **The rows never move under an open details panel or dialog.** While the details panel or any dialog of the page is open, the load waits; it runs as soon as both are closed. Several changes meanwhile give one load. Stocks is the exception for the details panel: a price download changes the statuses only and moves no row, so its load waits for dialogs only, and the open panel shows the status as it changes.

### 4.10 Versions

**Versions** (secondary, `History` icon, after **Export JSON**) on Statement Formats and Classification Rules opens the dialog "Versions" (wide, [2.3](#23-dialog-frame)) of the [versions](versions.md) of that page. The dialog is the same on both pages.

- Above the table: the search field ([Search](#41-data-page)) on the left, which keeps the versions whose date and time (as shown) or source has the text, case ignored; and on the right, in `text-muted`, `Total size: 2.5 KB` of all the versions of the page, none while there are none.
- A table "Versions" with the look of the [data table](#41-data-page), without sorting or selection, newest first: Date (date and time, `2026-03-15 12:30`), Source (`Manual` or `Claude`), Count (`9 rules`, `1 format`, then a `CircleCheck` in `success` with the tooltip "Same as the current rules" when the version equals the rules or formats as they are now, else a `CircleAlert` in `warning` with "Differs from the current rules"), Size (`512 B`, `2 KB`, `1.5 MB`), and three row icon buttons: **Restore** (`RotateCcw`), **Download JSON** (`Download`), **Delete** (`Trash2`).
- The search row and the footer stay in place; when the versions do not fit, only the table scrolls.
- With no versions the table shows its empty state, "No versions yet"; when the search leaves none, "No matching records" with **Clear search and filters**, which empties the search.
- **Restore** opens the alert "Restore Version" (Warning, `RotateCcw` icon): "Restore the rules of `2026-03-15 12:30`? The current rules are kept as a new version first.", with **Cancel** and **Restore** (primary, "Restoring..." while it runs). A failure is shown in the alert, which stays open. On success both dialogs close, the page loads its rows again, and the rules or formats that were skipped are listed in an alert dialog under "1 rule was not restored", `Rule "Pets": Category "Pets" is not found` (`Format "Wallet": ...` on Statement Formats).
- The footer has **Cancel** (secondary), which closes the dialog, and **Save Version** (primary, "Saving..." while it runs), which keeps the rules or formats as they are now as the newest version and lists the versions again. Save Version is disabled while the newest version is the same as the current set. A failure is shown in an error message box above the search.
- **Download JSON** opens the system save dialog with `rules-version-2026-03-15-1230.json` or `statement-formats-version-2026-03-15-1230.json`. A save or a cancel shows nothing.
- **Delete** opens Confirm Deletion ([4.4](#44-deletion)) of "the version of `2026-03-15 12:30`". On Delete the row leaves the table and the total goes down.

---

## 5. Data Pages

Each card lists only what is specific to the page. Everything else follows [4.1 Data Page](#41-data-page) and the dialog and export patterns. A card can also switch off parts of the pattern (for example, Currencies has no Add, Export, row selection, or row editing).

### 5.1 Expenses

| Property           | Value                                                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Record name        | Expense (in texts: "expense")                                                                                         |
| Year               | **Depends on the year.** When a year is selected, only expenses from that year are loaded. "All" loads every expense. |
| Default sort       | Date, newest first                                                                                                    |
| Total              | Yes. Label: "Total expenses"                                                                                          |
| Delete constraints | None                                                                                                                  |
| Export file        | `expenses-{year}-{today}.csv` / `expenses-{today}.csv`                                                                |

**Columns**

- Date
- Amount
- Currency
- Category: a badge with the category icon in the category color before the name; Unknown has no icon
- Mandatory
- Regular
- Description

**Filters**

| Filter            | Control                                        | Default                   | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----------------- | ---------------------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Months            | Single-select dropdown (All, January…December) | All                       | Limits rows to that month of the selected year, sent as the month's date range. Hidden when the year is All; switching to All sets it back to All.                                                                                                                                                                                                                                                                                                                    |
| Categories        | Multi-select, sorted A→Z                       | None selected (shows all) | Selecting one or more limits rows to those categories.                                                                                                                                                                                                                                                                                                                                                                                                                |
| Mandatory         | Toggle group `All / Yes / No` (single choice)  | All                       |                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Regular           | Toggle group `All / Yes / No` (single choice)  | All                       |                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Refund            | Toggle group `All / Yes / No` (single choice)  | All                       | The refunds, or the others ([Refunds](#refunds)).                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Original Amount   | Amount range                                   | Empty (shows all)         | Keeps the expenses whose Original Amount, without the minus of a refund, is in the range ([Filter Panel](#filter-panel)), in the original currency whatever the amounts toggle shows.                                                                                                                                                                                                                                                                                 |
| Original Currency | Toggle group (multiple choice)                 | None selected (shows all) | Shows the currencies of every expense in the table, the same for every year, as a toggle group of up to 4 currencies, or past that as a multi-select dropdown without Select all ([2.1](#21-multi-select-dropdown)) with the placeholder "Any currency"; reloaded after expenses are created, edited, deleted, or imported. Selecting one or more limits rows to those currencies. It filters by the Original Currency column. Not shown while there are no expenses. |

Search looks at Date, Original Amount, and Description only; Amount, Currency, Original Currency, Category, Mandatory, and Regular are not searched.

Sorting by Category orders expenses by category id, not by the category name.

**Add / Edit dialog**

| Field             | Required | Default (Add)                              | Behavior                                                                                                                                                                                                                                           |
| ----------------- | -------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Date              | Yes      | Today                                      | Date field: typed or picked in the calendar. From 1999-01-01 to today.                                                                                                                                                                             |
| Original Amount   | Yes      | Empty (placeholder `0.00`)                 | The original amount. Accepts only digits and one decimal point. A typed comma is turned into a point. Other characters are ignored; a minus is not typed.                                                                                          |
| Original Currency | Yes      | EUR                                        | The original currency: a dropdown with search over every currency, the default currencies first in default order, then A→Z; each shows its name after the code, and the search matches the code or the name.                                       |
| Refund            | No       | Unchecked                                  | Checkbox: saves the amount as a refund ([Refunds](#refunds)).                                                                                                                                                                                      |
| Category          | Yes      | "Select category..."                       | Lists all categories by name, then the built-in Unknown, which is always last (`categories.choices()`). **Choosing a category copies its Mandatory and Regular values into the checkboxes below.** You can still change the checkboxes afterwards. |
| Mandatory         | No       | Unchecked                                  | Checkbox.                                                                                                                                                                                                                                          |
| Regular           | No       | Unchecked                                  | Checkbox.                                                                                                                                                                                                                                          |
| Description       | No       | Empty (placeholder "Enter description...") | Multi-line text, up to 500 characters.                                                                                                                                                                                                             |

Original Amount and Original Currency share a row, and so do Mandatory and Regular; every other field has a row of its own.

Validation errors: "Date is required", "Invalid date: 2025-03. Expected format: YYYY-MM-DD", "Original amount is required", "Original currency is required", "Category is required", and "Description must be 500 characters or less".

**Bulk update fields and defaults**

| Field             | Default                                                                 |
| ----------------- | ----------------------------------------------------------------------- |
| Date              | Today                                                                   |
| Original Currency | EUR                                                                     |
| Category          | First category in the list (Unknown when there are no other categories) |
| Mandatory         | Unchecked                                                               |
| Regular           | Unchecked                                                               |
| Description       | Empty                                                                   |

### 5.2 Categories

| Property     | Value                                                                          |
| ------------ | ------------------------------------------------------------------------------ |
| Record name  | Category (in texts: "category")                                                |
| Year         | Tax % shows the rates of the selected year; the categories do not depend on it |
| Default sort | Name, A→Z                                                                      |
| Total        | None                                                                           |
| Export file  | `categories-{today}.csv`                                                       |

The built-in category Unknown is not shown here, and the page never changes or deletes it (see [Categories](categories.md#unknown-category)).

**Columns**

- Color
- Icon: the category icon in `text-secondary`
- Name: the [category badge](#category-colors)
- Mandatory
- Regular

**Filters**

| Filter    | Control                                       | Default | Notes |
| --------- | --------------------------------------------- | ------- | ----- |
| Mandatory | Toggle group `All / Yes / No` (single choice) | All     |       |
| Regular   | Toggle group `All / Yes / No` (single choice) | All     |       |

Search looks at Name only; Color, Icon, Mandatory, and Regular are not searched.

**Add / Edit dialog**

| Field     | Required | Default (Add)                             | Behavior                                                                                                                                                                               |
| --------- | -------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Color     | No       | A color of its own                        | Color field: click the swatch to open the system color picker. The hex code is shown next to the swatch. The dice before it puts in another color of its own.                          |
| Icon      | No       | `Tag`                                     | Icon field: the category icons in 15 groups: Finance, Transport, Shopping, Groceries, Home, Health, Beauty, Entertainment, Bills, Fitness, Relaxation, Education, Family, Farm, Other. |
| Name      | Yes      | Empty (placeholder "Enter category name") | Up to 100 characters.                                                                                                                                                                  |
| Mandatory | No       | Unchecked                                 | Checkbox.                                                                                                                                                                              |
| Regular   | No       | Unchecked                                 | Checkbox.                                                                                                                                                                              |

Validation errors: "Name is required" and "Name must be 100 characters or less". A name that already exists shows "Duplicate entry" in the message box at the top of the dialog.

**Bulk update fields and defaults**

| Field     | Default   |
| --------- | --------- |
| Color     | `#2563eb` |
| Icon      | `Tag`     |
| Mandatory | Unchecked |
| Regular   | Unchecked |

**Delete constraints**

A category that still has related expenses cannot be deleted. The [Cannot Delete](#cannot-delete) dialog shows:

"**Cannot delete N category/categories:** Name1, Name2. Categories with related expenses cannot be deleted. Please delete or reassign the expenses first."

**Details panel**: "Category Details". Related records: expenses (opens Expenses filtered by the category).

### 5.3 Currencies

Currencies are provided by the app. The user cannot create, edit, delete, or import them. The page offers four things instead: **sync status** of exchange rates, **default currencies** (toggled with a switch), the **order** of default currencies, and a **resync** of the rates of one currency.

In this section, **convertible records** are the records of every page that stores an Original Amount and Original Currency and shows converted values: Expenses, Incomes, Balances, Investments, Dividends, Taxes, and Commissions.

| Property            | Value                                                                                     |
| ------------------- | ----------------------------------------------------------------------------------------- |
| Record name         | Currency (in texts: "currency")                                                           |
| Year                | **Does not depend on the year.** The year filter is shown but has no effect.              |
| Default sort        | Fixed, see Order of rows below. Clicking column headers does not sort.                    |
| Total               | None                                                                                      |
| Page header buttons | **Sync rates** only ([Sync Rates](#sync-rates)); there are no Add and Export CSV buttons. |
| Toolbar             | Columns and Search as usual                                                               |
| Row selection       | None: no checkbox column, no selection bar, no bulk update or delete                      |
| Row editing         | None: no edit column                                                                      |
| Filters             | None                                                                                      |

```
Currencies                                                 [↻ Sync rates]
[Columns ▾] [🔍 Search...]
┌ Table ────────────────────────────────────────────────────────────────┐
│ DEFAULT │ ORDER  │ CODE │ NAME           │ SYMBOL │ STATUS            │
│   (●)   │ [▲][▼] │ EUR  │ Euro           │ €      │ • Synced          │
│   (●)   │ [▲][▼] │ USD  │ US Dollar      │ $      │ • Outdated        │
│   (○)   │        │ GBP  │ Pound Sterling │ £      │ • Missing         │
│   (○)   │        │ PLN  │ Polish Zloty   │ zł     │                   │
└───────────────────────────────────────────────────────────────────────┘
```

#### Sync Status of a Currency

What a currency needs depends on whether it is default:

- A **default currency** needs rates to every other default currency for the whole period of the data, from the earliest to the latest record date, up to the latest available rate. Convertible records in non-default currencies do not affect its status.
- A **non-default currency** that has convertible records needs rates to every default currency for the dates of those records, so that each record can be converted to every default currency.
- A **non-default currency without convertible records** needs nothing. Its Status cell is empty.

| Status             | Color   | Tooltip                                                                   | When                                                                                                                                                     |
| ------------------ | ------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Synced**         | success | "All rates are up to date."                                               | Every rate the currency needs is stored.                                                                                                                 |
| **Not up to date** | warning | "Some rates are not up to date." / "Older rates are used for conversion." | Every needed currency pair has rates, but some dates are missing (for a default currency, usually the latest rates), so older rates are used.            |
| **Missing rates**  | danger  | "At least one currency pair has no rates and cannot be converted."        | At least one needed currency pair has no rate for any date. Amounts that need this pair are not converted ([Unconverted Amounts](#unconverted-amounts)). |

The status is a `dot` [status badge](#2-components) (a 6px colored dot in a 14px soft halo and a short `text-muted` label, with no background or border, without a click): `success` dot + "Synced", `warning-medium` dot + "Outdated", or `danger` dot + "Missing". While rates of the currency are being downloaded, the dot is replaced by a turning 14px `RefreshCw` icon and "Syncing..." in `text-muted`, and the tooltip is "Syncing exchange rates...". The lines of a tooltip ("/" above) are shown one under another.

The tooltip appears when hovering the status. Until the sync status is known, for example right after the app starts, the Status cells are empty; the [sync indicator](#sync-indicator) shows Checking... meanwhile.

#### Sync Rates

The **Sync rates** button sits on the right of the title row, where page header buttons go. It is a success button ([2. Components](#2-components)) with a `RefreshCw` icon and is always shown. It is as wide as **Sync rates**, so it keeps its width while it shows "Syncing...". While a sync runs, whether started by the button or in the background (for a new default currency), it is disabled, its icon turns, and its text is "Syncing..."; when the sync ends, the icon stops and the text is **Sync rates** again. It changes at once on a click, and turns at least 400 ms ([Loading indicator](#2-components)).

Clicking **Sync rates** downloads the missing rates for all currencies, including the conversions of every non-default currency with convertible records into every default currency.

- While a sync runs, the status icons of the affected currencies turn.
- When the sync ends, every row shows its new status. No dialog opens, also when some rates could not be downloaded: the statuses in the table and the [sync indicator](#sync-indicator) show what is still missing, and **Sync rates** can be used to try again. Rates downloaded before a failure are kept.
- After a sync, data pages and reports show the newly converted amounts after Refresh ([4.9](#49-exchange-rates-updated)). Currencies itself shows no refresh pill: it shows no converted amounts, and its statuses follow the sync as it runs.

#### Currency Table

**Columns**

- Default: a compact pill [switch](#2-components) centered under the `DEFAULT` column header. On (`success-light`) for a default currency, off (`border-strong`) for the others, with a tooltip ("Remove from default currencies", "Add to default currencies", or "At least one default currency is required" when disabled on the last default). Toggling it adds the currency to the default currencies or removes it.
- Order: ▲ / ▼ framed row icon buttons (`ArrowUp` / `ArrowDown`), 4px apart, both bordered. They move a default currency up or down by one position. Shown only for default currencies. ▲ is disabled for the first one and ▼ for the last one.
- Code
- Name
- Symbol
- Status: see [Sync Status of a Currency](#sync-status-of-a-currency)

**Order of rows**: default currencies first, in their chosen order; then all other currencies by code, A→Z. The order updates as soon as a currency is added, removed, or moved.

#### Currency Details

A click on a row opens the [details panel](#details-panel) "Currency Details", with the keys of every details panel. A click on the switch or the order buttons of the row does not open it. The panel has no Edit, no Delete, and no Related Records.

| Name       | Value                                                                   |
| ---------- | ----------------------------------------------------------------------- |
| Code       | `EUR`                                                                   |
| Name       | Euro                                                                    |
| Symbol     | `€`                                                                     |
| Default    | The flag icon with "Yes" or "No"                                        |
| Status     | The status badge of the row; left out for a currency without a status   |
| Rates      | The number of stored rates with the currency on either side of the pair |
| First Rate | The date of the earliest of them; the empty value without rates         |
| Last Rate  | The date of the latest of them; the empty value without rates           |

Rates, First Rate, and Last Rate load with the panel ([Details Panel](#details-panel)) and again whenever a download of rates starts or ends; they are empty when the load fails.

The Secondary button **Resync** (`RefreshCw`), for every currency, opens [Resync](#resync):

- Title: "Resync Rates"
- Text: "All stored exchange rates of **{CODE}** for all years will be deleted, including entered and imported ones, and downloaded again. Until the download ends, some amounts may not be converted. This action cannot be undone."
- After **Resync**, every stored rate with the currency on either side is deleted, whatever its source, and a sync starts in the background: it downloads the rates a default currency needs to the other default currencies, and the rates the convertible records of a non-default currency need. A currency that needs no rates gets none. The status of the row and the [sync indicator](#sync-indicator) turn until the download ends; the panel stays open.
- When the download ends, data pages and reports show the newly converted amounts after Refresh ([4.9](#49-exchange-rates-updated)).

#### Default Currencies

- The default currencies, in their order, are the list of the header currency selector ([3.2](#32-header)). **Adding a currency to the default currencies, removing it from them, or changing their order updates the header list immediately.**
- **Adding** (switching an off currency on) first opens a confirmation dialog, because downloading the rate history can take a while:
  - Title: "Add to Default Currencies"
  - Text: "**{CODE}** will be added to the currency selector. Its exchange rate history will be downloaded in the background, which can take some time. Until it finishes, some amounts may not be converted to {CODE}."
  - Buttons: **Cancel** and **Add** (primary).
  - After **Add**, the currency becomes default right away (it moves to the end of the default list and appears in the header) and the download starts in the background. The search is cleared and the table loads again from page 1, so the new default currency is seen in its place. It covers the rates between the new currency and the other default currencies, and the conversions of every non-default currency with convertible records into the new currency. The status icons of the affected currencies turn until the download ends. The user can keep working and leave the page meanwhile.
  - If the background download fails, no dialog appears; the statuses show what is missing, and **Sync rates** can be used to try again.
- **Removing** (switching an on currency off) happens immediately, without confirmation. Its stored rates are kept.
- At least one currency must stay default: the switch of the last default currency is disabled and its tooltip explains "At least one default currency is required".
- While a change of the defaults is saved, a click on a switch or order button does nothing; when saving takes longer than 300 ms, every switch and order button is shown disabled until it ends, so a quick change does not blink ([Loading indicator](#2-components)). The rows move once it is saved.
- If the change cannot be saved, the "Could not Update Currencies" dialog opens. It is an alert dialog ([2.3](#23-dialog-frame)), Danger, with a `CircleAlert` icon, shows the error message from the backend, and has an **OK** button. The table and the header show the default currencies as they are stored.
- If the currency selected in the header stops being default, the header switches to the first default currency.

### 5.4 Rates

Rates are the stored exchange rates: how many units of the To currency 1 unit of the From currency was worth on a day ([Rates](rates.md)). Most are downloaded by the app; the user can enter a rate by hand to correct one, delete rates, and export them.

| Property           | Value                                                                                                                                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Record name        | Rate (in texts: "rate")                                                                                                                                                                                  |
| Year               | **Depends on the year.** When a year is selected, only rates from that year are loaded. "All" loads every rate.                                                                                          |
| Default sort       | Date, newest first; rates of the same date by From, then To, A→Z                                                                                                                                         |
| Total              | None                                                                                                                                                                                                     |
| Row selection      | As on every data page; the selection bar has **Delete** only, since rates have no bulk update                                                                                                            |
| Delete constraints | None. A deleted rate of a default pair, or one that a record needs, is downloaded again by the next sync. To correct a downloaded rate, edit it instead: an edited rate is never replaced by a download. |
| Export file        | `rates-{year}-{today}.csv` / `rates-{today}.csv`                                                                                                                                                         |

**Page header buttons**: **Sync rates** before Add and Export CSV: the button of [Currencies](#sync-rates), with the same disabled and turning state while a sync runs.

**Columns**

- Date
- From
- To
- Rate: see [1.4](#14-value-formats)
- Source: Entered, Fetched, Imported, or Preloaded. It is set by the app: a rate added or edited in the dialog is Entered, an imported one Imported, a downloaded one Fetched, and one that came with the app Preloaded. It is not a field of the dialog.

**Filters**

| Filter | Control                                                                   | Default                   | Notes                                                                                                                                                                                                                                                                          |
| ------ | ------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| From   | Multi-select dropdown with search ([2.1](#21-multi-select-dropdown))      | None selected (shows all) | Every currency that has a stored rate, as From or To, the same for every year: the default currencies first in default order, then A→Z, each with its name. Placeholder "All currencies". Reloaded after rates are written and on Refresh. Not shown while there are no rates. |
| To     | Multi-select dropdown with search                                         | None selected (shows all) | The same currencies as From.                                                                                                                                                                                                                                                   |
| Source | Toggle group `Entered / Fetched / Imported / Preloaded` (multiple choice) | None selected (shows all) |                                                                                                                                                                                                                                                                                |

Search looks at Date, From, and To only, so `2026-03` finds the rates of March 2026; Rate and Source are not searched.

**Add / Edit dialog**

| Field | Required | Default (Add)               | Behavior                                                                                                                                                                              |
| ----- | -------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Date  | Yes      | Yesterday                   | Date field: typed or picked in the calendar. From 1999-01-01 to today. Yesterday is the latest rate the online source has published; conversions of today use it too.                 |
| From  | Yes      | The first default currency  | A dropdown with search over every currency, the default currencies first in default order, then A→Z; each shows its name after the code, and the search matches the code or the name. |
| To    | Yes      | The second default currency | The same dropdown. Empty when there is only one default currency.                                                                                                                     |
| Rate  | Yes      | Empty (placeholder `0.00`)  | Accepts only digits and one decimal point. A typed comma is turned into a point. Other characters are ignored. Must be greater than 0.                                                |

From and To share a row; Date and Rate each have a row of their own.

Validation errors: "Date is required", "From currency is required", "To currency is required", "Rate is required", "Rate must be greater than 0", "Date cannot be in the future: {date}", and "Cannot convert {CODE} to {CODE}: currencies must differ" under To.

Adding a rate for a date and pair that already has one replaces the stored rate. Editing a rate onto the date and pair of another stored rate shows "Duplicate entry" in the message box at the top of the dialog.

#### Exchange Rates Updated

Rates written in the background (Sync rates, a new default currency, the start of the app) load the table again at once, keeping its page, filters, sorting, and selection ([Tables That Load Again by Themselves](#tables-that-load-again-by-themselves)). There is no refresh pill: the page shows no converted amounts.

After every write the header loads the default currencies and the sync indicator again, since rates decide which default currencies are enabled and the sync status ([3.2](#32-header)).

### Record Pages

Incomes, Dividends, Taxes, and Commissions are built like Expenses ([5.1](#51-expenses)). Each card below lists only what differs; everything else is as for Expenses:

- **Year**: depends on the year, as for Expenses. **Default sort**: Date, newest first. **Delete constraints**: none. **Export file**: `{file}-{year}-{today}.csv` / `{file}-{today}.csv`.
- **Columns** Date, Amount, Currency, and Description, with Amount and Currency following the amounts toggle and an unconverted record shown with empty cells.
- **Filters** Months first and Original Amount and Original Currency last, as for Expenses, around the page's own filters.
- **Fields** Date (Today), Original Amount (empty, `0.00`) with Original Currency (EUR) in one row, and Description (multi-line, up to 500 characters, "Enter description..."), with the validation errors of Expenses.
- **Search** looks at Date, Original Amount, and Description, plus what the card adds.
- **Catalog dropdowns** (Broker, Country) show the code with its name after it and search both; the codes the page's records use come first, then all the others, each group A→Z by code.

### 5.5 Incomes

| Property    | Value                                                |
| ----------- | ---------------------------------------------------- |
| Record name | Income (in texts: "income")                          |
| Total       | Yes. Label: "Total incomes"                          |
| Export file | `incomes-{year}-{today}.csv` / `incomes-{today}.csv` |

**Columns**: Date, Amount, Currency, Category (badge with the category icon in the category color; none for Unknown), Passive (Yes/No flag, sortable), Description. Sorting by Category orders incomes by category id.

**Filters**: Months, Categories (multi-select of every income category A→Z, none selected shows all), Passive (All/Yes/No), Reversal ([Refunds](#refunds)), Original Amount, Original Currency.

**Add / Edit dialog**: Date, Original Amount and Original Currency, Reversal ([Refunds](#refunds)), Category (required; "Select category..."; every income category by name, then the built-in Unknown), Passive (checkbox, unticked; choosing a category ticks it as the category is), Description. Validation adds "Category is required". A linked reversal follows its income in Category and Passive.

**Details panel**: under Category, a row "Expected Taxes (6%)" when the category has taxes: the name carries the rate of the year of the income, or of the last year before it that has one, as entered, and the value is that share of the original amount with the code of the original currency, for example `96.00 EUR`. An income of a category without taxes has no such row. The table has no column for it. The panel ends with [Fees](#fees).

**Bulk update**: Date, Original Currency, Category, Passive, Description. A category set here leaves the Passive of the incomes as it is.

### 5.6 Income Categories

Like Categories ([5.2](#52-categories)) with Color, Icon, Name, Passive, and Tax %. The built-in income category Unknown (`#d1d5db`) is not shown, and the page never changes or deletes it; its name is taken.

| Property     | Value                                                                        |
| ------------ | ---------------------------------------------------------------------------- |
| Record name  | Income category (in texts: "income category")                                |
| Year         | **Does not depend on the year.** The year filter is shown but has no effect. |
| Default sort | The built-in rules, then Name, A→Z                                           |
| Total        | None                                                                         |
| Filters      | Passive (All/Yes/No)                                                         |
| Export file  | `income-categories-{today}.csv`                                              |

**Columns**: Color, Icon (the category icon in `text-secondary`), Name (the [category badge](#category-colors)), Passive (Yes/No flag, sortable), Tax % (the expected share of taxes in the year of the header, shown as a percentage as entered, with up to 3 decimals: `6%`, `19.125%`; for a year without a rate, the rate of the last year before it that has one, and before the first year with a rate, the rate of that first year; with All years, the rate of the latest year; empty for a category without taxes; not sortable). Search looks at Name only.

**Add / Edit dialog**: Color (a color of its own, with the dice, as for Categories), Icon (`Tag`, as for Categories), Name (required, up to 100 characters, "Enter category name"), Passive (checkbox, unticked: whether new incomes of the category are passive). A name that already exists, ignoring case and singular or plural, shows "Duplicate entry". The tax rates are edited in Category Taxes, from the details panel.

**Bulk update**: Color (`#2563eb`), Icon (`Tag`), Passive.

**Delete constraints**: "**Cannot delete N income category/categories:** Name1, Name2. Categories with related incomes cannot be deleted. Please delete or reassign the incomes first."

**Details panel**: "Category Details". Related records: incomes (opens Incomes filtered by the category). Under them the section **Taxes**: a line per year that has a rate, by year ascending, the year on the left and the rate on the right (`2025` `19.5%`), or "No taxes". The **Taxes** button between Edit and Delete opens Category Taxes.

**Category Taxes dialog**: a line of text that names the category, then a line per year: Year (required; 4 digits, placeholder `YYYY`; from 1999 to the current year), Tax % (required; from 0 to 100, up to 3 decimals, placeholder `0`), and an icon button (`Trash2`, "Remove line N") that removes the line; "No taxes" in `text-faint` while there is no line. A Secondary **Add Year** button (`Plus`) adds a blank line; a line left blank is not saved. **Cancel** and **Save**: Save replaces the taxes of the category, closes the dialog, and loads the table and the panel again. Validation shows under the field of its line: "Year is required", "Year must be from 1999 to 2026", "Duplicate year: 2025", "Tax % is required", "Tax % must be from 0 to 100".

An exported file has the columns Color, Icon, Name, Passive, Year, and Tax %, one row per year of a category, and its name has no year.

### 5.7 Balance Check

What every account holds by its transactions, checked against the balances written down from the bank, and the days its statements cover ([Balances](balances.md)). A row is an account and a currency.

| Property     | Value                                                                              |
| ------------ | ---------------------------------------------------------------------------------- |
| Record name  | Written Balance                                                                    |
| Year         | The count ends on the last day of the year of the header, or today; All ends today |
| Default sort | Institution, account, then currency                                                |
| Total        | None                                                                               |
| Export file  | `balance-check-{year}-{today}.csv` / `balance-check-{today}.csv`                   |

**Title row**: only **Export CSV**: no **Add** and no **Import CSV**. The table has no selection, no Edit, and no Delete.

**Institution and Account columns**: Institution has the kind icon and the name; Account has the name of the account, then in `text-muted` the currency of an account with one and its shown number, as on [Cards](#cards): `Main CZK 47••••3344`. In an exported file Institution is a column and Account is two, Account Name and Account Number (the account number, else the IBAN, whole).

**Columns**: Institution, Account, Currency, Balance, Last transaction, Written, Written on (the two columns of dates are hidden until they are ticked in Columns), On that day, Difference (with `+` above zero; other than 0.00 in `warning-text`), Coverage (a status dot: Covered `success`, Partly `warning`, None `error`; empty without coverage). The amounts are in the currency of the row. A row without a written balance has Written, Written on, On that day, and Difference empty.

**Filters**: Institutions and Accounts (multi-selects with search of the institutions and accounts that have a row in any year, Cash first, then A→Z; Accounts offers only the accounts of the chosen institutions, and a chosen account that is no longer offered is dropped), Status (of the account), Coverage, and the switch With a difference.

**Search** looks at the account name, its account number, its IBAN, and the institution name.

**Details panel** "Balance Check Details", with the coverage as its badge: Institution, Account, Status, Currency; Balance and Last Transaction; and for a row with a written balance Written, Written On, On That Day, and Difference. A second click on the row closes it. Two sections follow:

- **Coverage** ("Coverage 2026", or "Coverage" with all years, with the status at the right): a bar of the days checked, each stretch as wide as its days, covered in `success` and gaps in `warning-light`, with a tooltip `1 Apr - 14 Apr · Gap (14 days)`; under it "259 / 365 days covered" and "2 gaps"; then the stretches, oldest first, a covered one with **Statements**, whose tooltip names its files, and a gap with "Gap". The dates carry the year only with all years. A row without coverage says "No days to check in this period."
- **Written Balances** with **Add**: a card per written balance, newest first, with its description, date and amount, "On that day", and a check mark for no difference or a "Difference" line in `danger-text`; **Delete** on a card asks to confirm with the amount and the date. Without any, "No written balances".

**Add Written Balance** dialog: the account, Date (today), Amount in the currency of the row (it may be below zero), and Description; **Cancel** and **Add**. An error of the write is shown under its field and the dialog stays open.

### 5.8 Dividends

| Property    | Value                                                    |
| ----------- | -------------------------------------------------------- |
| Record name | Dividend (in texts: "dividend")                          |
| Total       | Yes. Label: "Total dividends"                            |
| Export file | `dividends-{year}-{today}.csv` / `dividends-{today}.csv` |

**Columns**: Date, Broker (code; hidden until ticked in Columns), Stock, Amount, Currency, Description.

**Filters**: Months, Brokers (multi-select with search of the brokers of every dividend, by code with the name after it, A→Z by name), Stocks (multi-select of the stocks of every dividend, A→Z), Reversal ([Refunds](#refunds)), Original Amount, Original Currency.

**Add / Edit dialog**: Date, Broker (required; dropdown of the brokers of [Banks & Brokers](#511-banks--brokers), used ones first; IBKR when it exists), Stock Ticker Symbol (required; "AAPL"; a text field with suggestions of every stock of [Stocks](#513-stocks); a ticker no stock has adds the stock; the table, its filter, and Columns name it Stock), Original Amount and Original Currency, Reversal ([Refunds](#refunds)), Description. The stock is a ticker: 1 to 6 letters or digits, optionally followed by a point or a dash and 1 to 4 letters or digits (AAPL, BRK.B, VOW3.DE, RDS-A); it is stored in capitals. Validation adds "Broker is required", "Broker must be a broker", "Unknown broker: XYZ", "Stock is required", and "Invalid stock: BRK B. Expected format: AAPL".

**Details panel**: the panel ends with [Fees](#fees): a tax withheld from a dividend is linked to it there.

**Bulk update**: Date, Broker, Stock Ticker Symbol, Original Currency, Description.

**Search** also looks at Stock.

### 5.9 Taxes

| Property    | Value                                            |
| ----------- | ------------------------------------------------ |
| Record name | Tax (in texts: "tax")                            |
| Total       | Yes. Label: "Total taxes"                        |
| Export file | `taxes-{year}-{today}.csv` / `taxes-{today}.csv` |

**Columns**: Date, Year (the year the tax was paid for; when not set, the year of its date, shown in `text-faint`), Amount, Currency, Country (code), Type, Base (Incomes, Investments, Dividends, or Unknown: what the tax was charged on), Withheld (a Yes / No flag column like Mandatory: whether the tax was withheld from a payment; named Withholding Tax in the dialogs and the details panel), Description. Type is a [fixed value badge](#fixed-value-badges): Tax `Percent`, Social `Users`, Medical `HeartPulse`, Military `Shield`; Unknown has no icon; exported files write it as stored (`tax`, `social`, `medical`, `military`, `unknown`).

**Return**: tax that came back is a Return, as [Refunds](#refunds) describe. A return has a type like any tax, and may be a withholding tax.

**Filters**: Year by (toggle group `Date paid / Tax year`, single choice, Date paid; which of the two the header year selects; Months always select by date paid; with All years it is not shown, like Months, and goes back to Date paid), Months, Countries (multi-select of the countries of every tax, each code with its name), Types (multi-select `Tax / Social / Medical / Military / Unknown`, each with its icon, "All types", as the Categories filter of Expenses), Bases (multi-select `Incomes / Investments / Dividends / Unknown`, each with its icon as in the Base field, "All bases"), Link Status (`All / Linked / Unlinked`), Return ([Refunds](#refunds)), Original Amount, Original Currency.

**Details panel**: Country is the code with the name of the country after it, "CZ Czechia"; the table shows the code alone.

**For**: the column For, the badge Linked or Unlinked and the section For of the details panel, and the filter Link Status, as in [Fees](#fees), for withholding taxes only. A tax that is not one has no badge and no section For, and Link Status counts it as neither: Unlinked keeps the withholding taxes without a record.

**Add / Edit dialog**: Date and Year (optional; 4 digits, placeholder: the year of Date; from 1999 to the current year) in one row, Original Amount and Original Currency, Return ([Refunds](#refunds)), Country (catalog dropdown of countries, "No country" first; none; the chosen country shows as its code with its name, "CZ Czechia"), Type (Unknown) and Base (Unknown; each base with the icon of its page, Incomes `Wallet`, Investments `TrendingUp`, Dividends `CircleDollarSign`, and Unknown none; disabled with its value on a tax linked to an income, a dividend, an investment, or a crypto investment, which takes the base of the record, and on a linked return, which takes the base of its tax) in one row, Withholding Tax (checkbox, unchecked), Description. Unchecking it on a linked tax unlinks the tax. Validation adds "Unknown country: XX".

**Bulk update**: Date, Year (empty: the year of the date of each tax), Original Currency, Country, Type, Base, Withholding Tax, Description. The taxes that keep their base are reported each kind on its own line: the linked returns as the returns that follow their tax ([Refunds](#refunds)), and the taxes linked to a record that gives the base as "3 taxes take their base from a linked record." ("1 tax takes its base ..."); a selection of one kind shows only its line.

**External**: the Account list of the Add / Edit dialog and of Bulk update has **External** after Unknown, and the Accounts filter offers it after Unknown, for a tax [taken before the money reached any account](fees.md#external-fees). A change of Institutions keeps a chosen External, as it keeps Unknown. The Account column and the details panel show "External" in `text-secondary`, apart from the `text-muted` Unknown. Picking External checks Withholding Tax and disables it; picking another account enables it again and leaves it checked. Bulk update opens Account with External when every selected tax is External, and empty for any other selection without one shared account; while its account is External, picked or shared, Withholding Tax is checked and disabled. The export file has the column External next to the columns of the account.

**Search** also looks at Country.

### 5.10 Commissions

| Property    | Value                                                        |
| ----------- | ------------------------------------------------------------ |
| Record name | Commission (in texts: "commission")                          |
| Total       | Yes. Label: "Total commissions"                              |
| Export file | `commissions-{year}-{today}.csv` / `commissions-{today}.csv` |

**Columns**: Date, Amount, Currency, Type, Investment, Withheld, Institution (the kind icon and the name; empty when not set; sorts by the name of the institution), Description. Type is a [fixed value badge](#fixed-value-badges): ATM `BanknoteArrowDown`, Banking `Landmark`, Broker `Building2`, the icons of a bank and a broker; Unknown has no icon; exported files write it as stored (`atm`, `banking`, `broker`, `unknown`). Investment is a Yes / No flag column like Mandatory: whether the commission was paid for investing. Withheld is a Yes / No flag column too: whether the commission was charged on a payment or a trade; named Withholding Commission in the dialogs and the details panel.

**Filters**: Months, Institutions (multi-select with search of the institutions of every commission, each with its kind icon, A→Z by name), Types (multi-select `ATM / Banking / Broker / Unknown`, each with its icon, "All types", as the Categories filter of Expenses), Investment (`All / Yes / No`), Withheld (`All / Yes / No`), Link Status (`All / Linked / Unlinked`), Refund ([Refunds](#refunds)), Original Amount, Original Currency.

**For**: the column For, the badge Linked or Unlinked and the section For of the details panel, and the filter Link Status, as in [Fees](#fees), for withholding commissions only. A commission that is not one has no badge and no section For, and Link Status counts it as neither: Unlinked keeps the withholding commissions without a record.

**Details panel**: Institution is the kind icon and the name; a commission without one shows the dash of an empty value.

**Add / Edit dialog**: Date, Original Amount and Original Currency, Refund ([Refunds](#refunds)), Type (Unknown), Investment (checkbox, unchecked), Withholding Commission (checkbox, checked), Institution (optional; dropdown with search, "No institution" first, then each institution by its name with its kind icon: banks for ATM and Banking, brokers for Broker, nothing else for Unknown; changing the type clears an institution of the wrong kind), Description. A Broker commission is always an investment: choosing Broker checks Investment and disables it. So is a commission linked to a dividend or to an investment: Edit shows its Investment checked and disabled. Unchecking Withholding Commission on a linked commission unlinks the commission. Validation adds "Institution must be a bank", "Institution must be a broker", and "Institution is not allowed for an unknown type".

**Bulk update**: Date, Original Currency, Type, Investment, Withholding Commission, Institution, Description. A Broker commission, and a commission linked to a dividend or to an investment, stays an investment whatever the bulk value. Institution lists the institutions of the type the commissions share or the bulk value of Type, and banks and brokers while the types differ; an institution of another kind than a selected commission needs shows the validation message of Add / Edit and changes nothing. Without Institution, a commission whose new type needs another kind of institution loses its institution.

**External**: External in the Account list, the Accounts filter, the Account column, the details panel, Bulk update, and the export file, as on [Taxes](#59-taxes). With External every type is offered, Broker among them, as with Unknown. Picking External checks Withholding Commission and disables it, as Withholding Tax on Taxes.

---

### 5.11 Banks & Brokers

Where money is held and who charges fees: banks, brokers, and crypto exchanges. Accounts, dividends, investments, and crypto investments point at them.

| Property     | Value                                                                        |
| ------------ | ---------------------------------------------------------------------------- |
| Record name  | Institution (in texts: "institution")                                        |
| Year         | **Does not depend on the year.** The year filter is shown but has no effect. |
| Default sort | Name, A→Z                                                                    |
| Total        | None                                                                         |
| Export file  | `institutions-{today}.csv`                                                   |

The built-in Cash is not shown here, and the page never changes or deletes it; its name is taken. Fields that pick an institution list Cash first, with the `Banknote` icon, then the others A→Z, each with the icon of its kind.

**Columns**: Kind (a [fixed value badge](#fixed-value-badges): Bank `Landmark`, Broker `Building2`, Crypto Exchange `Bitcoin`), Name, Code (of a broker; a bank and a crypto exchange have none).

**Filters**: Kind (toggle group `Bank / Broker / Crypto Exchange`, multiple choice, none selected shows all).

**Search** looks at Name and Code.

**Add / Edit dialog**: Kind (required; toggle group `Bank / Broker / Crypto Exchange`; Bank), Name (required, up to 100 characters, "Enter name"), Ticker Symbol (the code of the Code column; shown for a broker only; required, up to 10 characters, "IBKR"; stored in capitals). A name or a code that already exists shows "Duplicate entry". Changing the kind of an institution that records need as the other kind shows the reason in the message box at the top, for example: "IBKR has dividends or broker commissions, so it must stay a broker." or "Monobank has ATM or banking commissions, so it must stay a bank.", or "Binance has crypto investments, so it must stay a crypto exchange."

**Bulk update**: none; the Update button is not shown.

**Delete constraints**: "**Cannot delete N institution/institutions:** Name1, Name2. Institutions with related records cannot be deleted."

**Details panel**: Code is named Ticker Symbol; a bank shows none. Related records: accounts (opens Accounts filtered by the institution), commissions (opens Commissions filtered by the institution), dividends (opens Dividends filtered by the broker), and investments (opens Investments filtered by the broker).

A new installation has the broker IBKR "Interactive Brokers".

### 5.12 Accounts

The accounts where money is held: accounts and cards of banks, brokers, and crypto exchanges, and places of cash. Balances and transfers point at them.

| Property     | Value                                                                                                           |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| Record name  | Account (in texts: "account")                                                                                   |
| Year         | The accounts do not depend on the year; the [coverage warning](#coverage-warning) is for the year of the header |
| Default sort | Institution, A→Z, then Name                                                                                     |
| Total        | None                                                                                                            |
| Export file  | `accounts-{today}.csv`                                                                                          |

**Columns**: Institution (the kind icon and the name), Name (with the [coverage warning](#coverage-warning) after it), Number (the shown number: the account number as its first 2 characters, `••••`, and its last 4, `47••••3344`, else the IBAN as its first 4 characters, `••••`, and its last 4, `UA44••••0005`; empty without numbers; an export writes Account Number and IBAN in its place), Account Number and IBAN (whole; hidden until ticked in Columns), Currency (the code, or `Multi-currency`), Status (a dot and its name as plain text: `Active` with a `success-light` dot, the green of a switch that is on; `Closed` with a `text-faint` dot), Start Balances (each as `1,200.00 EUR`, by currency, with commas between; hidden until ticked in Columns; an export writes Start Date, Start Amount, and Start Currency in its place, a row per start balance).

**Filters**: Institutions (multi-select with search, Cash first, each with its kind icon), Status (toggle group `Active / Closed`, multiple choice). None selected shows all.

**Search** looks at Name, the account number, the IBAN, and the name of the institution.

**Add / Edit dialog**: five rows and the block Start Balances.

- Institution (required; dropdown with search, Cash first; "Select institution...").
- Name (required, up to 20 characters, "Enter name") and Currency in one row. Currency is the currency dropdown with one more option before the currencies: Multi-currency, with the `Layers` icon on a `surface-muted` row, chosen in a new account.
- Status (required; toggle group `Active / Closed`; Active).
- Account Number (optional; "Enter account number"), and under it IBAN (optional; "Enter IBAN"), each in a row of its own. Neither is shown when the institution is Cash. A number another account of the institution has shows the reason under its field: `Account number "4711223344" is used by account "Main"`, `IBAN "UA44..." is used by account "UAH"`; an IBAN of another shape shows `IBAN must be 2 letters, 2 digits, and 11 to 30 letters or digits`.

- **Start Balances**, under IBAN (under Status for an account of Cash): the heading, then a row per start balance with Date (required; the date field), Amount (required; the amount field, which here also keeps a minus before the digits; "0.00"), Currency (required; the currency dropdown with search, "Select..."), and a `Trash2` icon button that removes the row ("Remove start balance 1"). Under the rows, the secondary button `Add Start Balance` with the `Plus` icon adds a blank row. Without rows the block says "No start balances" in `text-faint`. On an account with a currency the Currency of the row shows the currency of the account and is disabled, and `Add Start Balance` is disabled once there is a row; changing the Currency of the account changes the row. A row with neither a date nor an amount is not saved. The reason of a row is shown under its field: `Date is required`, `Amount is required`, `Currency is required`, `Duplicate currency: EUR`, `Start balance must be in CZK, the currency of its account`; every such reason clears when the block changes. Save stores the account and its start balances together.

An account with the same institution, name, and shown number as another shows "Duplicate entry". A currency that the records of the account do not have shows the reason under Currency, "Account has records in other currencies"; a currency its cards do not have, "Account has cards in other currencies". Cash for an account with cards shows "Accounts with cards cannot move to Cash" under Institution.

**Bulk update**: Institution, Name (starts with the name the accounts share, for example to rename accounts that differ in their numbers), Currency (Multi-currency), Status (Active). Currency has no empty value: it starts with Multi-currency when the accounts differ in it. A currency that a start balance of one of the accounts is not in shows "Account has start balances in other currencies" under Currency. Start balances are not offered.

**Delete constraints**: "**Cannot delete N account/accounts:** Name1, Name2. Accounts with related records cannot be deleted." An account is named as `Fio - Main 47••••3344`. Deleting an account deletes its cards.

**Details panel**: the columns, with Account Number and IBAN whole and no Number. Related records: balances (opens Balance Check filtered by the account), statements (opens Statements filtered by the account), and statement formats (opens Statement Formats filtered by the institution of the account). Then the section **Start Balances**, when the account has them: a line per currency with the date on the left and the amount with its currency on the right (`1,200.00 EUR`), by currency. Then the section **Cards**, when the account has cards: each card as `Black UAH •• 0727` with the dot and the name of its status, active first, then by name; a click opens Cards filtered by the account.

#### Coverage Warning

An account whose statements do not cover the selected year ([Accounts](accounts.md#coverage-warning)) has a compact ghost status badge of the kind warning (`TriangleAlert`) after its name, in the table and in Account Details; its accessible name is "Not covered by statements".

- The tooltip says "Not covered by statements:", then a line per gap, oldest first, `1 Nov - 30 Nov`; with more than three gaps the first three and "and 2 more". The dates carry the year only with all years.
- A click opens Balance Check filtered by the account, with the year of the header kept, and "Back to Accounts" as after a related-records button. It does not open Account Details.
- For an account without a row on Balance Check the badge has the tooltip only and is not a button.
- Another year loads the warnings again and keeps the page of rows, the filters, and the selection.

#### Cards

The cards that lead to the accounts (see [Cards](cards.md)), under Accounts in the menu.

| Property     | Value                                                                        |
| ------------ | ---------------------------------------------------------------------------- |
| Record name  | Card (in texts: "card")                                                      |
| Year         | **Does not depend on the year.** The year filter is shown but has no effect. |
| Default sort | Name, A→Z                                                                    |
| Total        | None                                                                         |
| Export file  | `cards-{today}.csv`                                                          |

**Columns**: Institution (the kind icon and the name of the institution of the account), Name (with a `CreditCard` icon before it), Number (`•• 0727`), Currency (the code, or `Multi-currency`), Account (the account without its institution: `Main CZK 47••••3344`; an export writes Institution, Account Name, and Account Number in its place), Status (a dot and its name, as on Accounts).

**Filters**: Institutions (the institutions of the accounts but Cash), Accounts (the accounts of the chosen institutions), Status (toggle group `Active / Closed`, multiple choice).

**Search** looks at Name, the last four digits, the name of the account, and the name of its institution.

**Add / Edit dialog**:

- Account (required; dropdown with search of the accounts of every institution but Cash, each with its institution; "Select account...").
- Name (required, up to 20 characters, "Enter name") and Currency (with Multi-currency first, chosen in a new card) in one row. A currency other than the one of its account shows `Card currency must be UAH, the currency of its account` under Currency.
- Last Four Digits (required; "Enter last four digits"; the field takes digits only, four at most) and Status (required; toggle group `Active / Closed`; Active) in one row.

A card with the same account, name, and last four digits as another shows "Duplicate entry".

**Bulk update**: Account, Currency (Multi-currency), Status (Active).

**Details panel**: the columns; Account is a link that opens Accounts on the details of the account.

### 5.13 Stocks

Every stock of the dividends and investments, with its asset class, the currency it is traded in, and a description. A stock is added when a dividend or an investment names a new ticker; it can also be added here.

| Property     | Value                                                                        |
| ------------ | ---------------------------------------------------------------------------- |
| Record name  | Stock (in texts: "stock")                                                    |
| Year         | **Does not depend on the year.** The year filter is shown but has no effect. |
| Default sort | Ticker, A→Z                                                                  |
| Total        | None                                                                         |
| Export file  | `stocks-{today}.csv`                                                         |

**Page header buttons**: **Sync prices** before Add and Export CSV ([Sync Prices](#sync-prices)).

**Columns**: Ticker (named Ticker Symbol in the dialog and the details panel), Asset Class (a [fixed value badge](#fixed-value-badges): Bonds `ScrollText`, REIT `Building`, Commodities `Gem`, Equities `ChartPie`; empty when not set), Ccy (the trading currency: the currency the exchange quotes the stock in; empty when not set; named Trading Currency in Columns, the dialog, the details panel, and an exported file), Status ([Price Status of a Stock](#price-status-of-a-stock); not sortable, not in the dialog or an exported file), Description, Sync Symbol (hidden until ticked in Columns; not sortable).

**Filters**: Asset Class (toggle group `Bonds / REIT / Commodities / Equities`, multiple choice, none selected shows all).

**Search** looks at Ticker.

**Add / Edit dialog**: Ticker Symbol (required; "AAPL"; the ticker format of [Dividends](#58-dividends); stored in capitals), Sync Symbol (optional; "VWCE.DE"; the ticker format; stored in capitals; info "The symbol Yahoo Finance knows the stock by, such as VWRA.L for VWRA on the London Stock Exchange. Leave empty to use the ticker."), Asset Class (optional; dropdown None / Bonds / REIT / Commodities / Equities; None; each class with its icon before it and a description after it: Fixed income, Real estate, "Gold, oil, metals", Shares of companies), Trading Currency (optional; the currency dropdown with one more option before the currencies: None, chosen in a new stock), Description (optional; up to 500 characters). A ticker that already exists shows "Duplicate entry". Validation errors: "Ticker is required", "Invalid ticker: BRK B. Expected format: AAPL".

**Bulk update**: Asset Class (starts with the class the stocks share, else None).

**Delete constraints**: "**Cannot delete N stock/stocks:** VT, BNDX. Stocks with related records cannot be deleted. Please delete or reassign the records first."

**Details panel**: the values of the table in the order of the dialog, Sync Symbol among them, and Status when the stock has one. Related records: dividends (opens Dividends filtered by the stock) and investments (opens Investments filtered by the stock). Prices are not related records. The button **Resync** (`RefreshCw`) stands between Edit and Delete ([Resync Prices](#resync-prices)).

### 5.14 Investments

Buys and sales of stocks at a broker. The amount of an investment is the money paid or received, without the commission; its price is never entered: it is the amount divided by the quantity.

| Property    | Value                                                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------------------ |
| Record name | Investment (in texts: "investment")                                                                                      |
| Total       | Yes, two blocks: "Total buy", which counts "matching buy / buys", and "Total sold", which counts "matching sale / sales" |
| Export file | `investments-{year}-{today}.csv` / `investments-{today}.csv`                                                             |

**Columns**: Date, Broker (code; hidden until ticked in Columns), Stock, Asset Class (the badge of the stock, as on [Stocks](#513-stocks); empty when not set; hidden until ticked in Columns), Operation (a [fixed value badge](#fixed-value-badges): Buy `ArrowDownLeft`, Sell `ArrowUpRight`), Quantity (up to 6 decimals, without trailing zeros; no minimum width, as a quantity is short), Price, Amount, Currency, Description. Price and Amount follow the amounts toggle: converted into the display currency, or as entered with the original currency, the price worked out of the original amount. In an exported file they are named Converted Price and Converted Amount, or Price and Amount.

**Filters**: Months, Operation (toggle group `All / Buy / Sell`; All), Brokers (multi-select with search of the brokers of every investment, by code with the name after it, A→Z by name), Stocks (multi-select of the stocks of every investment, A→Z), [Linked to a transaction](#linked-records-and-transaction), Original Amount, Original Currency.

**Add / Edit dialog**: Date, Broker (required; as for a [dividend](#58-dividends); IBKR when it exists), Stock Ticker Symbol (required; as for a dividend; picking a stock that has a trading currency sets Original Currency to it; a ticker no stock has shows under the field a warning [message box](#2-components) "WEBN.DE is not in Stocks: Save adds it."), Operation (required; toggle group `Buy / Sell`; Buy), then Quantity (required; "10"), Amount (required; "0.00"), and Original Currency in one row, then the price worked out as they are typed, in the pill of the rate of a [transfer](#516-transfers): "1 VT = 136.986301 USD" (up to 6 decimals; "1 share" before a ticker is typed), shown while both are numbers and the quantity is above 0, then Description. There is no Price field. Validation adds "Quantity is required", "Quantity must be greater than 0", "Original amount is required", and "Quantity must have 6 decimals or less", besides the errors of the broker and the stock of a dividend.

**Details panel**: an investment made of a transaction starts with the section [Transaction](#linked-records-and-transaction); then the values in the order of the table, with Price and Amount as entered: Date, Broker, Stock, Asset Class, Operation, Quantity, Price, Original Currency, Amount (the amount, then the code of the original currency: "1,711.44 USD"), Description. The panel ends with [Fees](#fees).

**Bulk update**: Date, Broker, Operation, Original Currency, Description.

**Search** also looks at Stock.

#### Price Status of a Stock

A stock with investments needs the daily closes from its earliest investment to yesterday ([5.15](#515-stock-prices)). A stock without investments needs none: its Status cell is empty.

| Status             | Color   | Tooltip                                                                                                       | When                                                                                                                           |
| ------------------ | ------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **Unverified**     | danger  | "Yahoo Finance does not know this ticker." / "Set the sync symbol, change the ticker, or add prices by hand." | The online source answered that it does not know the sync symbol, or the ticker of a stock without one. It is not asked again. |
| **Missing prices** | danger  | "No prices, or none for the first investments." / "Sync, set the sync symbol, or add prices by hand."         | The stock has no price, or its first price is more than 10 days after its earliest investment.                                 |
| **Synced**         | success | "All prices are up to date."                                                                                  | The source was asked for every day from the earliest investment to yesterday.                                                  |
| **Not up to date** | warning | "Some prices are not up to date."                                                                             | Otherwise: some days up to yesterday were not asked for yet.                                                                   |

The first status of the table that applies is shown. It is the `dot` [status badge](#2-components) of [Currencies](#sync-status-of-a-currency): `success` dot + "Synced", `warning-medium` dot + "Outdated", `danger` dot + "Missing", or `danger` dot + "Unverified". While prices of the stock are being downloaded, the dot is replaced by a turning 14px `RefreshCw` icon and "Syncing..." in `text-muted`, and the tooltip is "Syncing stock prices...". The lines of a tooltip ("/" above) are shown one under another. Changing the ticker or the sync symbol of an unverified stock makes the next sync ask for it again. Changing the symbol the source knows a stock by starts a sync that fetches its prices anew.

The statuses load with the rows, after every write of the page, and whenever a download starts or ends ([Tables That Load Again by Themselves](#tables-that-load-again-by-themselves)). The [sync indicator](#sync-indicator) of the header does not show them: it is about exchange rates only.

#### Sync Prices

The **Sync prices** button is the first button of the title row. It is a success button ([2. Components](#2-components)) with a `RefreshCw` icon and is always shown. It is as wide as **Sync prices**, so it keeps its width while it shows "Syncing...". While a sync runs, whether started by the button or in the background (when the app opens, or after investments were written), it is disabled, its icon turns, and its text is "Syncing..."; when the sync ends, the icon stops and the text is **Sync prices** again. It changes at once on a click, and turns at least 400 ms ([Loading indicator](#2-components)).

Clicking **Sync prices** downloads the missing closes of every stock with investments that is not unverified.

- While a sync runs, the status icons of the stocks being downloaded turn.
- When the sync ends, every row shows its new status. No dialog opens, also when some prices could not be downloaded: the statuses show what is still missing, and **Sync prices** can be used to try again. Prices downloaded before a failure are kept.
- The first downloaded prices of a stock without a trading currency set it, so its Ccy cell is filled after the sync.

#### Resync Prices

The **Resync** button of the details panel of a stock, shown for every stock, opens [Resync](#resync):

- Title: "Resync Prices"
- Text: "All stored prices of **{TICKER}** for all years will be deleted, including entered and imported ones, and downloaded again from Yahoo Finance. This action cannot be undone."
- For an unverified stock, a second paragraph: "Yahoo Finance does not know this stock, so no prices will be downloaded after the deletion."
- After **Resync**, every stored price of the stock is deleted, whatever its source, and a sync starts in the background, which downloads the closes from the earliest investment of the stock to yesterday. A stock without investments and an unverified stock get none; the stock stays unverified. The table loads again, and the status of the row and of the panel turns until the download ends, then shows the new status; the panel stays open.

### 5.15 Stock Prices

The daily closing price of the stocks, in the trading currency of each stock. Prices are downloaded for the stocks with investments ([Sync Prices](#sync-prices)); they can also be entered, for any stock.

| Property     | Value                                                          |
| ------------ | -------------------------------------------------------------- |
| Record name  | Stock Price (in texts: "stock price")                          |
| Year         | Depends on the year: the prices of the days of that year.      |
| Default sort | Date, newest first, then Stock A→Z                             |
| Total        | None                                                           |
| Export file  | `stock-prices-{year}-{today}.csv` / `stock-prices-{today}.csv` |

**Page header buttons**: **Sync prices** before Add and Export CSV: the button of [Stocks](#sync-prices), with the same disabled and turning state while a sync runs.

**Columns**: Date, Stock (the ticker), Close (up to 6 decimals, without trailing zeros), Ccy (the trading currency of the stock, set on [Stocks](#513-stocks); empty when not set; not sortable; named Trading Currency in Columns, the details panel, and an exported file), Source (Entered, Fetched, Imported).

**Filters**: Stocks (multi-select of the stocks that have prices, A→Z; not shown before the first price), Source (toggle group `Entered / Fetched / Imported`, multiple choice, none selected shows all).

**Search** looks at Date and Stock.

**Add / Edit dialog**: Date (required; yesterday), Stock Ticker Symbol (required; as for a [dividend](#58-dividends): every stock of Stocks is offered, and a new ticker adds its stock), Close (required; "0.00"). Saving a price for a stock and day that already has one replaces the stored price. A price added or edited here becomes Entered. Validation errors: "Stock is required", "Close is required", "Close must be greater than 0", "Close must have 6 decimals or less", "Date cannot be in the future: {date}".

**Bulk update**: none; the selection bar has no Update button.

**Background changes**: when a sync stored prices, the table loads again by itself ([Tables That Load Again by Themselves](#tables-that-load-again-by-themselves)).

### 5.16 Transfers

Money moved between own accounts, to and from cash, and between currencies. A transfer has one or two sides: what was sent from an account, and what was received on an account, each with its own date, amount, currency, and description. A side that is not known does not exist.

| Property     | Value                                                                  |
| ------------ | ---------------------------------------------------------------------- |
| Record name  | Transfer (in texts: "transfer")                                        |
| Year         | Depends on the year: a transfer sent or received in the year is shown. |
| Default sort | Date, newest first                                                     |
| Total        | Yes. Two blocks: "Total Sent" and "Total Received", see below          |
| Export file  | `transfers-{year}-{today}.csv` / `transfers-{today}.csv`               |

**Total**: two blocks, as on [Investments](#514-investments). "Total Sent" is the sum of the sent amounts of the matching transfers sent in the period, converted, with the count "{N} outgoing transfer(s)". "Total Received" is the sum of the received amounts of the matching transfers received in the period, converted, with the count "{N} incoming transfer(s)". A transfer sent in the period and received after it is counted in Total Sent only.

**Columns**: Type (a grey badge with the icon of the type: Transfer `Repeat2`, ATM `BanknoteArrowDown`, FX `ArrowLeftRight`), then the values of the two sides in pairs, so what was sent stands next to what was received: Sent Date, Received Date, From Account, To Account (an account as the [Balance Check](#57-balance-check) table shows it; not sortable), Sent Amount, Sent Ccy, Received Amount, Received Ccy, Sent Description, Received Description. The columns of a side that does not exist are empty. The amounts and their currencies follow the amounts toggle: converted amounts with the code of the display currency, or the amounts as entered with their own currencies. Sorting by Sent Date orders the transfers by their date, so a transfer that was only received stands by its received date.

**Filters**: Months (a transfer sent or received in the month), Show (toggle group `All / Sent / Received`; All), Link Status (toggle group `All / Linked / Unlinked`; All: a linked transfer has both sides, an unlinked one has one), Type (toggle group `Transfer / ATM / FX`, multiple choice), then the account of either side as on [Balance Check](#57-balance-check): Institutions (multi-select with search of the institutions of the accounts of every transfer, Cash first), and Accounts (multi-select with search of the accounts of every transfer, of the chosen institutions, named as in the Add / Edit dialog; a change of the institutions or the types drops the chosen accounts that are no longer offered), Amount (an amount range, [Filter Panel](#filter-panel): a transfer whose sent or received amount is in it; with Show Sent or Received, only the amount of that side), Currency (the currencies of every transfer, on either side, multiple choice: a toggle group of up to 4 currencies, or past that a multi-select dropdown without Select all with the placeholder "Any currency").

**Show**: Sent keeps the transfers that have what was sent and hides the columns of what was received, which are empty or beside the point there; Received does the same for what was received. All shows every transfer and every column Show hid; a column hidden in Columns stays hidden. With Link Status it finds the transfers still to be linked: Sent with Unlinked is what was sent and not yet matched.

**Add / Edit dialog**: a dialog of its own, not a list of fields. From top to bottom:

- **Sides**: toggle group `Both sides / Sent only / Received only`, stretched to the width of the dialog. A side that appears without values of its own has those of the other side, in the currency of its own account when that account has one. While the transfer is saved, Sides, Type, and Edit / Sync take no click, as the fields. Add opens with Both sides, Edit with the sides the transfer has. A side that is not chosen shows no card and is not saved; a side that appears in Edit starts as the other one.
- **Type**: toggle group `Transfer / ATM / FX`, stretched to the width of the dialog. While the dialog chose the type, "Auto-detected" stands at the right end of the row of its label, in Caption style, `text-muted`; it takes no room of its own, so nothing moves when it shows. With both sides, after a change of an account or a currency the dialog sets ATM when one account is of Cash and the other is not, else FX when the two currencies differ, else Transfer. A type chosen by hand stays until the next such change. In Edit the type is the stored one until then. FX chosen by hand while both sides are in one currency gives the recipient the first other currency of the list and puts its card in Editing, as an FX is between two currencies; a To account in the currency of the sender cannot receive another one and is cleared. Transfer chosen by hand while the two currencies differ gives the recipient the currency of the sender, as a transfer is in one currency; a To account in another currency cannot receive it and is cleared. ATM chosen by hand while both accounts are of Cash, or neither is, clears the To account, as an ATM transfer is between an account of Cash and another one.
- With one side, a warning message box: "Link the incoming transfer later." for Sent only, "Link the outgoing transfer later." for Received only.
- **Card "From · Sender"**: a `surface-muted` card with a `border` border and 8px corners. Its heading row has a `warning` dot and the name in Overline style on the left, and "Outgoing" in Caption style, `text-muted`, on the right. Under it: Account (required; a dropdown with search of every account as on Balances), then Sent Amount, Currency (a dropdown with search of every currency), and Date in one row, all required, then Description (one line, optional). An account with a currency sets the Currency of its card, which then cannot be changed.
- **Between the cards**: a `ArrowDown` in a 24px circle, then one of: a pill with the rate, `1 EUR = 25 CZK`, when the two currencies differ and both amounts are set (a click turns it over: `1 CZK = 0.04 EUR`); a pill with the received amount less the sent one, always with its sign, `Diff: -5.00 EUR` or `Diff: +2.50 EUR`, when two amounts of one currency differ; else, and while a card has no amount or no currency, the text "1:1 transfer", or "Same-day cash movement" for ATM, in Caption style, `text-muted`. On the right the secondary button **Swap** (`ArrowUpDown`), which exchanges the two cards: the accounts, the amounts, the currencies, and the descriptions. The dates stay.
- **Card "To · Recipient"**: the same card with a `success` dot and "Incoming". With both sides it is in one of two states, and the link at the right of its heading row goes to the other one:
  - **Syncing** (the link reads **Edit**): the recipient has the amount, the currency, the date, and the description of the sender, and takes every change of them at once. Under Account the card shows one line, "Received **500.00 EUR** on 2026-11-26", with the amount in bold.
  - **Editing** (the link reads **Sync**): the card shows Received Amount, Currency, and Date in one row and Description, with values of their own; a change of the sender changes none of them. Sync makes the recipient as the sender again.
  - Add opens in Syncing. Edit opens in Editing when the transfer was received otherwise than it was sent. A To account in another currency than the sent one puts the card in Editing, in the currency of that account. The card also shows its fields for an error of one of them.
  - With Received only the card shows its fields and has no link.
- For ATM with both sides the received date is the sent date and cannot be changed; "Same day" stands at the right end of the row of the label of the received Date, part of that field: it takes no room of its own.
- An error of a field shows under that field, as in [4.2](#42-add--edit-dialog). An error of the whole transfer, such as "An ATM transfer cannot have two bank accounts" or "A transfer between two currencies is an FX", shows in the error message box at the top of the dialog.

**Bulk update**: Type, From Account, To Account. A transfer is kept as it was when it has no side for the chosen account, or when the change breaks a rule of a transfer; the others are updated, and [Cannot Update](#cannot-update) then reads "**Cannot update N transfer(s)**: the change breaks a rule of a transfer, or the transfer has no such side."

**Details panel**: Type, then a group for each side that exists, with a line between the two groups: From Institution, From Account, Sent Amount (with the code of its currency), Sent Date, Sent Description, and the same for To and Received. A description that is not set shows the em dash of an empty value. Amounts and dates are in Numeric style. The panel ends with [Fees](#fees).

- After the title, a status badge: "Linked" (`success`, soft, `Link2`) for a transfer with both sides, "Unlinked" (`warning`, soft, `Unlink2`, as Outdated rates) for one with one side.
- Between Edit and Delete, a button of the transfer's own: **Link** (`Link2`) for a transfer with one side, **Split** (`Split`) for one with both sides.
- **Link** opens the dialog "Link Transfer". From top to bottom, 16px apart: the transfer itself as a card, with "This transfer" in Caption style, `text-muted`, in place of a button; a Search field ("Search by date, amount, account, or description..."); and the transfers it can be merged with, closest amount first, as a list of the same cards, each with the button **Merge**, as wide as its text. A card is `surface-muted` with a `border` border, as Largest Expenses. Its first line has the account as the tables show it, with the icon of a card, in Label style, `heading`, and the date in Numeric style, `text-muted`, at the right; its second line the amount with the code of its currency in Numeric style, semibold, and the button or the text at the right; a transfer of the list in another currency has after its amount "≈" and the amount in the currency of this transfer, in Label style, `text-muted`, as the last four digits of an account: `147,820.05 UAH ≈ 3,507.00 USD`; 8px under them the description, whole, in Caption style, `text-muted`, on as many lines as it takes, for a transfer that has one. An account that does not fit is cut with "..." and shown whole in a tooltip. "No matching transfers" when there are none; when the list could not be loaded, the reason in an error message box in its place. The list has the transfers whose amount is within 10% of the amount of this transfer; typing in Search also finds transfers further than 10 days away and with any amount, and looks in the accounts too. The list follows the text 300 ms after the last keystroke, at once when the field is cleared, as the search of a table. In a window at least 560px high, the card of this transfer and the Search field stay in place while the list scrolls under them; in a lower window they scroll with the list. Merge makes one transfer of the two, closes the dialog, and loads the table again. The footer has Close.
- **Split** opens the dialog "Split Transfer", which says what a split does and has Cancel and **Split**. Split makes two transfers with one side each, closes the dialog, and loads the table again.
- A merge or a split that fails shows the reason in an error message box and keeps the dialog open.

### 5.17 Crypto Currencies

The crypto currencies the user holds or held. [Crypto investments](#518-crypto-investments) buy and sell them; none has a rate or a price.

| Property     | Value                                                                                                     |
| ------------ | --------------------------------------------------------------------------------------------------------- |
| Record name  | Crypto currency (in texts: "crypto currency")                                                             |
| Year         | Quantity is of the end of the selected year; the crypto currencies do not depend on it                    |
| Default sort | Code, A→Z                                                                                                 |
| Total        | None                                                                                                      |
| Export file  | `crypto-currencies-{year}-{today}.csv` / `crypto-currencies-{today}.csv`, with the quantities of the page |

**Columns**: Code, Name, Quantity (what the crypto investments bought less what they sold, up to 31 December of the year of the header, and over every year for All; as a [quantity](#14-value-formats): `1,250.50`, `0.00012345`; below zero when a crypto investment is missing).

**Filters**: none.

**Search** looks at Code and Name.

**Add / Edit dialog**: Code (required; 2 to 10 letters and digits, stored in capitals, "USDT") and Name (optional, up to 100 characters, "Tether"). In Edit, Code is disabled for a crypto currency that crypto investments have. A code that already exists shows "Duplicate entry"; a code of the currency catalog shows "GEL code is taken by a regular currency" under Code.

**Bulk update**: none; the Update button is not shown.

**Delete constraints**: "**Cannot delete N crypto currency/crypto currencies:** Code1, Code2. Crypto currencies with crypto investments cannot be deleted."

**Details panel**: Code, Name, Quantity. Related records: crypto investments (opens Crypto Investments with the Assets filter set to the crypto currency).

A new installation has BTC, ETH, USDT, and USDC.

### 5.18 Crypto Investments

Buys and sales of crypto currencies at a crypto exchange, as [Investments](#514-investments) are of stocks at a broker. The amount is the money paid or received; the price is never entered: it is the amount divided by the quantity. A swap of one crypto currency for another is a sale and a buy.

| Property    | Value                                                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------------------ |
| Record name | Crypto investment (in texts: "crypto investment")                                                                        |
| Total       | Yes, two blocks: "Total buy", which counts "matching buy / buys", and "Total sold", which counts "matching sale / sales" |
| Export file | `crypto-investments-{year}-{today}.csv` / `crypto-investments-{today}.csv`                                               |

**Columns**: Date, Exchange (the name; hidden until ticked in Columns; named Crypto Exchange in the dialogs and the details panel), Asset (the code of the crypto currency), Operation (a [fixed value badge](#fixed-value-badges): Buy `ArrowDownLeft`, Sell `ArrowUpRight`), Quantity, Price, Amount, Currency, Description. Quantity and Price show 2 decimals in the table, where each crypto currency would want its own; the details panel shows every decimal they have, up to 8, without trailing zeros past the second. Price and Amount follow the amounts toggle as on Investments.

**Filters**: Months, Operation (toggle group `All / Buy / Sell`; All), Exchanges (multi-select with search of the exchanges of every crypto investment, A→Z), Assets (multi-select of the codes of every crypto investment, A→Z), [Linked to a transaction](#linked-records-and-transaction), Original Amount, Original Currency.

**Add / Edit dialog**: Date, Crypto Exchange (required; dropdown with search of the crypto exchanges of [Banks & Brokers](#511-banks--brokers), those with crypto investments first; a new crypto investment opens with the first of them), Asset (required; "USDT"; a text field with suggestions of every crypto currency, each with its name after its code in `text-muted`; a code no crypto currency has adds one without a name, which a warning message box under the field says: "ETH is not in Crypto Currencies: Save adds it."), Operation (required; toggle group `Buy / Sell`; Buy), then Quantity (required; "100"), Amount (required; "0.00"), and Original Currency in one row, then the price worked out as they are typed as on Investments, with up to 8 decimals ("1 BTC = 33,333.33333333 EUR"; "1 unit" before a code is typed), then Description. There is no Price field. Validation adds "Exchange must be a crypto exchange", "Quantity must have 8 decimals or less", "Invalid asset: US-DT. Expected format: USDT", and "GEL code is taken by a regular currency".

**Details panel**: a crypto investment made of a transaction starts with the section [Transaction](#linked-records-and-transaction); then Date, Crypto Exchange, Asset, Operation, Quantity, Price (with the code of the original currency), Amount (the amount, then the code of the original currency), Description. The panel ends with [Fees](#fees).

**Bulk update**: Date, Crypto Exchange, Operation, Original Currency, Description.

**Search** also looks at the code and the name of the crypto currency.

### 5.19 Transactions

The operations of the bank and broker statements, as the institutions wrote them ([Transactions](transactions.md)). A transaction comes only from an import and is never edited.

| Property     | Value                                                           |
| ------------ | --------------------------------------------------------------- |
| Record name  | Transaction (in texts: "transaction")                           |
| Default sort | Date, newest first, then time; one without a time after its day |
| Total        | Two blocks: Money In and Money Out                              |
| Export file  | `transactions-{year}-{today}.csv` / `transactions-{today}.csv`  |

**Title row**: no **Add**; **Import CSV** and **Export CSV**. The table has no edit column, the details panel no Edit, and the selection bar only **Delete**.

**Columns**: Date, Account (as on [Balance Check](#57-balance-check)), Amount and Currency (in the currency of the header, or as entered, with its sign: below zero is money out, while the [amounts toggle](#32-header) shows original amounts; empty for a transaction that is not converted), Description. Date and Time are in UTC. Every other field is a column hidden until ticked in Columns, and takes this place among them: Date, Time, Bank Date, Bank Time (the date and the time as the file wrote them), Account, Transaction Type, Direction, Asset, Quantity, Price, Amount, Currency, Bank Original Amount, Bank Original Currency, Exchange Rate, Balance After, Description, Transaction ID, Variable Symbol, Constant Symbol, Specific Symbol, Reference, Status, Bank Category, Commission Amount, Commission Currency (the currency of the transaction when the file gives none), Commission Type, Commission Description, Counterparty Amount, Counterparty Currency, Counterparty, Counterparty Account, External Commission.

**Total**: Money In sums the converted amounts of 0 and more, Money Out those below zero as an amount above zero.

**Filters**: Institutions, Accounts (as on Balance Check), Flow (toggle group `Money In / Money Out`, multiple choice), Original Amount and Original Currency (as on [Expenses](#51-expenses)), Status (multi-select with search of the statuses of every stored transaction), Statement (multi-select with search of the [statements](#520-statements), newest first, each with the date and the time of its import at the right, one under another; shown while there are any), and Operation (toggle group `Created / Updated / Changed`, multiple choice; shown only while a statement is chosen, and cleared with the last one).

**Columns dropdown** has Columns with data ([Toolbar](#toolbar)).

**Details panel**: every field that has a value, in the order of the columns, and Amount and Currency always as entered; Bank Date and Bank Time only where they differ from Date and Time; the Account column gives the rows Institution and Account as on Balances. Related records: statements (opens Statements filtered by the transaction). Then its Linked Records, and last the [History](#details-panel) of the transaction: the statements that wrote it, each value named as its column, the amount and the currency as entered, its records, and their approvals.

**Search** looks at every text value and at the institution name, the account name, and the numbers of the account.

**CSV import**: **Import CSV** opens the [wizard of statements](#45-csv-import-wizard) with the stored [statement formats](#521-statement-formats); a file a stored format fits opens with that format found. Map of a step shows the fields in the groups of the mode of the institution chosen on Format, Bank for a bank, Broker for a broker, Crypto for a crypto exchange, each field in one of three sections, each in the order of the columns:

| Mode   | Main                                                                         | Other             |
| ------ | ---------------------------------------------------------------------------- | ----------------- |
| Bank   | Date, Time, Amount, Currency, Description                                    | Every other field |
| Broker | Date, Time, Direction, Asset, Amount, Currency, Quantity, Price, Description | Every other field |
| Crypto | Date, Time, Direction, Asset, Amount, Currency, Quantity, Price, Description | Every other field |

The Account section has Account, set by hand only from the accounts of the institution, then those of Cash and of the crypto exchanges, which take the other side of the rows, and Account Number and Card Number from a column; with none of them and no account of the file, Map shows "Please map at least one account field: Account, Account Number, Card Number". The institution is chosen on Format for every step. Date and Amount required; every other field optional. Map names Time "Time (if separate)": a time in the date cell is read without it. The account of a row is the one its step sets, else the account of the card its Card Number ends with, else the account its Account Number names ([Transactions](transactions.md#statement-import)), else the account of the file; a row left without one fails with "Account is required", and a number no card or account has fails its row with the reason. Money out and money in in two columns are two steps, each with its filter and its Amount rule. Preview shows Statement From and Statement To, filled with the dates of the first and the last transaction of every step. No account is created. Result adds the lines updated and changed, `12 approved transactions moved to Pending: changed by the bank` above 0, the counts of each step, and **Download Changed Rows**.

**Transaction Links**: the details panel shows the [status](transaction-links.md#status-of-a-transaction) of a transaction as a soft badge after its title: Pending (warning, `Clock`), Approved (success, `CircleCheck`), or Ignored (neutral, `EyeOff`); the table has no column of it. The filter **Status** (toggle group `Pending / Approved / Ignored`, multiple choice) stands first; the filter of the status the bank gave is named **Bank Status**, and so is its column. The details panel lists [Linked Records](#linked-records-and-transaction) read only: no New record, Ignore, Restore, Edit, or Delete of a record here. Confirm Deletion of transactions with records adds what goes with them: "Also deletes 12 expenses, 2 commissions, and 1 side of a transfer."

### 5.20 Statements

The statement files imported on Transactions, one row per file ([Statements](statements.md)). A statement comes only from an import; deleting it undoes it.

| Property     | Value                                                                 |
| ------------ | --------------------------------------------------------------------- |
| Record name  | Statement (in texts: "statement")                                     |
| Year         | Keeps the statements whose period has a day in the year of the header |
| Default sort | Imported, newest first                                                |
| Total        | None                                                                  |
| Export file  | `statements-{year}-{today}.csv` / `statements-{today}.csv`            |

**Title row**: no **Add** and no **Import CSV**; **Export CSV**. The table has no Edit button, the details panel no Edit, and the selection bar only **Delete**.

**Columns**: Imported (the [time](#14-value-formats) of the import), File Name, Institution, Accounts (the account of a file with one account, as `Fio - Main CZK 47••••3344`, or "3 accounts"), Period From and Period To (the earliest start and the latest end of its accounts), Created, Updated, and Changed (the counts of transactions, plain numbers in Numeric style).

**Filters**: Institutions (multi-select with search), Show Empty Statements (toggle group `No / Yes`, single choice; No leaves out the statements that created, updated, and changed nothing), Show Bank Syncs (toggle group `No / Yes`, single choice; No leaves out the statements of bank syncs). The account and the transaction set by the related records of Accounts and Transactions, and the imports set by Statements of Balance Check, have no control ([Details Panel](#details-panel)).

**Search** looks at the file name.

**Details panel**: the columns; Related records: the transactions once per operation, "3 transactions created", each opening Transactions filtered by the statement and the operation. Then the section **Accounts**: per account of the file its name, its period (`2026-03-01 - 2026-03-31`, Numeric Caption, `text-muted`), and its counts ("2 created, 0 updated, 1 changed", Caption, `text-muted`). Under them is a Secondary **Edit period and accounts** button (`CalendarRange`), which a statement of a bank sync does not have.

**Edit Period and Accounts** dialog (wide): a `text-muted` line naming the file, then a framed list with a row per account: a checkbox with its name, account number, and "(Closed)" after a closed one, and, while it is ticked, its Statement From and Statement To (date fields) on the right. The accounts of the statement come first, ticked; those the file has rows of are disabled. Then the other accounts of the institution, unticked; ticking one fills the period of the statement. The institution is named only for an account of another one. **Cancel** and **Save**. A rejected period stays in the dialog with its message in `danger-light` Caption under its account: "Statement To must not be before Statement From", "Period must include every transaction the statement created"; any other refusal is an error message box on top, such as "A statement covers at least one account". After a save the row and the accounts show what was saved.

**Delete**: Confirm Deletion says what the undo does ([4.4](#44-deletion)).

### 5.21 Statement Formats

How the statement files of each institution are read on [Transactions](#519-transactions): one format per kind of file, with its steps. A format is stored and replaced whole.

| Property     | Value                                                                        |
| ------------ | ---------------------------------------------------------------------------- |
| Record name  | Statement format (in texts: "statement format")                              |
| Year         | **Does not depend on the year.** The year filter is shown but has no effect. |
| Default sort | Name, A→Z                                                                    |
| Total        | None                                                                         |

**Title row**: **Add**, then **Import JSON**, **Export JSON**, and **Versions** ([4.10](#410-versions)) (secondary). Export JSON saves every format as `statement-formats-{today}.json`, the institution and the accounts by name. Import JSON reads such a file: a format of a name that is stored asks "Replace 2 formats?" with the names, and **Replace** replaces them; **Cancel** stores nothing. A file with an institution or an account the database lacks, or with a format the editor would refuse, stores nothing and says why: `Format "Card": Institution "Southbank" is not found`.

**Columns**: Name, Institution, Account (the account of the file, empty while the rows name their accounts), Steps (the number of steps), Time Zone (the name of the zone, `Europe/Prague`), Last Used (the time of the last import by the format, empty when never used).

**Filters**: Institutions (multi-select with search). **Search** looks at Name.

**Add / Edit dialog**: the [format editor](#format-editor). **Rename** in the details panel changes the name only; a taken name shows "A format with this name already exists" under Name.

**Delete**: a format is deleted with no constraint. An institution or an account with formats is not deleted; their related records count the formats.

### 5.22 Reconciliation

Where transactions are reviewed and records are made of them ([Transaction Links](transaction-links.md)). In the menu section Statements, after Transactions. Depends on the year, as Transactions.

**Tabs** at the left under the title, each with its count: **Pending (3)** (warning, `Clock`), **Approved (12)** (success, `CircleCheck`), **Ignored (0)** (neutral, `EyeOff`). Pending opens first, oldest first; Approved and Ignored show the transaction whose status changed last first. A tab opens on page 1 with nothing selected. The page shows once its first rows and the counts of its tabs arrived, so no count appears after the table.

**Table**: the columns of [Transactions](#519-transactions) without Status, with Columns with data and Default columns, its search, and its filters without Status. A row has no actions. Pending also has the columns **Proposal** (the label of the [proposal](classification-rules.md#proposal): `Expense · Groceries`, `Ignore` in `text-muted`, `3 options` for a Choice, `Several matches` in `danger-text`) and **Level** (a `LevelBadge`: Sure success, Suggestion and Choice warning, Conflict error, Unmatched neutral; empty for a transaction with records, which has no proposal, unless its [review](classification-rules.md#vacations) is open: then `2 options` and Choice), and the filters **Proposal** (Expense, Income, Tax, Commission, Dividend, Transfer, Investment, Crypto Investment, Refund, Ignore; a transaction is kept when any of its matches is of a chosen one) and **Level** (Sure, Suggestion, Choice, Conflict, Unmatched); another tab starts without these filters. **Selection bar**: **Approve** (success, `CircleCheck`, with a `ChevronDown`), which opens a menu, and **Ignore** on Pending, without a count, **Undo** (secondary, `Undo2`) on Approved, without a count, **Restore (n)** on Ignored. Approved and Ignored also have the column **Approval** (`Manual` or `Automatic`, with a `Pencil` in `text-secondary` and the tooltip `The record was edited after the approval` for an edited record; not sorted) and the filters **Approval** (All, Manual, Automatic), **Approved From** and **Approved To** (date fields; a day that is not a whole valid date filters nothing), and **Rule** (multi-select with search), kept between the two tabs; a rule with nothing left leaves the filter. The menu of Approve has **Sure proposals** first, then every [proposal the selected transactions share](classification-rules.md#approve) by its label, A to Z; they are read when the menu opens, it shows Sure proposals alone until they arrive, and a long list scrolls inside the menu. Approve of the selection is disabled while a write of the page runs, and says `12 approved, 3 ignored. 5 left for review.` in a success toast, with `2 failed.` when a table refused; the toast is a warning when a table refused or nothing was approved or ignored, and its **Undo**, in place of **Open**, asks in the dialog of Undo and undoes that whole approval, what it ignored too. When nothing was approved or ignored, the toast has no **Undo** and the rows stay as they are. The open details stay on their transaction while it is still on Pending.

**Details panel** "Transaction Details", with the status badge: every bank field that has a value, Bank Date and Bank Time only where they differ from Date and Time; on Pending a Primary **New record** button with a menu (Expense, Income, Tax, Commission, Dividend, Transfer, then Investment for a transaction on an account of a broker, or Crypto Investment for one on an account of a crypto exchange), disabled while a review of the transaction is open but for the review of the bank of one of several records, and **Ignore**, disabled for a transaction with records and while a review is open; on Ignored **Restore**; **Make a rule** (secondary, `ListPlus`) after Undo approval on Approved for a transaction with one record of its amount, and after Restore on Ignored, none while a review is open, whatever the setting; then, for a pending transaction with a proposal, the section **Proposal** (`ProposalSection`), headed `Proposal`, `Proposal · 3 options`, or `Proposal · Several matches`, with a card per match, in the order of the matches: its result and its `LevelBadge`, the lines of the conditions of its rules each with a `success` check, the names of its rules in `text-muted` (`Current category` for the category an expense under review has, `Keep as is` for the record of a review of the bank), for a match of a built-in rule the `LinkedItemCard` of the other transaction (its account with an `ArrowUpRight` that opens it on Reconciliation, its date, its amount, and its description), and **Approve** (success) and **Edit** (secondary; none for Ignore, for a match with a target, for a match of a review, and for any match of a transaction under a review of the bank); a [review of the bank](classification-rules.md#changes-of-the-bank) starts the section with `Changed by the bank` in Label style, the time of the import on the right in Numeric Caption style, `text-muted`, and a line per field the import wrote in Caption style, as in History (`Description: SILPO => UBER`), and a transaction of several records shows only these; then [Linked Records](#linked-records-and-transaction), each record a `LinkedItemCard`: its kind with an `ArrowUpRight` that opens it, the label and the amount on one line, the description under them in two lines at most, and Edit, **Split** (`Split`, between Edit and Delete) for an expense, an income, or a tax that is not a linked refund, and Delete. The card itself is not a button; then, last, the [History](#details-panel) of the transaction, as on Transactions, which loads with the other sections and again after every write of the page. No Related Records.

**Undo approval** (secondary, `Undo2`) is in the details of a transaction whose record Approve made or whose review was answered, and the values **Approved**, or **Ignored**, with the time of the approval, and **Rule** or **Rules**, left out when no rule did it. Between them, and alone for a transaction without an approval, is **Approval**: `Manual` or `Automatic`, followed by the badge `Edited` (soft warning, `Pencil`, the tooltip of the column) for an edited record. Undo and Undo approval ask in an alert dialog (warning, `Undo2`), "Undo 309 approvals?" or "Undo approval?", with a line each, a line of nothing left out: `Deletes 2 commissions and 307 expenses.`, `Makes 3 replaced records again.`, `12 expenses get their previous category back.`, `Restores 53 ignored transactions.`, `Also undoes 2 linked transactions.`, `A record was edited after the approval. The edits are lost.`, `5 transactions with edited records stay.`, `3 transactions with records made by hand stay.`; then **Cancel** and **Undo** (danger). A refusal stays in the dialog as an error message. The toast says `Approval undone` or `309 approvals undone. 5 left.`, with **Open** to Pending; with nothing to undo no dialog opens, and the toast says `Nothing to undo. 1 left.`.

**Approve** of a match does what it says and moves the transaction with the toast `Transaction approved`, `2 transactions approved` when the other side or the target left Pending with it, or `Transaction ignored` for Ignore. **Approve** and **Edit** of every match are disabled while a write of the page runs (Approve, Ignore, Restore, a record saved or deleted), and after it until the panel shows a proposal loaded after that write. Approve takes the focus back when it is enabled again, so Enter approves transactions with the same match in a row. A refusal of a match with a target is a warning toast with the message of the service. **Edit** of a match, and a refusal of Approve by the table, open the Add dialog of the table with the values of the match, the refusal in an error message box under the notice of locked fields.

**New record** opens the Add dialog of the table with the date, the currency, the account, and the amount that is left. Account, Date, and Currency are disabled under the [notice of locked fields](#2-components): "Account, Date, and Currency follow the transaction."; the amount may be changed before saving. On a transfer the side made of the transaction is the only one the dialog opens with. An Investment opens with the broker of the account, Buy for money out or Sell for money in, the amount that is left without its sign, the quantity of the transaction, and the stock of its asset, or the asset as the bank wrote it when no stock has it; Date, Original Currency, Broker, and Operation are disabled under "Date, Currency, Broker, and Operation follow the transaction.". A Crypto Investment opens the same way with its exchange and the crypto currency of the asset, under "Date, Currency, Exchange, and Operation follow the transaction.".

**After an action**: a transaction that stays on its tab keeps its details open, with what is left of its amount. A transaction that leaves its tab: the table loads again, the first row of the tab opens in the details, or the details close when the tab is empty, and a [toast](#2-components) says what happened, with **Open**, which shows the tab the transaction went to with its details open; after **Approve** of a match it has **Undo** in place of **Open**, which asks in the dialog of Undo and undoes that approval.

| Change                                | Toast                                          | Icon          |
| ------------------------------------- | ---------------------------------------------- | ------------- |
| Pending to Approved                   | `Transaction approved`                         | `CircleCheck` |
| Pending to Ignored                    | `Transaction ignored`                          | `EyeOff`      |
| Ignored to Pending                    | `Transaction restored`                         | `RotateCcw`   |
| Approved to Pending, a record changed | `Record changed: transaction moved to Pending` | `RotateCcw`   |
| Approved to Pending, a record deleted | `Record deleted: transaction moved to Pending` | `RotateCcw`   |
| Approved to Pending, an undo          | `Approval undone`                              | `Undo2`       |

**Make a rule**: after New record that approves the transaction with that one record, while **Offer a rule after New record** of [Settings](#35-settings) is on and no review is open, the toast `Transaction approved` has **Make a rule** in place of **Open**. It, and Make a rule of the details, open the wide dialog "Make a rule from UBER *TRIP PRAGUE · -12.50 EUR" (the description, else the counterparty, the amount, and the currency):

- **Step 1**: **Conditions**, a row per field of the transaction that has a value: a checkbox with the name of the field, the operator (a dropdown of the operators of the field), and the value by the operator (a text box, a signed number box, a date picker, or a dropdown of the choices). Description, Counterparty, Bank Category, Transaction Type, and Institution show first; **Show more** (a text button, then **Show less**) shows the others. Description is checked, or Counterparty without a description. Then **Rule**: radio buttons of the rules of the user the checked rows can be added to, each its name over its result and the lines of its conditions in Caption style, `text-muted`, and last **New rule** over the result of the record, picked at first; the list is asked again when the checked rows change. Then `Don't offer this again` (a checkbox), only when opened from the toast. **Cancel** and **Next** (primary), disabled without a checked row.
- **Step 2**: the form of the [dialog of a rule](#523-classification-rules), with **Back**, **Cancel**, and **Save** (primary). A new rule is named by the first checked value, with the checked rows as its conditions, the result of the record, or Ignore, the level Sure, and no auto approval. A rule of the list shows as stored, with each checked value added to its condition of the field, which takes the operator of a list (`contains` becomes `contains one of`); each added value has the badge `New` (soft success, `Plus`), beside its tag, or for a choice in a line under the picker by its name. **Back** keeps step 1, and step 2 while step 1 did not change. **Save** saves as the dialog of a rule does, with its question when it would approve transactions on Pending; a toast then says what was approved, with **Undo**. `Don't offer this again` checked turns the setting off on Cancel or Save.

### 5.23 Classification Rules

The rules of the user that propose a record or Ignore for every pending transaction ([Classification Rules](classification-rules.md)). In the menu section Statements, after Reconciliation. Does not depend on the year.

| Property     | Value                                                                        |
| ------------ | ---------------------------------------------------------------------------- |
| Record name  | Rule (in texts: "rule")                                                      |
| Year         | **Does not depend on the year.** The year filter is shown but has no effect. |
| Default sort | Name, A→Z                                                                    |
| Total        | None                                                                         |

**Title row**: **Add**, then **Import JSON**, **Export JSON**, and **Versions** ([4.10](#410-versions)) (secondary). Export JSON saves every rule as `rules-{today}.json`. Import JSON reads such a file: a rule of a name that is stored asks "Replace 2 rules?" with the names, and **Replace** replaces them; **Cancel** stores nothing. The rules of the file that were not stored are listed in an alert dialog, `Rule 2 "Pets": Category "Pets" is not found`, under "1 rule was not imported". No toast.

**Columns**, each sortable, one line a row: Name, Enabled (a check or a cross, as Mandatory of Expenses), Priority (a number), Result (`Expense · Groceries`; `Ignore` in `text-muted`; `3 options` for a rule of several results), Level (a `LevelBadge`: Sure, Suggestion, or Choice for a rule of several results), Auto Approval (a check for a rule that has it, empty otherwise), Pending, Conflicts (`danger-text` above 0). A disabled rule is dimmed. A built-in rule has a `Lock` (`text-muted`) after its name with the tooltip `Built-in rule`, its fixed result (`Transfer to it`), the level `By match`, and no Delete; Vacations has no priority, the result `Expense · Vacation` or `No category`, and the level Choice. The selection offers Delete only, and none when it holds a built-in rule.

**Details panel** "Rule Details" ([Details Panel](#details-panel)): the values of the columns, then **Edit**, which opens the dialog of the rule, and **Delete**, none for a built-in rule. No Related Records. Under them, the sections that grow with the rule: **Conditions**, a line a condition as the reason of a proposal says it (`Description contains "SILPO"`, a deleted institution or account as `Deleted`), or `No conditions`; then **Results**, a line a result (`Expense · Groceries`), or, for a built-in rule, **Matches**: a card `Exact match` with the badge Sure and a card `Close match` with the badge Suggestion, without the badges for Opposite side of transfer and Opposite side of cash transfer, each with the limits and the lines of its kind as the built-in rule dialog names them (`Within 2 days`, `Amount within 3 %`, `Not above 10 %`, `The same asset`, `Amount: not above it`). Vacations has the sections **Result** (`Expense · Vacation`, or `No category`), **Categories** (a line a category, or `No categories`), **Dates** (a line a period, `2027-07-01 to 2027-07-14`, the latest first, or `No dates`), and **Conditions**.

**Filters**: Type (All, Built-in, Custom), Result (multi-select: Expense, Income, Tax, Commission, Dividend, Transfer, Investment, Crypto Investment, Ignore; a rule is kept when any of its results is of a chosen one), Level (multi-select: Sure, Suggestion, Choice), Enabled (All, Enabled, Disabled). **Search** looks at the name and the values of the conditions.

**Add / Edit dialog** "Add Rule" / "Edit Rule" (wide): Name with Priority (a signed number box, 0 for a new rule, its message under it) and the switch Enabled beside it. Then Level (Sure, Suggestion), with several results disabled and on Suggestion, and beside it the checkbox **Enable auto approval** with the line `Sure matches are approved without asking.` under it, the two centered on the buttons of Level; without the level Sure the checkbox is cleared and disabled, and the line is `Only for a Sure level.` Then **Conditions** with "Matches when all conditions fit", each a card `Condition N` (`ConditionRowEditor`): Field (a dropdown with search, sorted by name), Operator (the operators of the field: for a text field the text operators then the number ones, for a number field the number ones then the text ones), and the value by the operator: a text box, a signed number box for a number operator on any field, a date picker, a list of typed values added on Enter, on Add, or on leaving the box for every text operator of a list, or a multi-select of institutions, accounts, or currencies, where a deleted one is `Deleted`; a remove button on every card but the only one; **Add condition**. Then **Results** with "Several results are offered to choose from", each a card `Result N` (`ResultCardEditor`): Result (Expense, Income, Tax, Commission, Dividend, Transfer, Investment, Crypto Investment, Ignore) with its values: Category, Income Category, Tax Type and Tax Base, Commission Type, Transfer Type (Transfer, ATM), none for Dividend, Investment, Crypto Investment, and Ignore; a remove button on every card but the only one; **Add result**. A message of the service is shown under Name, one of the conditions in an error message box under the heading Conditions, and one of the results in an error message box under the heading Results.

**Built-in rule dialog**, titled with the name of the rule (wide): Priority and the switch Enabled; the line Result with its fixed result; then the sections **Exact match** and **Close match**, each its name over a card. A card starts with Level, one disabled button: Sure for Exact match, Suggestion for Close match. Beside the Level of Exact match is the checkbox **Enable auto approval** with the line `Sure matches are approved without asking.`, as in the dialog of a rule; beside the Level of Close match of Opposite side of transfer and Opposite side of cash transfer is the line `Sure on a named account.` Under it are the limits of its kind as number boxes, their messages under them: Within days of both for Opposite side of transfer and Opposite side of cash transfer, with Amount within … % of the close match; Within days of both for Refund of operation; Within days and Not above … % of the close match for Commission of transaction, with the note `A close match needs a condition` while it has none; Within days of both and the line `The same asset` for Tax withheld of income; a line under the label Amount says what the amounts compare. The text that cannot be changed (Result, Match, Amount) is in `text-muted` next to its label in `text`. Then **Conditions (optional)**, as in the dialog of a rule, with no card at first. No Name and no Results.

**Save of a rule with auto approval** that would approve transactions on Pending asks first, in an alert dialog (`warning`, `CircleAlert`) over the dialog of the rule, which stays open: "Approve 42 transactions?" with "This rule has auto approval. Saving it approves 37 pending transactions now." and "It ignores 5 pending transactions.", a line of 0 left out (a rule that only ignores says "Saving it ignores 42 pending transactions now."). Cancel, X, and Esc go back to the dialog of the rule with everything the user entered; **Save and Approve** (primary) stores the rule and approves, and says `Saving...` while it works. A refusal of the rule closes the question and is shown in the dialog of the rule. After it a toast says what was done, as after Approve on Reconciliation, without Undo.

**Vacations dialog**, titled `Vacations` (wide): the switch Enabled; **Result category** (a dropdown of `No category` and the categories of expenses, its message under it); **Categories** (a multi-select of the categories of expenses, `No categories` while none is chosen); **Dates**: First date and Last date (date pickers) with **Add**, disabled until both are filled, which puts the period in the list under them and empties both; the list has a line a period (`2027-07-01 to 2027-07-14`), the latest first, each with a remove button, and one not saved yet with the badge `New` (soft success, `Plus`), and the message of the periods above it; then **Conditions (optional)**, as in the built-in rule dialog. No Priority, no match groups, and no Enable auto approval. A save that would put approved transactions back on Pending asks first, in an alert dialog (`warning`, `CircleAlert`) over the dialog, which stays open: "Move 12 transactions to Pending?" with "Saving Vacations puts 12 approved transactions back on Pending to choose their category again. Their expenses stay as they are."; Cancel, X, and Esc go back to the dialog with everything entered, and **Save and Move** (primary) stores it, saying `Saving...` while it works. Then a warning toast (`RotateCcw`) says `12 transactions moved to Pending`, with **Open**, which opens Reconciliation on Pending.

### 5.24 Debts

Money lent and borrowed ([Debts](debts.md)), under Accounts next to Accounts in the menu, with the icon `Handshake`.

| Property     | Value                               |
| ------------ | ----------------------------------- |
| Record name  | Debt (in texts: "debt")             |
| Year         | The debts do not depend on the year |
| Default sort | Name, A→Z                           |
| Total        | None                                |
| Export file  | `debts-{today}.csv`                 |

**Columns**: Name, Direction (`ArrowUpRight` in the success color for Lent, `ArrowDownLeft` in the warning color for Borrowed, and the name), Currency, Amount (with the warning `No opening transaction`, a `TriangleAlert` in the warning color with that tooltip, before the amount of a debt added by hand), To Repay, Repaid, Progress (a thin bar, its filled part in the success color, with its percent), Start, Deadline, Status (a dot badge: Open neutral with `Clock`, Overdue error with `CircleAlert`, Closed success with `CircleCheck`), Closed On.

**Filters**: Direction (toggle group `Lent / Borrowed`, multiple choice), Status (toggle group `Open / Overdue / Closed`, multiple choice), Opening (checkbox `No opening transaction`).

**Search** looks at Name.

**Add / Edit dialog**: Name (required; "Enter name"); Direction (required; a dropdown, each with its icon in its color) with Currency (required); Amount (required) with To Repay (not required; saved as the Amount when empty), both "0.00"; Start (required) and Deadline one after the other at their own width. Edit of a debt with an opening shows Amount, Currency, and Start disabled under the notice "Amount, Currency, and Start follow the opening transaction."

**Debt Details**: the values, Progress as its percent, with the Status as a soft badge after the title, the difference of a closed debt (Cost, Earned, or Forgiven), Close Debt or Reopen Debt between Edit and Delete, each asking first, and the sections Opening and Repayments: each line the date and the description of its transaction as a text button that opens it on Transactions, and its amount with the sign of the transaction (`-500.00 EUR`, `+300.00 EUR`); in another currency also what it counts in the currency of the debt, or `No rate`. A debt without an opening says `No opening transaction` in Opening.

**Reconciliation**: New record offers Debt (Name, Direction set by the sign, Original Amount with To Repay, Deadline) and Debt Repayment (Debt, a dropdown of the open debts with an opening of the sign the transaction repays, and Original Amount).

## 6. Report Pages

**Trend cards.** The sparkline cards on the **History** tabs compare the header year with the year before: the change % ([growth of the selected year](reports.md#shared-concept-growth-of-the-selected-year)) beside the name, and the two years with their amounts under the line. When the years of the range do not hold both, as for the first year, there is no %, and the card is labeled with the first year above 0 and the header year. The line keeps every year, solid through whole years and dashed to a year in progress, and the dot of the header year is larger.

### 6.1 Reports: Expenses

Open it from **Reports tab → REPORTS → Expenses**. Follows the [report page](#47-report-page) pattern.

Above the tabs, the page shows:

- **Report Period bar** (shown even when the selected year has no data): displays the exact report date range (`{from} - {to}`) and the whole-month divisor used for monthly averages (e.g. `Jan-Oct · 10 whole months`) on the left, with the active currency (`EUR (€)`) aligned to the right edge; labels (`text-muted`) and bold values (`text`) use equal Body size.
- **Unconverted warning** (shown only when expenses in the period lack exchange rates): a warning `MessageBox` naming the count and affected currency codes, with a link to **Data → Currencies** to sync rates.

Below the context area, the report is organized into three tabs with icons: **Overview** (`LayoutDashboard`), **Insights** (`Lightbulb`), and **History** (`History`). When a tab has no data for the selected year, it displays a single `"No data available for {year}"` empty state instead of multiple empty sections. Deep-link actions throughout all three tabs open **Data → Expenses** for the same year with the relevant filter pre-applied and the filter panel open.

**Back to the report.** Data → Expenses opened by a deep-link shows a "Back to Expenses Report" breadcrumb button above its title row ([4.1](#41-data-page)), and also responds to `Alt+ArrowLeft` and `Cmd+[`. While this back button is visible, the Expenses Report page stays mounted in memory (hidden) and its scroll position is saved, so clicking Back reveals the exact same report instance at the exact same scroll offset without remounting or scrolling after render. Searching, filtering, sorting, paging, and changing the year or currency on Data → Expenses do not affect the kept-alive report. Modifying expenses on Data → Expenses (adding, editing, bulk updating, or deleting records) unmounts the kept-alive report and removes the back button, because the report would no longer match the data. Going back, or opening any other page (from the menu, the header, or a link), also forgets the way back: there is no history beyond this one step, and Data → Expenses opened any other way has no back button. A year or currency that is no longer available is not restored; the header keeps what it shows.

**Refunds.** The report counts [refunds](#refunds), so an amount of a category, a month, or a year may be below zero, and is shown with its minus. A share is counted among what is above zero ([reports.md](reports.md)): a category, a side of a pair, a quadrant, or a currency whose amount is below zero shows its amount with no percentage, an empty Share cell in a table and in its file, and is no slice or bar of a chart.

#### Tab 1: Overview

1. **KPI Strip** (four `surface-muted` cards):
   - **Total Expenses**: Display amount, converted record count, and YoY % change against the previous year (`danger` up, `success` down; compares annualized run-rate when partial).
   - **Monthly Average**: whole-month average, `÷ {N} mo.` badge, and either projected full-year run-rate (partial year) or average per expense (full year).
   - **Mandatory Share**: percentage, amount, two-segment progress bar (`Mandatory` vs `Optional`), and optional total.
   - **Regular Share**: percentage, amount, two-segment progress bar (`Regular` vs `One-off`), and one-off total.
2. **Expenses by Category**:
   - View toggle (`Donut` on the left and default, or `Ranked Bars`).
   - **Donut**: top 9 categories + `Other (N)` in gray when more than 10 categories have spending. The center always shows the compact amount in `text` with its percentage (`100.0%` for the total) underneath so hovering never shifts vertically. Legend shows colored dot, name, compact amount, and share %. Hovering a slice or legend item dims the others and updates the center readout to that slice's amount and share. Clicking a category scrolls to and expands its row in Expense Breakdown; `Other (N)` is non-interactive.
   - **Ranked Bars**: one horizontal bar per active category, largest first, colored with the category's color, with formatted amount and share %. Clicking a row scrolls to and expands that category's drill-down in Expense Breakdown.
   - Empty state: "No data available for {year}".
   - **Export PNG** downloads `expenses-by-category-{year}-{currency}.png`.
3. **Expense Breakdown (Unified Table)**:
   - Replaces separate Summary and Monthly tables with one sortable, interactive table controlled by a `Yearly` / `Monthly Avg` toggle (default: `Yearly`).
   - Columns: Category (with category `ColorDot`), Yearly (or Monthly Avg), Share (left-aligned progress bar over `border` track + fixed `6ch` right-aligned `%`), Mandatory, Regular, and Count (averaged over whole months in Monthly Avg mode). Displayed amounts include the currency symbol; numeric columns reserve stable minimum widths so switching modes never shifts columns; zero amounts on category rows display muted as `—`.
   - Clicking a category row highlights it in `surface-muted` and expands an inline **Category Drill-Down** panel showing its 12-month mini-bar pattern, up to 5 largest expenses in that category, and a **"View in Data → Expenses"** link (opens `Data → Expenses` filtered to that category and sorted by the converted amount descending, so the largest expenses appear at the top in the order of the report; while the table shows the amounts as entered, the Amount column has no sort arrow, and it gets one when Convert is pressed).
   - Empty state: "No data available for {year}".
   - **Export CSV** downloads `expense-breakdown-{year}.csv`.

#### Tab 2: Insights

`Monthly Spending Timeline` and `Spending Flexibility Matrix` span full width, followed by `Spending by Original Currency` and `Largest Expenses` side by side in a 2-column row:

1. **Monthly Spending Timeline**:
   - 12-month (Jan-Dec) stacked bar chart of actual spending with a view toggle: `Mandatory / Optional`, `Regular / One-off`, or `Total Only`.
   - Draws a dashed horizontal reference line at the whole-month average, highlights the peak month in the legend summary, renders an in-progress month at reduced opacity, and leaves future months blank.
   - Clicking a month bar opens **Data → Expenses** filtered to that month.
   - **Export PNG** downloads `expense-monthly-timeline-{year}-{currency}.png`.
2. **Spending Flexibility Matrix (2x2)**:
   - Four cards partitioning the period by `Mandatory x Regular`: **Fixed Essentials** (Mandatory + Regular), **Irregular Essentials** (Mandatory + Non-regular), **Recurring Lifestyle** (Optional + Regular), and **One-off Discretionary** (Optional + Non-regular).
   - Each card shows total, share %, monthly average, top 3 contributing category chips, and a **"View expenses"** link opening **Data → Expenses** filtered to those Mandatory/Regular flags.
3. **Spending by Original Currency**:
   - Multi-segment proportional bar and breakdown list of converted totals, shares, and expense counts per original currency. Clicking a currency opens **Data → Expenses** filtered to that original currency.
4. **Largest Expenses**:
   - Top 5 individual expenses in the period showing rank, description, category color dot and name, date, original amount/currency (when different), and converted amount.

#### Tab 3: History

1. **Expense History (Stacked Bar Chart)**:
   - Yearly totals for **every year in the year list** ([3.4](#34-year-filter)), oldest first, with a mode toggle: `Mandatory Split` or `Regularity Split`.
   - Highlights the currently selected header year, shows YoY `%` change labels above completed years, and draws a dashed annualized run-rate cap above an in-progress current year so it does not look like a spending drop.
   - **Export PNG** downloads `expense-history-{first year}-{last year}-{currency}.png`.
2. **Category History Over Years (Small Multiples)**:
   - 3-column grid of compact area sparkline cards (powered by `categoryHistory`), ordered by cumulative total descending, showing all categories with spending across the range.
   - Each is a trend card ([6](#6-report-pages)) with the category color dot and name. Clicking a card opens **Data → Expenses** filtered to that category.
   - **Export PNG** downloads `expense-category-history-{first year}-{last year}-{currency}.png`.

### 6.2 Reports: Incomes

Open it from **Reports tab → REPORTS → Incomes**. Follows the [report page](#47-report-page) pattern and the layout of [Reports: Expenses](#61-reports-expenses): title with refresh pill, Report Period bar with unconverted-incomes warning, and three tabs (**Overview**, **Insights**, **History**). A tab without data for the selected year shows one empty state, `"No data available for {year}"`. A row is a category of incomes (`incomes:{category_id}`) or all the dividends (`dividends`); a category without a color takes one from the fallback palette, and dividends use the fixed cyan color. A rise of incomes is the favorable change (`success`), a fall the unfavorable one (`danger`). Negative amounts (net reversals) are shown with their minus and have no share, as in [6.1](#61-reports-expenses).

#### Tab 1: Overview

1. **KPI Strip** (three `surface-muted` cards):
   - **Incomes**: gross total, converted record count, and YoY % change against the previous year (`success` up, `danger` down; compares annualized run-rate when partial).
   - **Monthly Average**: whole-month average, `÷ {N} mo.` badge, and projected full year (partial year) or average per record (full year).
   - **Income Structure** (2 columns wide): two two-part bars — `Active` against `Passive` and `Net Income` against `Expected Tax` — each with amounts and shares.
2. **Incomes by Category**:
   - View toggle (`Donut` default, or `Ranked Bars`): largest 9 and `Other (N)`; clicking a row scrolls to and expands it in Income Breakdown.
   - **Export PNG** downloads `incomes-by-category-{year}-{currency}.png`.
3. **Income Breakdown**:
   - One sortable table with `Yearly` / `Monthly Avg` toggle. Columns: Category (with color dot), Yearly or Monthly Avg, Share (with bar), Active, Passive, Expected Tax, Net Income, Count, and a bold Total row.
   - Clicking a row expands its drill-down: 12 monthly bars, expected tax source (`Expected tax rate: {rate}%` or `Taxes withheld`), up to 5 largest records (a dividend with its ticker), and **View in Data → Incomes** (or **View in Data → Dividends** for dividends) sorted by the converted amount descending.
   - **Export CSV** downloads `income-breakdown-{year}.csv`.

#### Tab 2: Insights

1. **Monthly Income Timeline** (full width): 12 stacked bars with `Active / Passive`, `Net / Tax`, and `Total Only` toggle; dashed whole-month average line, peak month in the legend, in-progress month at reduced opacity, future months blank. Clicking a month opens **Data → Incomes** for that month. **Export PNG** downloads `income-monthly-timeline-{year}-{currency}.png`.
2. Below the timeline, a 2-column row places **Income by Original Currency** and **Largest Incomes** stacked on the left, with **Passive Income Spotlight** on the right:
   - **Income by Original Currency**: gross per original currency with share and count (clicking opens **Data → Incomes** for that currency).
   - **Largest Incomes**: the 5 largest records of the year.
   - **Passive Income Spotlight**: total passive income with share of gross, monthly average (and projected full year when partial), two-part bar of `Dividends` against `Passive incomes`, up to 5 largest passive payouts, **View passive in Data → Incomes** opening **Data → Incomes** with Passive: Yes (largest first), and **View in Data → Dividends** opening **Data → Dividends** (largest first), each with one-step Back to the report.

#### Tab 3: History

1. **Income History**: stacked bar per year of the year list with `Active / Passive` and `Net / Tax` toggle; selected year highlighted, YoY % above completed years (`success` up, `danger` down), dashed run-rate cap above an in-progress year. **Export PNG** downloads `income-history-{first year}-{last year}-{currency}.png`.
2. **Trends**: grid of trend cards ([6](#6-report-pages)), one per row (largest first) plus **All Passive Income**, with favorable-up growth colors. Clicking opens **Data → Incomes** for the category, **Data → Dividends** for dividends, or **Data → Incomes** with Passive: Yes for the passive card. **Export PNG** downloads `income-trends-{first year}-{last year}-{currency}.png`.

### 6.3 Reports: Taxes & Fees

Open it from **Reports tab → REPORTS → Taxes & Fees**. Follows the [report page](#47-report-page) pattern and the layout of [Reports: Incomes](#62-reports-incomes): title with refresh pill, Report Period bar (naming the tax year and warning of unconverted records), and three tabs (**Overview**, **Insights**, **History**). A tab without data for the selected year shows one empty state, `"No data available for {year}"`. Taxes and fees are costs: a rise is unfavorable (`danger`), a fall is favorable (`success`). Amounts below zero are shown with their minus and have no share. Each tax type and fee type has a fixed color.

The report has three groups used by composition and breakdown: **Taxes** (by tax type), **Taxes Due** (by income category), and **Fees** (by commission type, plus Hidden Fee from transfers).

#### Tab 1: Overview

1. **KPI Strip** (three `surface-muted` cards):
   - **Taxes & Fees**: burden total, its percent of all incomes (`{x}% of all incomes`), and YoY % change against the previous year (`danger` up, `success` down).
   - **Taxes Due**: unpaid taxes for the tax year (`Settled` when 0) and `{paid} paid of {expected} expected`.
   - **Burden Structure** (2 columns wide): two two-part bars — `Taxes` against `Fees` and `Direct` against `Withheld`.
2. **Taxes & Fees Composition**:
   - Group toggle (`Taxes`, `Taxes Due`, `Fees`) and view toggle (`Donut` default, `Ranked Bars`). Clicking a part switches the breakdown to its group, scrolls to its row, and expands it.
   - **Export PNG** downloads `taxes-fees-composition-{group}-{year}-{currency}.png`.
3. **Taxes & Fees Breakdown**:
   - Group toggle (`Taxes`, `Taxes Due`, `Fees`), sortable table with a bold Total row, and row drill-down:
     - **Taxes**: Tax Type, Total, Share, Direct, Withheld, Count. Drill-down shows countries with amount and share, and **View in Data → Taxes** (filtered by type).
     - **Taxes Due**: Income Category, Gross Income, Expected Rate, Expected Tax, Paid, Taxes Due (`Settled` when 0). Drill-down shows paid vs expected bar, **Edit Expected Rate** (Data → Income Categories), and **View in Data → Taxes** (by tax year).
     - **Fees**: Fee Type, Source (`Commissions` or `Transfers`), Total, Share, Count. Drill-down shows institutions with amount, share, and count, and **View in Data → Commissions** (filtered by type) or **View in Data → Transfers** (both sides) for hidden fees.
   - **Export CSV** downloads `taxes-fees-{group}-{year}.csv`.

#### Tab 2: Insights

1. **Monthly Taxes & Fees Timeline** (full width): 12 stacked bars with `Taxes / Fees`, `By Tax Type`, and `Direct / Withheld` toggle; dashed monthly average line (burden in the first mode, taxes in the other two), in-progress month at reduced opacity, future months blank. Bars are not links. **Export PNG** downloads `taxes-fees-monthly-timeline-{year}-{currency}.png`.
2. **Two columns** below the timeline, each stacked with no gaps between its blocks:
   - Left: **Taxes by Country**, **Commissions by Type**, then **Largest Taxes**.
   - Right: **Bank Commissions Spotlight**, then **Largest Commissions**.
3. Blocks:
   - **Taxes by Country** and **Commissions by Type**: ranked bars with share and count (taxes without a country as one row; clicking a country opens **Data → Taxes** for that country).
   - **Bank Commissions Spotlight**: total bank fees, monthly average (`÷ {N} mo.`), two-part bar of `Banking & ATM` against `Hidden Fee`, institutions with their commissions and hidden fees, up to 5 largest hidden fees, subtitle counting transfers with hidden fee, **View in Data → Commissions** (Banking and ATM), and **View in Data → Transfers** (both sides).
   - **Largest Taxes** and **Largest Commissions**: up to 5 largest records of each, with **View in Data → Taxes** and **View in Data → Commissions** sorted by amount descending.

#### Tab 3: History

1. **Taxes & Fees History**: stacked bar per year of the year list with `Taxes / Fees` and `By Tax Type` toggle; selected year highlighted, effective tax rate above whole years, dashed run-rate cap above an in-progress year, effective tax rate in tooltip. **Export PNG** downloads `taxes-fees-history-{first year}-{last year}-{currency}.png`.
2. **Trends**: grid of trend cards ([6](#6-report-pages)) (Total Taxes, each tax type with activity, Commissions, Hidden Fee) with cost-oriented growth colors (`danger` up, `success` down); cards are not links. **Export PNG** downloads `taxes-fees-trends-{first year}-{last year}-{currency}.png`.

### 6.4 Reports: Investments

Open it from **Reports tab → REPORTS → Investments**. Follows the [report page](#47-report-page) pattern: title with refresh pill, Report Period bar with unconverted-records warning and portfolio notes (`Sold more than held: {tickers}`, `{n} stocks without a price: {tickers}`, `{n} stocks without a trading currency: {tickers}`, and `{n} stocks without an exchange rate for its price: {tickers}` when they apply), and four tabs (**Overview**, **Insights**, **History**, **All-Time**). A tab without data shows one empty state, `"No data available for {year}"`. Gains use `success`, losses and costs use `danger`. Three groups are used by allocation, holdings, and all-time: **Asset Class** (fixed colors), **Stock**, and **Broker** (fallback palette by rank).

#### Tab 1: Overview

1. **KPI Strip** (three `surface-muted` cards):
   - **Portfolio Value**: market value on the last day, % change against the day before the period, and market gain or loss of the period.
   - **Net Dividends**: net total, `Gross {gross}`, and YoY % change of the gross against the year before.
   - **Portfolio Structure** (2 columns wide): two two-part bars — Cost Basis against Unrealized Gain (or Market Value against Unrealized Loss when at a loss), and Prior Basis against `Added in {year}` (or Current Basis against `Reduced in {year}`), with Return % at the top right.
2. **Portfolio Allocation**: group toggle (`Asset Class`, `Stock`, `Broker`) and `Donut` (default) or `Ranked Bars` by market value. Clicking a part switches Holdings Breakdown to that group, scrolls to its row, and expands it. **Export PNG** downloads `investments-allocation-{group}-{year}-{currency}.png`.
3. **Holdings Breakdown**: sortable table with its own group toggle, bold Total row, and row drill-down. Columns: group, Quantity (Stock only), Cost Basis, Market Value, Weight, Unrealized Gain (or Unrealized Loss when total is a loss), Return %, Dividends (gross). By Broker, a note explains that average cost is kept per broker so rows may not add up to the total. Drill-down shows brokers for a stock (with asset class and close price/date) or stocks for an asset class or broker, four activity tiles (`Invested in {year}`, `Net Dividends`, `Withholding Taxes`, `Commissions`), **View in Data → Investments** (stock or broker only), and Close. **Export CSV** downloads `investments-holdings-{group}-{year}.csv`.

#### Tab 2: Insights

1. **Monthly Investment Timeline** (full width): 12-month bar chart matching other report timelines, with `Portfolio` (default; stacked Cost Basis + Unrealized Gain / Loss bars at month end), `Activity` (grouped Buy/Sell bars with buys average line and Net in tooltip), and `Dividends` (stacked Net Dividends and Taxes & Commissions with gross average line). Partial month at reduced opacity; future months blank. Bars are not links. **Export PNG** downloads `investments-monthly-timeline-{mode}-{year}-{currency}.png`.
2. **Portfolio by Original Currency** (full width): market value by stock trading currency with share and stock count (`No currency` for stocks without one). Rows are not links.
3. **Commissions Spotlight** and **Dividends Spotlight** side by side:
   - **Commissions Spotlight**: subtitle `{n} institutions in {year}`; Commissions, Trading vs Service bar, Avg per Trade, institution list, and **View in Data → Commissions** (`Investment = Yes`).
   - **Dividends Spotlight**: subtitle `{n} dividend-paying stocks in {year}`; Net Dividends with `Gross {gross}` and net %, Net Monthly Average, annualized net for partial years, clickable stock rows opening **Data → Dividends** for that stock, and **View in Data → Dividends**.

#### Tab 3: History

1. **Portfolio Growth**: stacked bar per year of the year list with `Basis / Gain` (default) and `Total` toggle; selected year highlighted, the return of the year end above a bar in `Basis / Gain` and the value change against the year before in `Total` (`success` above zero, `danger` below, muted at zero, omitted when `null`), partial year at reduced opacity. Loss years stack Market Value and solid red Unrealized Loss up to Cost Basis. **Export PNG** downloads `investments-growth-{first year}-{last year}-{currency}.png`.
2. **Trends**: grid of trend cards ([6](#6-report-pages)) for Portfolio Value, Cost Basis, Dividends (favorable up), and Commissions (favorable down). Cards are not links. **Export PNG** downloads `investments-trends-{first year}-{last year}-{currency}.png`.

#### Tab 4: All-Time

1. **All-Time Portfolio Return**: four summary cards (**Invested** with Cost Basis, **Unrealized Gain** / **Loss**, **All-Time Dividends**, **All-Time Taxes & Commissions**), five proportion bars against invested (Unrealized, Realized when non-zero, Gross Dividends, Taxes Paid, Commissions Paid), and Net Return in the subtitle. **Export PNG** downloads `investments-all-time-return-{as of}-{currency}.png`.
2. **All-Time Return Breakdown**: sortable table with group toggle and bold Total row. Columns: group (with `Closed` badge when every position is sold out), Invested, Cost Basis, Unrealized Gain, Realized Gain, Dividends, Taxes, Commissions, Net Return, Return %. Notes explain that Total includes service commissions not attributed to rows, and (by Broker) that rows may not add up to the total. **Export CSV** downloads `investments-all-time-{group}-{as of}.csv`.

### 6.5 Reports: Cash Flow

Open it from **Reports tab → REPORTS → Cash Flow**. Follows the [report page](#47-report-page) pattern: title with refresh pill, Report Period bar with unconverted-records warning, and three tabs (**Overview**, **Monthly Breakdown**, **History**). A tab without data for the selected year shows one empty state, `"No data available for {year}"`. The page has no link to Data because its figures combine records of several pages.

Gross income is split into five parts, always in this order and fixed color: **Expenses**, **Taxes**, **Fees**, **Invested**, **Liquid Cash**. Fees are commissions and hidden transfer fees; the waterfall tooltip and CSV export name the two apart. Invested is net invested (buys less sells). Liquid Cash is an estimate from the records, not an account balance. Negative parts are drawn below the zero axis on Monthly Cash Flow Timeline and Cash Flow History; in Donut and Ranked Bars they are omitted and named below the chart (`"{part} {amount} is not shown"`).

#### Tab 1: Overview

1. **KPI Strip** (three `surface-muted` cards):
   - **Net Savings**: amount, savings rate of net income, and YoY change (`success` up, `danger` down).
   - **Net Invested**: amount, percent of net income, and YoY change.
   - **Cash Flow Structure** (2 columns wide): two two-part bars — `Net Income` against `Taxes & Fees` (of gross income) and `Invested` against `Liquid Cash` (of net savings).
2. **Gross Income Breakdown**: `Donut` (default) or `Ranked Bars` of the five parts; subtitle shows Net Income and Net Savings with their share of gross income. **Export PNG** downloads `cash-flow-breakdown-{year}-{currency}.png`.
3. **Cash Flow Waterfall**: Gross Income (`Incomes + Dividends`), less Taxes, less Fees, Net Income, less Expenses, Net Savings; toggle between `Yearly` (default) and `Monthly Avg`. **Export PNG** downloads `cash-flow-waterfall-{mode}-{year}-{currency}.png`.

#### Tab 2: Monthly Breakdown

1. **Monthly Cash Flow Timeline**: 12 stacked bars with `Gross Income Split` (Expenses, Taxes & Fees, and Net Savings with whole-month gross income average line) and `Savings Deployment` (Invested and Liquid Cash with whole-month net savings average line); in-progress month at reduced opacity, future months blank, negative parts drawn below zero, savings rate in tooltip. **Export PNG** downloads `cash-flow-monthly-timeline-{mode}-{year}-{currency}.png`.
2. **Monthly Cash Flow Breakdown**: table of months up to the end of the period with `Partial` on an in-progress month and a bold Total row. Columns: Month, Gross Income, Taxes, Fees, Net Income, Expenses, Net Savings, Savings Rate, Invested, Liquid Cash. **Export CSV** downloads `cash-flow-monthly-{year}.csv` with Commissions and Hidden Fees as columns of their own.

#### Tab 3: History

1. **Cash Flow History**: stacked bar of the five parts per year of the year list, selected year highlighted, savings rate above completed years, dashed run-rate cap above an in-progress year, Net Savings and Savings Rate in tooltip. **Export PNG** downloads `cash-flow-history-{first year}-{last year}-{currency}.png`.
2. **Trends**: grid of trend cards ([6](#6-report-pages)) for Gross Income, Taxes, Fees, Net Savings, Expenses, Invested, and Liquid Cash; a rise is unfavorable for Taxes, Fees, and Expenses and favorable for the others. **Export PNG** downloads `cash-flow-trends-{first year}-{last year}-{currency}.png`.

### 6.6 Reports: Capital

Open it from **Reports tab → REPORTS → Capital**. Follows the [report page](#47-report-page) pattern: title with refresh pill, Report Period bar with unconverted-records warning, portfolio notes (`Sold more than held: {tickers}`, `{n} stocks without a price: {tickers}`), and `Taxes due deducted: -{amount}` when something is due, and three tabs (**Overview**, **Insights**, **History**). A tab without data shows one empty state, `"No data available for {year}"`. Capital is shown as of the last day of the period; a rise is favorable.

#### Tab 1: Overview

1. **KPI Strip** (four `surface-muted` cards):
   - **Net Worth**: net worth after taxes due and its change against the day before the period.
   - **Liquid Cash**: liquid cash after taxes due, its change, and account count.
   - **Investment Portfolio**: market value, its change, and `{n} stocks`.
   - **Capital Runway**: runway of net worth (`"N months"` under 12 months, `"N years"` for multiples of 12, `"X.Y years"` otherwise, `"No end"`, or `"No expenses in the last 12 months"`), monthly spending, and its change in the same format with a sign.
2. **Capital Composition**: toggle `By Type` (default), `By Institution`, `By Currency`, and `Donut` (default) or `Ranked Bars`; the subtitle names the group (`Grouped by type`, `Grouped by institution`, `Grouped by currency`). Negative slices are not drawn and are named below (`"{name} {amount} is not shown"`); the part Debts reads `"Debts {amount} owed, taken off the net worth"` with **View in Debts Report →**, which opens [Reports → Debts](#67-reports-debts) of the same year and currency. **Export PNG** downloads `capital-composition-{group}-{year}-{currency}.png`.
3. **Accounts & Cash Balances**: sortable table with filter `All` (default), `Banks`, `Cash`, columns Institution, Account, Currency (`Multi-currency` for multi-currency accounts), Balance, Share; `Taxes Due` (`Taxes Due ({tax year})` when multiple years) rows and bold **Net Total** for `All` when due, or bold **Total** for `Banks`, `Cash`, or when nothing is due. Row drill-down shows original currencies (Original Balance, Converted, Share of Account), **View in Data → Balance Check** (that account), and Close. **Export CSV** downloads `capital-accounts-{year}.csv`.

#### Tab 2: Insights

1. **Monthly Capital Timeline** (full width): 12 stacked bars of Investments, Banks, and Cash at month end, with monthly change in tooltip; partial month at reduced opacity, future months blank. Bars are not links. **Export PNG** downloads `capital-monthly-timeline-{year}-{currency}.png`.
2. **Capital Runway Scenarios**: subtitle names net passive income per month; toggles `Net Worth` (default) / `Liquid Cash Only` and `Cards` (default) / `Table` / `Visual Bars`. **Export CSV** downloads `capital-runway-scenarios-{year}.csv` on `Cards` and `Table`; **Export PNG** replaces it on `Visual Bars` and downloads `capital-runway-scenarios-{capital}-{year}-{currency}.png`.
3. **Capital Change Attribution**: waterfall chart of `Start {year}`, `Cash Flow` (with Net Invested in tooltip), `Market Gain` (`Market Loss` below zero), and `Final {year}`. **Export PNG** downloads `capital-attribution-{year}-{currency}.png`.

#### Tab 3: History

1. **Capital History**: stacked bar of Investments, Banks, and Cash per year with selected year highlighted, net worth YoY % above each bar, partial year at reduced opacity, and Net Worth in tooltip. **Export PNG** downloads `capital-history-{first year}-{last year}-{currency}.png`.
2. **Trends**: grid of trend cards ([6](#6-report-pages)) for Net Worth, Investment Portfolio, Liquid Cash, and Physical Cash (favorable up). Cards are not links. **Export PNG** downloads `capital-trends-{first year}-{last year}-{currency}.png`.

### 6.7 Reports: Debts

Open it from **Reports tab → REPORTS → Debts**, after Capital (icon `Handshake`). Follows the [report page](#47-report-page) pattern: title `Debts Report` with refresh pill, Report Period bar with the warning of the debts without a rate, and three tabs (**Overview**, **Insights**, **History**). A tab without data shows one empty state, `"No data available for {year}"`. What is owed is of the last day of the period, in the currency of the header. The Lent parts (Owed to You, the Lent bar, the Lent rows of the spotlight, the Borrowed / Lent toggles) are shown only when a Lent debt is open some day of the period.

#### Tab 1: Overview

1. **KPI Strip**:
   - **You Owe**: the rest of the Borrowed debts, equal to Debts of Capital on that day, with what the year had to repay at the bottom: `{from before} from {year - 1} + {new} new`.
   - **Owed to You**: the rest of the Lent debts, with `Not in capital`, and the same line of the Lent debts.
   - **Debt Progress** (spans two columns): a bar per direction, `{Borrowed} Repaid {percent}` and `Left`, the percent of From before plus New, shown as it is also above 100% on an overpayment while the bar stays full; no footer.
2. **Open Debts**: subtitle `Open on {last day}`; sortable table of Name (with the dot of its direction), Direction, To Repay, Repaid, Rest, Progress, Deadline, Status (`Open`, `Overdue`), nearest Deadline first and none last. A row opens the debt on [Data → Debts](#524-debts) with its details; Back returns to the report. **Export CSV** downloads `debts-open-{year}.csv`.
3. **Closed Debts**: Name, Direction, Amount, To Repay, Repaid, Difference (red for a cost of Borrowed and for what was forgiven of Lent, green for the others), Kind (`Cost`, `Earned`, `Forgiven`), Difference %, Closed On, newest first; empty state `"No debts closed in {year}"`. A row opens the debt as on Open Debts. **Export CSV** downloads `debts-closed-{year}.csv`.

#### Tab 2: Insights

1. **Monthly Debts Timeline**: 12 bars of the rest at month end of one direction, toggle `Borrowed` (default) / `Lent`; the tooltip has Rest, New, and Repaid. Partial month at reduced opacity, future months blank. **Export PNG** downloads `debts-monthly-timeline-{direction}-{year}-{currency}.png`.
2. **Debt Cost Spotlight**: a table of `Closed Borrowed ({n})`, `Closed Lent ({n})`, `Open Borrowed ({n}), expected`, and `Open Lent ({n}), expected`, only those with a debt, with Amount, To Repay, Difference, Kind, and Of Amount. A row of open debts opens the list of its debts, the largest percent first. Hidden without a row. **Export CSV** downloads `debts-cost-{year}.csv`.

#### Tab 3: History

1. **Debts History**: a bar per year of the rest at its end with the selected year highlighted and the toggle `Borrowed` / `Lent`, and a table of Year, Owed at End, New, Repaid, Difference; the current year is of its period, marked `YTD`. **Export CSV** downloads `debts-history-{direction}-{first year}-{last year}.csv`.
2. **Trends**: grid of trend cards ([6](#6-report-pages)) for You Owe and Borrowed, and Owed to You and Lent with Lent debts (a drop is favorable). **Export PNG** downloads `debts-trends-{first year}-{last year}-{currency}.png`.

### 6.8 Comparison: Years

Open it from **Reports tab → COMPARISON → Year Comparison**. Follows the [comparison page](#48-comparison-page) pattern with three tabs: **Cash Flow** (default), **Capital**, and **Expenses**.

A year without records is compared as zero. Both dropdowns may show the same year; then every difference is zero. The page never shows an error for missing data: sections show zeros or their own empty states.

The comparison bar stands above the tabs, in one block with them as the period bar of a report page: `Report Period:` and the period of each year. Under it are the warnings of the tab in sight, so they change with the tab: for Cash Flow and for Capital a warning per year names the records without a rate, with a link to Currencies; Expenses has none. While the tab in sight has not answered yet, the bar keeps the two periods.

The sections stay out of sight until the first call of the page has answered, so the page appears in its final layout; a tab opened later does not hide them again.

Every column of a comparison table sorts its rows on a click of its header; the bold last row and the rows of the footer keep their place.

#### Cash Flow

- **Favorable direction**: a rise is favorable for Gross Income, Net Savings, Net Invested, and Liquid Cash; a rise is unfavorable for Taxes, Fees, and Expenses.
- **Indicators**: four cards for Gross Income, Expenses, Net Savings, and Net Invested, each with the difference, the change in percent, and `{value of Year A} → {value of Year B}`.
- **Cash Flow Comparison**: toggle `Amounts` (default) / `Shares`. `Amounts` draws a row per figure for Gross Income, Taxes, Fees, Expenses, and Net Invested on one scale, which starts at zero or at the least value below it and has a zero line when it crosses zero: a hollow dot at the value of Year A and an arrow from it to the value of Year B, in the color of the figure, with the value of Year B at the tip; the arrow is at least 24 px long, its tip at Year B, and equal values draw the dot alone. The difference with its percent is on the right, green for a favorable change and red for an unfavorable one; the tooltip of a row has the two values and the difference. `Shares` draws one stacked bar per year of Expenses, Taxes, Fees, Invested, and Liquid Cash, with the shares of a year in the tooltip. Subtitle: `Change from {A} to {B}` for `Amounts`, `Shares of gross income` for `Shares`. Export PNG `cash-flow-comparison-{mode}-{A}-vs-{B}-{currency}.png`.
- **Detailed Comparison Table**: Item, {Year A}, {Year B}, Difference, Change % (or Share Shift for `Shares`), with Net Savings in bold. Export CSV `cash-flow-comparison-{mode}-{A}-vs-{B}.csv`.

#### Capital

- **Favorable direction**: a rise is favorable for every figure of the capital. The capital of a year is that of the last day of its period, which for the current year is today.
- **Portfolio warnings**: under the comparison bar, one warning box with a line per year and kind: `{year}: Sold more than held: {tickers}` and `{year}: {n} stocks without a price: {tickers}`. Without such stocks there is no box.
- **Indicators**: Net Worth, Liquid Cash, Investment Portfolio, and Capital Runway. The runway of each year and its change are written in years and months as in the Capital report (`2.5 years → 3 years`, `+6 months`); a year without a runway reads `No expenses in the last 12 months`.
- **Capital Composition Comparison**: toggles `By Type` (default) / `By Currency` and `Amounts` (default) / `Shares`. `Amounts` draws the arrows of the Cash Flow tab, a row per row of the group. By type, Investments, Banks, and Cash have their colors of the Capital report. Subtitle: `Change from {A} to {B}, grouped by type` (or `grouped by currency`) for `Amounts`, `Shares of capital, grouped by type` (or `grouped by currency`) for `Shares`. Export PNG `capital-comparison-{group}-{view}-{A}-vs-{B}-{currency}.png`.
- **Capital Comparison Table**: Component, {Year A}, {Year B}, Difference, Change %. By type, the footer has Taxes Due, a negative amount in red without a difference, then Debts the same way only while either year owes, above a bold Net Worth; Debts is no bar and no share of the composition; by currency, a row per currency and a bold Net Worth. Export CSV `capital-comparison-{group}-{A}-vs-{B}.csv`.

#### Expenses

- **Favorable direction**: a rise is unfavorable for every figure of the expenses.
- **Indicators**: Expenses, Mandatory, Regular, and Subscriptions.
- **Biggest Movers** / **Expense Share Shift**: toggle `Amounts` (default) / `Shares`. `Amounts` draws the arrows of the Cash Flow tab for the 10 categories with the largest change, largest first: a row per category with an arrow from Year A to Year B in the color of the category and the difference with its percent, green for a drop and red for a rise; the tooltip of a row has the two values and the difference. `Shares` titles the section `Expense Share Shift` and draws stacked bars of the share shift list. Subtitle: `Top 10 categories by change` for `Amounts`, `Shares of all expenses` for `Shares`. Export PNG `expenses-comparison-{mode}-{A}-vs-{B}-{currency}.png`.
- **Expense Comparison Table**: Category, {Year A}, {Year B}, Difference, Change % (or Share Shift), by the size of the change, largest first, with a bold Total row in the amount modes. Export CSV `expenses-comparison-{mode}-{A}-vs-{B}.csv`.

---

## 7. Libraries Behind the UI

These libraries shape what the user sees and interacts with:

| Library                 | What it provides to the user                                                                                      |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Electron                | The desktop app window (macOS, Windows, Linux)                                                                    |
| React                   | The interactive interface                                                                                         |
| Tailwind CSS            | The visual style and the color palette ([1.1](#11-color-palette))                                                 |
| Lucide (lucide-react)   | All icons                                                                                                         |
| Radix UI                | Dropdowns, checkboxes, toggle groups, tabs, tooltips, dialogs: keyboard, focus, positioning, and closing with Esc |
| TanStack Table          | Data tables with sorting, search, column visibility, and row selection                                            |
| Recharts                | Donut, line, and bar charts in reports                                                                            |
| html-to-image           | "Export PNG" for charts                                                                                           |
| PapaParse               | Reading uploaded CSV files                                                                                        |
| Day.js                  | Recognizing dates in imported files                                                                               |
| pluralize               | Singular and plural nouns in texts with counts ([1.5](#15-texts-and-plurals))                                     |
| Zustand                 | Keeping the year and currency settings the same across pages                                                      |
| SQLite (better-sqlite3) | Local storage: the app works offline and all data stays on the computer                                           |

---

## 8. Roadmap

Each release is one branch and one pull request. Each item is one commit in it, with its own design and plan. Releases not done yet are independent of each other and ship in any order; a release gets its version when it ships. Backend for the Interface changed the backend so that it provides everything the interface in this document needs; the other releases build the interface on top of it.

### Done

#### Backend for the Interface

- [x] **IPC bridge.** Typed API in the preload script that exposes the services (categories, expenses, currencies, rates, expense reports) to the renderer and returns their `Result` values unchanged. A main-to-renderer event channel tells the interface when data changed in the background (conversions, rate downloads) so it can reload.
- [x] **Year list and report periods.** One backend call that returns every year from the earliest to the latest record date across all convertible tables, including years without records, oldest first, each with its period: the calendar year from the 1st of the month of the earliest record in any convertible table to today, so a past year counts to December 31 and monthly averages of the current year use its whole months; an empty list when there is no data ([3.4](#34-year-filter)). Reports cover the periods the interface sends, usually those of the year list. Expense history and history by category take a first and a last year and return one point for every year between them, with zero amounts for years without expenses ([Expense History](#tab-3-history)).
- [x] **Totals on data pages.** The list of a converted table also returns, for all matching records, the sum of converted amounts in the chosen currency and the number of records that could not be converted ([Total](#total), [Unconverted Amounts](#unconverted-amounts)).
- [x] **Expense filters and search.** Months filter (one month of the selected year, sent as a date range); list of the original currencies of every expense; search by date, original amount as stored, and description.
- [x] **Alphanumeric sort.** Text the user types (expense descriptions, category names) sorts in alphanumeric order ignoring case, Cyrillic included, numbers by value; sorting by category orders expenses by category id, not by the category name; an unknown sort column is an error that lists the sortable columns.
- [x] **Zero amounts.** Amounts accept zero: "Amount must be a valid non-negative decimal number" ([5.1](#51-expenses)).
- [x] **Import duplicates file.** The import result also returns the skipped duplicate rows as a CSV-shaped table, like the error table ([Result](#result)).
- [x] **Currency rules.** The last default currency cannot be removed from the defaults ([5.3](#53-currencies)).
- [x] **Cross rates.** When neither an exact nor a nearest-date rate of a pair is stored, the rate is computed through another default currency, in default order: the first currency with a stored rate (exact or nearest) for both steps is used, for example UAH → USD → CZK. Such amounts are marked as converted through a cross rate, and the direct rate is still downloaded in the background.
- [x] **Currency sync status.** Per-currency status Synced / Not up to date / Missing rates for default currencies and for non-default currencies with convertible records; empty for the others. Sync rates also downloads conversions of those non-default currencies into every default currency. Adding a default currency downloads its rate history in the background. The status reports which currencies are syncing and which default currencies have no stored rate to any other default currency yet; the event channel announces when a sync starts and ends ([Sync Indicator](#sync-indicator), [Sync Status of a Currency](#sync-status-of-a-currency), [Sync Rates](#sync-rates)).
- [x] **Report data for charts.** Summary and comparison rows carry the category color. Comparison rows are ordered by the absolute change, largest first. A change from zero to a non-zero amount is +100%. The summary also returns the donut slices: the top 9 categories and "Other" when there are more than 10 ([6.1](#61-reports-expenses), [6.8](#68-comparison-years)).

#### Application Shell

- [x] **Design tokens and fonts.** Tailwind with the palette as role-ready tokens ([1.1](#11-color-palette)), text styles, bundled Inter and JetBrains Mono, Lucide icons, value formatters ([1.4](#14-value-formats)) and plurals ([1.5](#15-texts-and-plurals)); component tests in Vitest browser mode with a fake `window.api`.
- [x] **Base components.** Buttons, row icon button, single- and multi-select dropdowns, checkbox, toggle button group, tooltip, empty state, spinner, message boxes ([2](#2-components)).
- [x] **Dialog frame and keyboard.** Shared dialog frame with Enter / Esc / Tab behavior ([2.3](#23-dialog-frame), [2.4](#24-keyboard)).
- [x] **Window, header, and sidebar.** Layout, sidebar toggle, Data and Reports tabs, menu; opens on Data → Expenses ([3.1](#31-application-window)–[3.3](#33-sidebar)).
- [x] **Year and currency selection.** Shared state for the year and currency, year filter rules between page types, currency selector from the default currencies with disabled currencies that have no rates yet, sync indicator ([3.2](#32-header), [3.4](#34-year-filter)).
- [x] **Form fields.** Text field, text area, date, amount, and color fields with a label, `*`, and an error text; the same for dropdowns; form rows and spacing; shown in the gallery and in the sample dialog ([2.5](#25-form-fields), [4.2](#42-add--edit-dialog)).
- [x] **Table components.** Data table with sort headers, row selection, edit column, column widths, empty state, and loading; pagination; shown in the gallery with sample data, with 0, 1, and 5 rows, loading, and horizontal scroll ([Table Layout](#table-layout), [Empty State](#empty-state), [Loading](#loading), [Sorting](#sorting), [Row Selection](#row-selection), [Editing a Row](#editing-a-row), [Pagination](#pagination)).
- [x] **Toolbar and filter panel components.** Toolbar with the Filters button and its changed dot, Columns dropdown, search field with clear, and the page's own controls; filter panel with filter groups and Reset; selection bar with the count, Clear selection, Update, and Delete in place of the toolbar; text link and 34px toolbar buttons; shown in the gallery with the sample table, and without filters and selection ([Toolbar](#toolbar), [Selection Bar](#selection-bar), [Filter Panel](#filter-panel)).

#### Categories

Each item brings the shared part of every data page and its Categories part, so Categories works after each item.

- [x] **Commissions type.** The third category type is stored as `commissions`, as the interface names it ([5.2](#52-categories)).
- [x] **Data page.** Connects the table, toolbar, and filter panel to the backend: sorting, row selection across pages, pagination, Columns dropdown, search, filters with Reset, selection bar with Clear selection, load error, state reset on leaving the page ([4.1](#41-data-page)). Opens Data → Categories with its columns, default sort, and filters ([5.2](#52-categories)).
- [x] **Add / Edit, Bulk Update, and Deletion dialogs.** Add, Edit, Update, and Delete buttons; backend validation, saving state, save errors, Confirm Deletion and Cannot Delete; after a bulk update or a delete, the selection is cleared ([4.2](#42-add--edit-dialog)–[4.4](#44-deletion)). Categories: dialog fields, bulk fields, delete message ([5.2](#52-categories)).
- [x] **CSV export.** Matching records in sort order, displayed columns, file names ([4.6](#46-csv-export)). Categories: its file name ([5.2](#52-categories)).
- [x] **CSV import wizard.** Upload, Map with separator and encoding detection, Confirm, Result with duplicate and error downloads ([4.5](#45-csv-import-wizard)). Categories: import fields ([5.2](#52-categories)).

#### Data Changed Notice

- [x] **Refresh pill.** When exchange rates change, the open page keeps its numbers and shows the pill "Exchange rates were updated" with Refresh; the pill goes away when the page loads its data again. Data pages use it; report and comparison pages use it when they are built ([2](#2-components), [4.9](#49-exchange-rates-updated)).

#### Unknown Category

- [x] **Unknown category.** A hidden built-in category Unknown (`#d1d5db`) takes imported expenses without a category; it is not on the Categories page, cannot be changed or deleted, and its name is taken. The expense Category field lists every category, then Unknown (`categories.choices()`). Reports show Unknown only when its amount is not 0. The donut "Other" slice becomes `#8b929c` ([1.1](#11-color-palette), [5.1](#51-expenses), [5.2](#52-categories)).

#### Expenses

- [x] **Total block.** Total, scope line, and the unconverted amounts warning ([Total](#total), [Unconverted Amounts](#unconverted-amounts)).
- [x] **Data page context.** Data pages that depend on the header's year and currency: the year range and currency in every request and in bulk actions and export, the total block, lists loaded for filters and fields, fields that set other fields, import headers under other names, the export file name with the year; after a write, the year list is refreshed ([3.4](#34-year-filter), [4.1](#41-data-page), [4.5](#45-csv-import-wizard), [4.6](#46-csv-export)).
- [x] **Expenses page.** Columns, filters, Add / Edit with category flags copied into the checkboxes, description up to 500 characters (checked by the backend too), bulk fields, import fields ([5.1](#51-expenses)).
- [x] **Original amounts toggle.** The amounts toggle in the header, kept between pages; Amount and Currency of converted data pages show converted or original amounts, sort and export by them; Converted / Original headers in exported files ([3.2](#32-header), [4.1](#41-data-page), [4.6](#46-csv-export), [5.1](#51-expenses)).

#### Currencies

- [x] **Currencies page.** Fixed row order, bookmark and order buttons, Add to Default Currencies dialog, header list updates ([Currency Table](#currency-table), [Default Currencies](#default-currencies)).
- [x] **Sync status and Sync rates.** Status icons with tooltips, Sync rates button, turning icons while syncing ([Sync Status of a Currency](#sync-status-of-a-currency), [Sync Rates](#sync-rates)).

#### Expense Reports

- [x] **Chart components.** Donut chart with legend and the total in the center, line chart with legend toggle buttons, chart tooltip, compact amounts; shown in the gallery ([4.7](#47-report-page), [6.1](#61-reports-expenses)).
- [x] **Report page pattern.** Report page with its title and sections; sections with title, export button, loading, empty, and error states; the Refresh pill after rates are updated in the background; shown in the gallery ([4.7](#47-report-page)).
- [x] **Report export.** Export PNG for charts and Export CSV for report tables, with the Total row; file names of each section; an exported PNG tells the currency and the year ([4.7](#47-report-page), [6.1](#61-reports-expenses)).
- [x] **Expenses report.** Donut chart, Expense Summary and Expense Monthly tables with a Total row and a sticky first column, Expense History with legend toggles ([4.7](#47-report-page), [6.1](#61-reports-expenses)).

#### Record Pages

- [x] **Record tables and catalogs.** Tables of incomes, income categories, balances, dividends, taxes, and commissions; the countries and brokers catalogs; expense categories lose their type ([5.2](#52-categories)).
- [x] **Shared record backend.** Fields, duplicate counting, and option lists of every record table; catalog codes and stock tickers; income categories with their built-in Unknown.
- [x] **Shared record page.** Columns, filters, fields, and import fields every record page shares; Expenses built on them; the total block counts balances; the Income Categories menu item ([3.3](#33-sidebar), [Total](#total), [Record Pages](#record-pages)).
- [x] **Income Categories page** ([5.6](#56-income-categories)).
- [x] **Incomes page** ([5.5](#55-incomes)).
- [x] **Dividends page** ([5.8](#58-dividends)).
- [x] **Taxes page** ([5.9](#59-taxes)).
- [x] **Commissions page** ([5.10](#510-commissions)).
- [x] **Balances page** ([5.7](#57-balance-check)).
- [x] **Text field with suggestions.** Balance names and dividend stocks offer the stored values ([2](#2-components), [5.7](#57-balance-check), [5.8](#58-dividends)).
- [x] **Delete in a row.** A Delete button after Edit in every row, with Confirm Deletion naming the record ([Table Layout](#table-layout), [4.4](#44-deletion)).
- [x] **Category colors.** New and imported categories get a color of their own, with a dice to pick another; Category badges of Expenses and Incomes show it ([Category Colors](#category-colors)).

### Planned

#### Rates

- [x] **Rates page.** Columns with the rate format and Source, From and To filters with search over the currencies with stored rates, Source filter, search by date and codes, Add / Edit with From and To in one row, Delete without bulk update, import with Base / Quote aliases, export with the source named, refresh pill ([1.4](#14-value-formats), [5.4](#54-rates)).

#### Expense Reports Rework

- [x] **Backend report extensions.** Extend `summary`, `history`, and `categoryHistory` (counts, 4-quadrant matrix, unconverted & rate-match stats, YoY & annualized run-rate, `other_categories`, category colors/growth) and add `monthlyTimeline`, `currencyMix`, and `topExpenses` ([reports.md](reports.md)).
- [x] **Tabbed Expenses report & deep-linking.** Top Report Period bar, unconverted warning notice, three tabs (`Overview`, `Insights`, `History`), unified sortable breakdown table with category drill-down, stacked timeline & history charts, 2x2 flexibility matrix, currency mix, top expenses, category history small multiples, gallery entries, and deep-links into filtered `Data → Expenses` ([4.7](#47-report-page), [6.1](#61-reports-expenses)).

#### Incomes Report

- [x] **Incomes report page.** Renamed report menu item to Incomes, three tabs (`Overview`, `Insights`, `History`), KPI strip with favorable-up YoY and Active/Passive + Net/Tax structure, category donut/ranked bars, unified breakdown table with drill-down (12 months, tax source, top 5 records), monthly timeline, Passive Income Spotlight, currency mix, largest incomes, multi-year history and Trends sparklines, unified `ReportLink` deep-linking with one-step Back to Data → Incomes and Data → Dividends ([4.7](#47-report-page), [6.2](#62-reports-incomes)).

#### Year Comparison

- [x] **Comparison page pattern.** Two-year selection, favorable and unfavorable change colors and arrows, comparison bar, and share shift ([4.8](#48-comparison-page)).
- [x] **Year Comparison page.** Cash Flow, Capital, and Expenses tabs with indicator cards, year-to-year arrow and share shift charts, detailed comparison tables, and PNG/CSV export ([6.8](#68-comparison-years)).
