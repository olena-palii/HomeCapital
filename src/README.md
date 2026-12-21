# Renderer

The interface of the app: React, styled with Tailwind CSS. What it shows is described in [docs/user-interface.md](../docs/user-interface.md).

## Structure

```
src/
  main.tsx               # entry: mounts App, imports styles/index.css
  benign-errors.ts       # browser errors that mean nothing is wrong (ResizeObserver loop): kept out of the console and the log
  App.tsx                # root component: the open page, the menu tab, whether the sidebar is shown
  assets/fonts/          # Inter and JetBrains Mono (variable TTF) with their licenses
  components/            # know nothing about the app; every one is in the gallery
    base/                # general controls of user-interface.md 2: buttons, text link, refresh pill, dropdowns, form fields and their layout, search field, checkbox, toggles, tabs, menu item, tooltip, messages, dialog frame and alert dialog, sync badge, total card, the progress bar, the open row of a table with its details
    data/                # parts of data pages (user-interface.md 4.1-4.6), built from base: data table, pagination, toolbar with filter panel and selection bar, record dialogs (Add / Edit, Bulk Update, Confirm Deletion, Cannot Delete, Resync), details panel, the Fees and For sections and the choosers of fees and of records, the statement wizard and the format editor (import/: a page gives the wizard its fields, some set by hand only, dates of Preview, and more lines and downloads of the result)
    reports/             # parts of report pages (user-interface.md 4.7-4.8, 6), built from base
    settings/            # the Settings dialog (user-interface.md 3.5), built from base; the gallery shows it from its own header; offers.ts keeps Offer a rule after New record on the computer; BackupsPage.tsx is the page Backups, drawn from props: the header loads and changes the schedule (layout/useBackupSettings.ts); UpdatesGroup.tsx is the group Updates of General, drawn from props: the header loads and follows the state of the updates (layout/useUpdates.ts), and App shows the toast of a ready update; ClaudeMcpPage.tsx is the page Claude MCP, drawn from props: the header loads and changes the switches and copies the config (layout/useClaudeMcpSettings.ts); BankConnectionsPage.tsx is the page Bank connections with its dialogs ConnectBankDialog.tsx, BankAccountsDialog.tsx, and BankTokenDialog.tsx, drawn from props: the header loads the connections and makes their calls (layout/useBankConnections.ts), bank-texts.ts words their states, and bank-mapping.ts holds the rows of the account mapping
  layout/                # the frame of the app (user-interface.md 3): header, sidebar, working area, placeholder, menu, year and currency selection, sync indicator, and DemoBar.tsx, the bar of the demo above the working area, which cannot be closed
  pages/                 # what the working area shows: one <Name>Page.tsx per menu item with what only pages use (IncomeCategoryTaxesDialog.tsx, stocks.ts), and folders of what pages share
    shared/              # what every folder of pages/ may use; imports nothing else of pages/
      VersionsButton.tsx   # Versions of Statement Formats and Classification Rules (user-interface.md 4.10): loads the versions, restores, downloads, and deletes through window.api; the page shows what a restore skipped
      PageTitle.tsx        # the page title row (user-interface.md 4.1): keeps the height of the header buttons with or without actions
      useDataChanged.ts    # whether rates written since the page loaded changed its converted amounts (user-interface.md 4.9); every page that shows them uses it
      currency-choices.ts  # every currency with its name, default ones first: the fields that pick any currency
      SyncButtons.tsx      # Sync rates and Sync prices (user-interface.md 5.3, 5.4)
      options.ts           # option helpers of filters and fields
      pill.ts              # the look of a value worked out of others in a form: the rate of a transfer, the price of a trade
      operations.ts        # the operations of a trade on Investments and Crypto Investments, the price of a trade as typed, and a number as typed
      debts.tsx            # a debt as pages show it, drawn from props alone: its direction, status badge, progress, and the warning of no opening; debt-views.ts names them
      AmountRangeFilter.tsx # the control of an amount filter; amount-range.ts the bounds the backend takes of it
      CurrencyFilter.tsx   # the control of a currency filter: a toggle group while the currencies fit in a row, a dropdown past that
      currencyControl.tsx  # a currency set by hand in an import: a dropdown of every currency (CurrencyValueSelect.tsx)
      CategoryIconCell.tsx # the icon of a category in a table cell; category-icons.ts every category icon with its name and groups, as the Icon field offers them
      shown-number.ts      # the number an account is shown by
    accounts/            # accounts and institutions as other pages show and pick them: labels, options, filters, parts in a file
      StartBalancesField.tsx # the block Start Balances of the account dialog (user-interface.md 5.12); start-balances.ts holds its rows and what the backend takes of them
      recordAccount.tsx    # the optional account of a record on Expenses, Incomes, Taxes, Commissions, and Dividends: its field, column, filters, and parts in an exported file; a page places them
    fees/                # the links of fees and records
      RecordFees.tsx       # the fees of a record in its details panel (user-interface.md 4.1, Fees): loads them, links the chosen ones, and unlinks one; fees.tsx wires it into a page of records
      feeRecord.tsx        # the status badge, the For column, and the Link Status filter of Commissions and Taxes; FeeFor.tsx is the For section of their details panel with its chooser, UnlinkDialog.tsx the confirmation of unlinking a fee and a record, feeTypes.ts the names of fees and of records
    balances/            # the parts of Balance Check (user-interface.md 5.7), drawn from props alone: columns.tsx the table, BalanceCheckDetailsPanel.tsx with CoverageSection.tsx and WrittenBalancesSection.tsx, AddWrittenBalanceDialog.tsx; CoverageGapMark.tsx the warning on Accounts (5.12)
    refunds/
      RefundLinks.tsx      # the links of a refund in the details panel (user-interface.md 4.1, Refunds): the record it gives back with its chooser, and the refunds of a record; records.tsx wires it into every page with refunds
    rules/               # the form of a rule (RuleForm.tsx, rule-form.ts), drawn from props alone, and its save that asks before it approves transactions on Pending (useRuleSave.ts), which Classification Rules and Make a rule share; RuleFromRecordDialog.tsx makes a rule of a transaction (user-interface.md 5.22), its step 1 drawn from props alone in RuleFromRecordConditions.tsx
    transfers/           # the dialog of a transfer, the dialog and the cards of its other side, and the values they hold
    transactions/        # what Transactions, Reconciliation, and the pages of records share about records made of transactions: Linked Records of a transaction, the section Transaction of a record, the Add, Edit, and Split dialog of a linked record from the config of its page, the dialogs of a debt record (debt-records.tsx), Split in the details of a record, the confirmation of Undo approval (UndoApprovalDialog.tsx), the History of a transaction (history.ts), and the targets of their links
    data/                # the shared data page (user-interface.md 4.1): useDataPage holds its state and loads it, DataPage lays it out; a page passes its description; records.tsx builds a record page (Expenses, Incomes, ...) from what it adds to the shared columns, filters, and fields; locked.tsx disables the values of a record that follow its transaction, under the notice of locked fields
    reports/             # the shared report page (user-interface.md 4.7): useReport loads the calls of a report page and says when background rate changes made them stale; useYearReport does it for a page of one year: it reads the year list once per load (reportYears gives the ranges) and keeps the currency of every answer; ReportFrame lays out the title, the period bar, the tabs, and the empty state of a tab; useRowDrilldown holds the expanded row of a breakdown table; useReportExport saves a section as PNG or CSV; report-helpers maps report data to the props of charts and of the period bar; the columns of report tables
  csv/                   # reading CSV files for the statement wizard and the format editor: decoding, separator, encoding, and header row detection, unique headers, column mapping, row filters, the sign of the amount, and reading a file by a statement format
  format/
    configs.ts           # how dates, amounts, and percentages are shown: the only place to change it
    formatters.ts        # formatAmount, formatPercent, formatDate, countOf
  styles/
    index.css            # Tailwind, bundled fonts, color roles of Snow and Night, text styles, base styles
    themes.css           # color roles of the other themes, on top of Snow or Night
    chart-palettes.css   # chart colors other than Vivid, chosen for the light and for the dark theme
    theme.ts             # the themes, the chart colors, the appearance the app starts in, showing and keeping it
    useAppearance.ts     # the appearance shown and its change, for the header of the app and of the gallery
    classes.ts           # classes, focusRing
    popups.ts            # popupSpacing: placement of dropdown lists and tooltips
    chart-colors.ts      # fallback palette and fixed series colors for charts
  gallery/               # every component in every state, with sidebar navigation, hash links, a width switcher, the theme and the chart colors, and the settings (`npm run gallery`, not part of the app)
```

A folder of the tree that does not exist yet is created with its first file.

## Rules

- The main process is reached only through `window.api` (see [electron/README.md](../electron/README.md)); only types are imported from `@ipc` and `@services`.
- `components/` knows nothing about the app: no `window.api`, no app state, no types of the main process, only props. `components/data` and `components/reports` are built from `components/base`. Radix UI is imported only in `components/base`. TanStack Table is imported only in `components/data`, Recharts only in `components/reports`, html-to-image only in `pages/reports`.
- `csv/` holds pure functions: no React, no `window.api`, no app state; `components/data/import` reads files with it, and the main process reads a statement file for Claude with it too (`@csv`, see [electron/README.md](../electron/README.md)).
- `csv/`, `format/`, and `styles/` import nothing else of the renderer and nothing of the main process.
- `components/data` and `components/reports` never import each other; what both need is in `components/base`.
- `layout/` and `pages/` know the app (the menu, the open page, `window.api`) and take their controls from `components/`. `layout/` never imports `pages/`, and neither imports `gallery/` or `App`.
- `npm run lint` checks the import rules of this section (the boundary zones in `eslint.config.js`). For the gallery it checks which folder of `pages/` is imported, not whether a component is drawn from its props alone.
- Imports inside `pages/` go one way: a page imports the folders, never the other way. `shared/` imports no other folder; `accounts/`, `fees/`, and `reports/` import only `shared/`; `refunds/` and `rules/` also `fees/`; `transfers/` and `balances/` also `accounts/`; `data/` imports `shared/`, `accounts/`, and `refunds/`; `transactions/` imports `shared/`, `accounts/`, and `data/`.
- Colors only through role classes from `styles/index.css` (`bg-surface`, `text-text-muted`, `border-border-strong`). No Tailwind palette classes (`bg-gray-50`) and no hex values in components; chart colors only from `styles/chart-colors.ts`, category colors as the backend returns them.
- Text styles only through the `font-*` utilities (`font-title`, `font-body`, `font-numeric`, ...). A text style has no color; set it next to the style. No theme font family is named after a text style.
- Values shown to the user only through `format/formatters.ts`; components never format numbers or dates themselves.
- Icons from `lucide-react`, sized with `size-*` classes.
- A `className` prop of a component in `components/` is for layout only (margins, width), never colors or text styles.
- Form fields have no outer margins: a form is laid out with `FormStack` and `FormRow`, and pages do not set the spacing between fields.
- A new component in `components/`, or a new state of one, is added to the gallery in the same commit, so `npm run gallery` always shows every control for a review of the look.
- The gallery also shows a dialog or a card of `pages/` that is drawn from its props alone, such as the dialog and the cards of a transfer, the start balances of an account, and the form of a rule; it imports nothing else of `pages/`. Lint lets it import `pages/transfers`, `pages/accounts`, `pages/balances`, and `pages/rules` only: another folder of `pages/` with such a component is added to the gallery zone in `eslint.config.js`.
- A page reads `window.api` inside each call, never when its module loads: the preload, and component tests, set it
  later.
- Pages send typed numbers unchanged: empty as `null`, other text as typed, so the backend's validation names the
  field and never shows `NaN`.
- A data page and its sections keep only the answer to their latest request, so a slow earlier answer never replaces
  newer rows.
- `PINNED` sticks only in a window at least 560px high, which has room for the pinned block and one card of the list.
- `ReportShownContext` gives each mounted page its own callback, so the app keeps the page it left in sight until the
  new one has shown its data.

## Tests

- Pure functions: `tests/unit/renderer/` (Vitest in Node).
- Components: `tests/component/` (Vitest browser mode, Playwright Chromium), one folder per folder of `src/` (`base/`, `layout/`, ...). `installFakeApi` from `tests/component/fake-api.ts` sets `window.api`; a method the test did not stub throws. `tests/component/setup.ts` loads `styles/index.css`, so components render with the app's styles, and fails any test that writes to `console.error` or `console.warn` (React and Radix warnings included): each points to a defect to fix.
