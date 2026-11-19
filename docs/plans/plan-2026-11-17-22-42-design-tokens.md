# Plan: Design tokens and fonts

Status: Approved (2026-11-17)

## Reference

[design-2026-11-17-22-42-design-tokens.md](../design/design-2026-11-17-22-42-design-tokens.md)

## Behaviors to test

Component tests (`tests/component/`, browser mode):

1. a component rendered in the browser shows its text (`smoke.test.tsx`; tracer: browser project, Playwright, `vitest-browser-react`).
2. `bg-surface`, `text-text`, `border-border`, and `bg-danger-bg` resolve to the light-theme colors of their roles (`tokens.test.tsx`).
3. `font-title` gives Inter 20px semibold, and `font-numeric` JetBrains Mono 14px with tabular figures (`tokens.test.tsx`).
4. the bundled Inter and JetBrains Mono are loaded, not a fallback font (`tokens.test.tsx`, `document.fonts.check`).
5. `body` uses Inter, the `text` color, and the `surface` background (`tokens.test.tsx`).

Fake API (`tests/component/fake-api.test.tsx`):

6. a stubbed method returns its stubbed result.
7. calling a method that is not stubbed throws `window.api.<service>.<method> is not stubbed`.
8. `emitDataChanged` and `emitSyncChanged` call the registered listeners, and not the ones that unsubscribed.

Value formats (`tests/unit/renderer/format.test.ts`):

9. `formatAmount` shows two decimals with thousands separators: `1234.5` → `1,234.50`, `0` → `0.00`.
10. `formatAmount` rounds to two decimals and shows a negative value with ASCII minus: `-1234.567` → `-1,234.57`.
11. `formatAmount` shows a value that rounds to zero without a sign: `-0.004` → `0.00`.
12. `formatPercent` shows one decimal and `%`: `12.345` → `12.3%`, `100` → `100.0%`, `-0.04` → `0.0%`.
13. `formatDate` shows a stored date in the `displayFormats.date` pattern: `2026-11-17` → `2026-11-17`.

Plurals (`tests/unit/renderer/texts.test.ts`):

14. `countOf` makes the noun agree with the count: `1 record`, `0 records`, `2 categories`, `1 category`.
15. `countOf` groups the digits of the count: `1,234 records`.

## Also in this commit

- Tailwind v4 with `@tailwindcss/vite`; `src/index.css` rewritten (fonts, roles, text styles, base); `color-scheme: light`.
- Fonts moved to `src/assets/fonts` (variable TTF and `OFL.txt` only); root `assets/fonts` removed.
- `lucide-react` added; `src/lib/chart-colors.ts` with the fallback palette and fixed series colors.
- `src/App.tsx` reduced to the app title; `src/App.css` removed.
- `vitest.config.ts` with `unit` and `component` projects; `vitest` raised to the version `@vitest/browser-playwright` requires.
- `src/README.md` with the renderer structure and rules.
- Docs: in `docs/design/user-interface.md` the color names become roles throughout and the renaming paragraphs are removed; the roadmap item checked.

## Out of scope

- Dark theme and how it is switched on.
- Components that use the tokens (buttons, dialogs, header): later items of Release 2.
- What an unconverted (`null`) amount shows: Release 4.
- Sign and arrows of comparison changes: Release 7.
