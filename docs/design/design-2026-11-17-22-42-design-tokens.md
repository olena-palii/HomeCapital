# Design: Design tokens and fonts

Status: Approved (2026-11-17)

## Problem

Every screen of the interface uses the colors, text styles, fonts, icons, value formats, and plurals of [user-interface.md 1](user-interface.md#1-foundations). The renderer still has the Vite template styles, no Tailwind, no bundled fonts, and no way to test components without the main process.

## Public interface

### Color roles (`src/index.css`, `@theme`)

Components use only role classes (`bg-surface`, `text-text-muted`, `border-danger-border`). The light theme gives each role the hex value of [1.1](user-interface.md#11-color-palette); a dark theme later redefines the same variables. The hex values are those of the Tailwind v3 palette: Tailwind v4 defines its palette in `oklch` with different accents, so roles do not refer to `--color-red-600` and the like.

```css
@theme {
  --color-surface: #ffffff;
  --color-danger-bg: #fef2f2;
  /* ... */
}
```

Neutrals:

| Role           | Value           | Former name |
| -------------- | --------------- | ----------- |
| surface        | `#ffffff`       | White       |
| surface-muted  | `#f9fafb`       | Snow gray   |
| surface-subtle | `#f3f4f6`       | Light gray  |
| border         | `#e5e7eb`       | Line gray   |
| border-strong  | `#d1d5db`       | Silver      |
| text-faint     | `#9ca3af`       | Mid gray    |
| text-muted     | `#6b7280`       | Gray        |
| text-secondary | `#4b5563`       | Slate       |
| text           | `#374151`       | Charcoal    |
| primary-hover  | `#374151`       | Charcoal    |
| primary        | `#1f2937`       | Dark gray   |
| heading        | `#111827`       | Ink         |
| on-primary     | `#ffffff`       | White       |
| overlay        | `#000000 / 50%` | Overlay     |

Accent families share one suffix scale, named after the Tailwind shade of the 1.1 hex value; a family defines only the shades the interface uses:

| Suffix    | Shade | accent (blue) | danger (red) | success (green) | warning (amber) |
| --------- | ----- | ------------- | ------------ | --------------- | --------------- |
| `-bg`     | 50    |               | yes          | yes             | yes             |
| `-soft`   | 100   |               | yes          |                 |                 |
| `-border` | 200   |               | yes          | yes             | yes             |
| `-light`  | 500   |               | yes          | yes             |                 |
| (none)    | 600   | yes           | yes          | yes             | yes             |
| `-strong` | 700   | yes           | yes          | yes             |                 |
| `-text`   | 800   |               | yes          | yes             | yes             |
| `-title`  | 900   |               | yes          | yes             |                 |

`color-scheme: light` until the dark theme exists, so native controls stay light on a dark system.

### Chart colors (`src/lib/chart-colors.ts`)

```ts
export const chartFallbackPalette: readonly string[]; // 9 colors of 1.1, in order
export const chartSeriesColors: { other; total; mandatory; regular; yearA; yearB }; // fixed series of 1.1
```

Hex values, passed to Recharts. Category colors are not here: they come from the backend.

### Fonts (`src/assets/fonts`, `src/index.css`)

`Inter-VariableFont_opsz,wght.ttf` and `JetBrainsMono-VariableFont_wght.ttf`, each with its `OFL.txt`, loaded by `@font-face` with `font-display: block`. Theme fonts: `--font-sans: 'Inter', system-ui, -apple-system, sans-serif`; `--font-mono: 'JetBrains Mono', monospace`. No italics.

### Text styles (`src/index.css`, `@utility`)

`font-display`, `font-title`, `font-heading`, `font-subheading`, `font-label`, `font-body`, `font-caption`, `font-overline`, `font-numeric`: one class per style of [1.2](user-interface.md#12-typography), made of the Tailwind classes listed there. No color. No theme font family may use these names.

```tsx
<h2 className="font-title text-heading">Expenses</h2>
<td className="font-numeric text-right">1,234.50</td>
```

`body` gets `font-sans font-body text-text bg-surface antialiased` in `@layer base`.

### Icons

`lucide-react`, one import per icon, sized with `size-3` / `size-4` / `size-5` / `size-6` / `size-10` / `size-12` ([1.3 Icon Sizes](user-interface.md#icon-sizes)).

### Value formats (`src/lib/display-formats.ts`, `src/lib/format.ts`)

```ts
export const displayFormats = {
  date: 'YYYY-MM-DD', // Day.js pattern
  decimalSeparator: '.',
  groupSeparator: ',',
  amountDecimals: 2,
  percentDecimals: 1,
} as const;

formatAmount(1234.5); // '1,234.50'
formatAmount(-1234.5); // '-1,234.50'
formatAmount(-0.004); // '0.00'
formatPercent(12.345); // '12.3%'
formatPercent(-0.04); // '0.0%'
formatDate('2026-11-17'); // '2026-11-17'
```

- `displayFormats` is the only place where display formats are set; components format values only through these functions.
- Minus is ASCII `-`; a value that rounds to zero has no sign; no `+`.
- Arguments are `number` (percent as 0–100, as the backend returns it) and a stored `YYYY-MM-DD` date; `null` is not accepted.

### Plurals (`src/lib/texts.ts`)

```ts
countOf(1, 'record'); // '1 record'
countOf(2, 'category'); // '2 categories'
countOf(1234, 'record'); // '1,234 records'
```

The noun agrees with the count through `pluralize`; the count is formatted by `formatNumber(count, 0)` of `format.ts`, with the separators of `displayFormats`.

### Fake API for component tests (`tests/component/fake-api.ts`)

```ts
type FakeApi = { emitDataChanged(): void; emitSyncChanged(): void };
function installFakeApi(stubs: DeepPartial<Omit<Api, 'onDataChanged' | 'onSyncChanged'>>): FakeApi;
```

- Sets `window.api`. Stubbed methods run as given; calling any other method throws `window.api.<service>.<method> is not stubbed`.
- `onDataChanged` / `onSyncChanged` register listeners; `emitDataChanged` / `emitSyncChanged` call them; the returned function unsubscribes.
- Stubs are typed by `Api` from `@ipc/contract`, so they return what the real method returns, in a promise: a `Result` where the service returns one.

## Data model

No changes.

## Module shape

- `src/index.css`: Tailwind import, `@font-face`, `@theme` (roles, fonts), `@utility` text styles, `@layer base`.
- `src/assets/fonts/Inter/`, `src/assets/fonts/JetBrainsMono/`: the two variable fonts and their licenses. The root `assets/fonts` folder is removed.
- `src/lib/`: `display-formats.ts`, `format.ts`, `texts.ts`, `chart-colors.ts`.
- `src/App.tsx`: only the app title in `font-title text-heading` until the shell is built. `src/App.css` is removed.
- `src/README.md` (new): renderer structure and rules.
- `vite.config.ts`: `@tailwindcss/vite` plugin.
- `vitest.config.ts`: two projects. `unit` (node, `tests/unit/**/*.test.ts`, renderer pure functions in `tests/unit/renderer/`) and `component` (browser mode, Playwright Chromium headless, `tests/component/**/*.test.tsx`, rendered with `vitest-browser-react`). `npm test` runs both.
- New dependencies: `tailwindcss`, `@tailwindcss/vite`, `lucide-react`; dev: `@vitest/browser-playwright`, `vitest-browser-react`. `vitest` moves to the version `@vitest/browser-playwright` requires.

## Boundaries

- [electron/README.md](../../electron/README.md): the renderer reaches the main process only through `window.api` and imports only types from `@ipc` and `@services`; `fake-api.ts` follows the same rule.
- New rules in `src/README.md`: colors only through role classes (no palette classes such as `bg-gray-50`, no hex in components; chart hex only in `chart-colors.ts`); text styles only through the `font-*` utilities; values shown to the user only through `src/lib/format.ts` and `countOf`.
- Docs: in [user-interface.md](user-interface.md) the color names of 1.1 become the roles above, everywhere in the document, and the paragraphs about future renaming are removed; the roadmap item is checked.
