# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.11.0] - 2026-12-31 - Trends by Selected Year

### Changed

- Report trends compare the selected year with the year before, as in Expenses.

## [1.10.0] - 2026-12-31 - Calculated Statement Values

### Added

- Calculate a value in a step of a statement format: a number field worked out by multiplying and dividing columns of the file.

### Fixed

- Numbers in scientific notation, such as `-4.2E-7`, are read in imported files.

## [1.9.1] - 2026-12-31 - Claude MCP Empty Statements

### Fixed

- Claude MCP previews read a statement without transactions, as the import does.

## [1.9.0] - 2026-12-31 - Statement Coverage

### Added

- Accounts without transactions can be added to a statement, which then covers them in Balance Check.

### Fixed

- A statement without transactions can be imported and covers its period in Balance Check.

## [1.8.1] - 2026-12-31 - Claude MCP Text Encoding

### Fixed

- Claude MCP no longer damages non-Latin letters in large requests and answers.

## [1.8.0] - 2026-12-22 - Wise Connection

### Added

- Wise as the second bank of Bank API, read from the activities of a profile with a personal token.
- Card line that says how many operations the last sync could not read.
- A Wise payment taken from several balances is stored with its whole amount until a statement file gives the amount of each.

### Changed

- A bank sync leaves a transaction a statement file has written as it is, except its status.
- A row whose operation id is stored and whose time is a second apart is no longer a change.

## [1.7.0] - 2026-12-22 - Claude MCP Batch Update

### Added

- Claude tool that updates categories and flags of up to 100 expenses or incomes at once.
- Expenses & Incomes switch in Settings > Claude MCP: Off, Read, or Write.

### Changed

- Other Data Tables in Settings > Claude MCP no longer covers expenses and incomes.

## [1.6.0] - 2026-12-22 - Sync From Statements

### Added

- Show Empty Statements filter on Statements; statements that wrote nothing are hidden until it is Yes.
- Show Bank Syncs filter on Statements; statements of bank syncs are hidden until it is Yes.

### Changed

- A bank sync records a statement for every stretch it read, also one without operations, and the next sync starts where those statements end.
- A bank sync reads whole days only, to the end of yesterday; the operations of today come the next day.
- Deleting a statement of a bank sync makes the next sync read its days again when no other sync statement covers them.
- The period of a statement of a bank sync cannot be edited.

## [1.5.1] - 2026-12-22 - Import From After Statements

### Fixed

- Import from of a bank connection starts after the last day the statements of the account cover, not after its last transaction.
- A bank connected again reads the last day of its earlier sync again, so operations of the rest of that day are not skipped.

## [1.5.0] - 2026-12-21 - Bank Connections

### Added

- Monobank connection by personal token that syncs its operations into transactions.

## [1.4.1] - 2026-12-21 - Clearer MCP Descriptions

### Changed

- Clearer tool descriptions for Claude, with the searchable columns of each table.

## [1.4.0] - 2026-12-21 - Claude MCP Approvals

### Added

- Claude reads how a transaction was approved or ignored.

### Changed

- Shorter instructions and tool texts for Claude, with sign notes per table.
- Claude MCP server named Home Capital; rules and formats on Write by default.

## [1.3.0] - 2026-12-21 - Claude MCP

### Added

- Claude Desktop reads app data and edits rules and formats through an MCP server.
- Settings page Claude MCP with read and write switches and the Claude Desktop config.
- Statement and classification previews for Claude on an in-memory copy of the data.
- Instructions for Claude and a guide to the keys of the rules and formats files.

### Changed

- Version sources say where a set came from: Edits, Saved, Import, Restore, or MCP.

## [1.2.1] - 2026-12-21 - Mac Ad-hoc Signing

### Fixed

- macOS no longer says a downloaded app is damaged; Open Anyway opens it.

## [1.2.0] - 2026-12-21 - App Updates

### Added

- Updates download in the background, with their state in Settings.
- Windows and Linux install an update on restart; macOS opens its installer.

## [1.1.0] - 2026-12-21 - Rule and Format Versions

### Added

- Versions of all rules and statement formats, kept before and after every import.
- Versions dialog on both pages marks the current version, and saves, restores, or deletes versions.

## [1.0.13] - 2026-12-21 - Short README

### Changed

- A short README, with development details moved to their own doc.

## [1.0.12] - 2026-12-21 - Audit Hardening

### Fixed

- A stock with an unknown ticker is marked unverified also when asked again soon.

### Removed

- The placeholder for pages not built yet, and code nothing calls.

## [1.0.11] - 2026-12-21 - Report and Balance Rules

### Changed

- Top expenses reject a limit outside 1 to 50, like the other top reports.

### Fixed

- Balance checks sort by coverage from None to Covered.

## [1.0.10] - 2026-12-20 - Fast Write Without Rate

### Fixed

- Saving a record without an exact rate no longer pauses on large databases.

## [1.0.9] - 2026-12-20 - Stock Price Date

### Fixed

- Add Stock Price starts with yesterday of the day it opens, also after midnight.

## [1.0.8] - 2026-12-20 - No Comments

### Changed

- The whole code has no comments, and lint fails on any new one.

## [1.0.7] - 2026-12-20 - Comments in Report Services

### Changed

- The report, portfolio valuation, and balance services have no comments.

## [1.0.6] - 2026-12-20 - Comments in Transaction Services

### Changed

- The transaction, proposal, rate, fee, rule, approval, and link services have no comments.

## [1.0.5] - 2026-12-20 - Temporary Plans

### Changed

- Designs and plans are temporary working files, kept out of the repository.
- What lasts of a design goes into the feature docs.
- The user interface spec moved to `docs/user-interface.md`.

## [1.0.4] - 2026-12-20 - Comments in Services Core

### Changed

- The services core and the clients have no comments, and a lint rule keeps it so.

## [1.0.3] - 2026-12-20 - Faster Quality Gate

### Changed

- The Quality gate runs its checks in parallel jobs, tests and e2e in shards.
- The Quality gate unpacks node_modules and Chromium from caches saved on main.

## [1.0.2] - 2026-12-20 - Checks on GitHub

### Changed

- The Quality gate on GitHub runs every check, tests, build, and e2e included.
- Only fast cached checks run before a commit; `npm run check:full` runs the rest locally.
- `npm run pr:ready` opens a ready pull request; the Quality gate runs on every push.

## [1.0.1] - 2026-12-20 - Statement Downloads

### Changed

- Releases are published to the HomeCapital repository on GitHub.

### Fixed

- Download Errors, Duplicates, and Changed Rows of a statement give the rows as the file has them.

## [1.0.0] - 2026-12-18 - Ready for Everyday Use

### Added

- Demo data in a database of its own, opened from File → Open Demo and left by Open My Data.
- A demo bar that tells the demo is open, with Open My Data and Remove Demo.
- A new install asks once whether to start with the demo or with its own data.
- `npm run screenshots` makes the screenshots of the docs from the demo.
- `npm run check:links` checks the links between the docs.

### Changed

- Restore Backup is disabled, and scheduled backups pause, while the demo is open.
- Remove All Data says whether it removes the demo or the own data.
- The app icon is a jade tile, without the gray rim that looked cut on macOS.
- The app is renamed from Grand Capital to Home Capital.
- The data folder moves from `grand-capital` to `home-capital` on the first start, with all the data.

### Fixed

- A new install gets the first rule, Zero amount, which the installer left out.
- Related records name debt records, rule results, and the categories of Vacations in words.
- A new install gives the category Vacation a color of its own, not that of Transportation.
- A second start of the app shows the window already open, instead of opening the same data twice.

## [0.101.0] - 2026-12-17 - Scheduled Backups

### Added

- Scheduled backups, daily or weekly, into a chosen folder, keeping the latest few.
- Settings page Backups with Back up now, the last backup, and the last attempt.
- A toast tells of a failed scheduled backup and opens its settings.

## [0.100.0] - 2026-12-16 - Debts in Reports

### Added

- Debts Report: what is owed and owed to you, repaid, left, and what debts cost.
- Capital Composition opens the Debts Report from the part Debts.

### Changed

- Year Comparison shows Debts as a row under Taxes Due, no longer a part of the capital.
- A Borrowed debt closed for less than its Amount shows Forgiven.

### Fixed

- Capital Change Attribution adds up when a debt is opened or repaid.

## [0.99.0] - 2026-12-16 - Debts and Loans

### Added

- Debts page: money lent and borrowed, with Repaid, Progress, Status, Close and Reopen.
- New record on Reconciliation opens a debt of a transaction, or repays an open one.
- Rule result Debt, and the built-in rule Debt repayment proposing repayments of open debts.
- Capital takes off what Borrowed debts still owe, shown as the part Debts.

### Changed

- The totals of the records of each transaction are stored, so proposals stay within SQLite limits.

### Fixed

- Details of a transaction approved without an approval no longer fail to load.

## [0.98.1] - 2026-12-15 - Stable Tests

### Changed

- Performance tests run on light data by default; `npm run test:performance:heavy` runs the full data.

### Fixed

- Unit tests no longer depend on records written within the same second.
- Performance tests run four files at a time and time a read by its fastest of three runs.

## [0.98.0] - 2026-12-15 - Rule from a Record

### Added

- Make a rule from a transaction classified by hand: after New record, and from approved or ignored details.
- Adding the values of a transaction to an existing rule of the same result.
- Setting Offer a rule after New record.

## [0.97.0] - 2026-12-15 - Bank Changes

### Added

- Question about an approved or ignored transaction that an import changed so that the rules give another result: the new option or Keep as is, with what the bank changed.
- Count of such transactions in the result of an import, and the reason on a transaction of several records whose amount changed.
- Undo of such an answer, which makes the replaced record again.

## [0.96.0] - 2026-12-15 - Record Split

### Added

- Split of an expense, an income, or a tax on Reconciliation and in the details of Expenses, Incomes, and Taxes: a part becomes a record of its own, and the transaction stays approved.

## [0.95.0] - 2026-12-15 - Transaction History

### Added

- History of a transaction on Reconciliation too.

### Changed

- History of a transaction also lists its records, with who approved each and by which rules, the answer about a vacation, edits, and Ignore; it is the last section of the details.

## [0.94.0] - 2026-12-15 - Late Vacations

### Added

- Question about expenses approved before their vacation was added: the category of the vacation or the current one.
- Undo of such an answer, which gives the expense its previous category back.

## [0.93.0] - 2026-12-14 - Approval Source

### Added

- Source of an approval, Manual or Automatic, on Approved and Ignored of Reconciliation and in the details, with a mark for a record edited after it.
- Filters of approved and ignored transactions by the source and by the date of the approval.

### Changed

- Undo for a selection also takes records that only followed a transaction an import changed; it leaves those the user edited.

### Removed

- Filter of Reconciliation by one approval from a list.

## [0.92.0] - 2026-12-14 - Auto Approval

### Added

- Auto approval: a Sure rule may approve its new transactions at the end of an import.
- Approval of what is already on Pending at the save of a rule with auto approval, after a confirmation.
- Undo of the automatic approvals right from the result of an import.

## [0.91.0] - 2026-12-14 - Approve a Shared Proposal

### Added

- Approve of a selection on Reconciliation with one proposal that all its transactions share.

## [0.90.0] - 2026-12-14 - Undo Approvals

### Added

- Undo of approvals on Reconciliation, for one transaction or many, also right from the message after Approve.
- Filters of approved and ignored transactions by approval and by rule.

## [0.89.0] - 2026-12-14 - Accounts Coverage Warning

### Added

- Accounts warns about accounts whose statements do not cover the selected year.

## [0.88.1] - 2026-12-14 - Faster Unit Tests

### Changed

- Unit tests copy one migrated database, and all of them take about 45% less time.

## [0.88.0] - 2026-12-13 - Trade Rules

### Added

- Classification rules propose investments and crypto investments for transactions with a quantity.

### Changed

- A statement step that reads quantities needs a quantity and an asset in every row.
- Built-in rules no longer propose trades as transfers, refunds, or taxes.
- Approve of a dividend adds the stock the list does not have.

## [0.87.0] - 2026-12-13 - Commission Payer

### Added

- A statement format step says who paid the commission included in its amount.

## [0.86.2] - 2026-12-13 - Faster Proposals

### Changed

- Faster imports and deletes of large statements, and changes of built-in rules and rates.

## [0.86.1] - 2026-12-13 - Quality Gate Start

### Fixed

- The Quality gate always starts when a pull request is pushed and marked ready at once.

## [0.86.0] - 2026-12-13 - Other Side Accounts

### Added

- A step of a statement format writes the other side of a transfer on Cash or a crypto exchange.
- Several transactions of one statement row are matched as a transfer by their closest amounts.
- The fee of a statement row is proposed as a commission without a condition.

### Changed

- Coverage in Balance Check counts only statements of the institution of the account.
- A formats file names an account of another institution with its institution.

## [0.85.3] - 2026-12-13 - Rate Sync

### Fixed

- A rate sync also fetches the currencies and earlier years that become needed while it runs.

## [0.85.2] - 2026-12-13 - Double Approve

### Fixed

- Approve and Edit of a proposal on Reconciliation cannot act on a transaction already reviewed.
- A second click on Approve of the selection does nothing while the first runs.

## [0.85.1] - 2026-12-13 - Shallow Clones

### Fixed

- The release commands no longer cut the git history of an incomplete clone.
- `npm run check:release` finds a missing main in an incomplete clone too.
- A git failure without a message names the command to look into.

## [0.85.0] - 2026-12-13 - Release Flow

### Added

- `npm run sync:main` brings main into a branch with the next version, changelog place, and migration number.
- `npm run check:release` checks the version, changelog, pull request, and migration, locally and in CI.
- `npm run pr:ready` and `npm run pr:merge` sync, check, and then mark ready or squash-merge a pull request.

## [0.84.0] - 2026-12-11 - Built-in Rules

### Added

- Built-in rules that link transfers, refunds, fees, and withheld taxes to their other transaction.
- Approve of a match with a target makes the linked record in one step.
- Result Transfer for a rule of the user, which takes the other side when found.
- The file row of each transaction a statement read.
- Details of a rule on Classification Rules: its values, conditions, and results without opening Edit.
- Conditions `is not between`, `is less or equal`, and `is greater or equal` for numbers.
- A counterparty account that is the number of an own account limits a transfer to that account.
- Built-in rule Opposite side of cash transfer, with its own conditions for withdrawals and deposits of cash.
- Two sides of a transfer that are the only transactions of one row of a file are always matched to each other.
- Built-in rule Vacations: within the dates of a vacation, an expense of the chosen categories is offered with the
  vacation category first.

### Changed

- A transfer may be received one day before it was sent.
- A transfer between two accounts of one institution is looked for within one day.
- Two sides of a transfer within 2 minutes of each other are paired by their time before equal transfers are paired
  by their place.
- A transfer with several possible other sides takes the one that has no other pair.

## [0.83.0] - 2026-12-11 - Bank Dates

### Added

- Row order of a statement: Auto, Oldest first, or Newest first, set in the format and the import wizard.
- UTC moment of a transaction with a time, shown in its details.

### Changed

- Dates and times of transactions are those of the bank, so years, rates, and balances match the statement.
- Records made of transactions are listed in the order of the statement.
- Reconciliation Pending lists the oldest transactions first, in the order of the statements.
- Dates of transactions are checked against the current moment, not only the day.

### Removed

- Bank Date and Bank Time of a transaction, and Bank Date as a rule condition.

### Fixed

- Statement imports of more than 125,000 rows no longer fail.

## [0.82.2] - 2026-12-10 - Skills Cleanup

### Removed

- Unused Claude Code skills: qa, grill-with-docs, improve-codebase-architecture, write-a-skill.

### Fixed

- The tdd skill description parses as valid YAML.

## [0.82.1] - 2026-12-09 - Faster Circular Check

### Changed

- The circular dependency check runs on dpdm instead of madge, and finishes in about two seconds.

## [0.82.0] - 2026-12-09 - Balance Check

### Added

- Balance Check: every account and currency against its latest written balance.
- Statement coverage of every account, with the covered stretches and gaps.
- Written balances added and deleted in the details of a Balance Check row.

### Changed

- Account balances in reports come from start balances and transactions.
- The page Balances is now Balance Check, in the section Statements.
- Written balances may be below zero.

### Removed

- The total of balances, and adding and editing balances on their page.

## [0.81.0] - 2026-12-09 - One Import Wizard

### Removed

- Import CSV and its wizard on every page but Transactions.
- File, Import All Data, and the import calls of every table but transactions.

### Fixed

- The statement wizard stays open while an import runs.

## [0.80.0] - 2026-12-08 - Classification Rules

### Added

- Classification Rules page: rules of conditions that propose a record, Ignore, or several to choose from.
- Rule priority: a narrower rule covers a general one instead of a conflict.
- Proposal and Level of every pending transaction on Reconciliation, with their filters.
- Approve of a proposal for one transaction or for a selection.
- Rules as a JSON file: export, import, and Export All and Import All.
- A new database starts with the rule Zero amount.

### Changed

- Linked records in the transaction details open by the arrow beside their kind.

## [0.79.1] - 2026-12-08 - Short Month Dates

### Added

- Import reads dates with a short month name, such as `12 Feb 2024`.

## [0.79.0] - 2026-12-08 - Amount Includes Commission

### Added

- A statement format step can take the commission out of an amount that includes it.

## [0.78.0] - 2026-12-08 - Account Start Balances

### Added

- Start balances of an account, one per currency, with the date each holds from.
- Start Balances block in the account dialog and section in Account Details.
- Start balances in the accounts file, in Export All and Import All.

## [0.77.0] - 2026-12-07 - Accounts and Cards

### Added

- Cards page: cards lead to accounts, kept with their last four digits and currency.
- Account Number and IBAN of an account, shown shortened in every account name.
- Statement rows find their account by card number, then by account number.
- A statement format keeps a card, whose currency fills rows without one.

### Changed

- Files name an account by institution, account name, and account number.
- A statement number that matches no account fails its row instead of creating an account.

### Removed

- Account type, last four digits, and identifiers of an account, with the Account Type filter.

## [0.76.0] - 2026-12-07 - Parallel Development

### Added

- A development run from a git worktree keeps its database and logs in the worktree.

### Changed

- E2E tests run with the app window hidden; `npm run test:e2e:show` shows it.

## [0.75.0] - 2026-12-07 - Statement Time Zones

### Added

- Time zone of a statement format, chosen from a catalog of time zones.
- Statement rows read in the time zone of their format and stored in UTC.
- Bank Date and Bank Time keep what the file wrote, on Transactions and in files.

### Changed

- Duplicates and statement periods are checked by the dates the file wrote.

## [0.74.0] - 2026-12-07 - Tax Base

### Added

- Base of a tax: incomes, investments, or dividends, on the Taxes page and in files.
- Taxes linked to an income, a dividend, or an investment take its base.

## [0.73.0] - 2026-12-07 - Investment Amounts

### Added

- Investments and crypto investments made from transactions of broker and exchange accounts.
- Warning in trade dialogs when Save would add a new stock or crypto currency.

### Changed

- Investments and crypto investments keep the amount paid; the price is worked out from it.
- Text fields with suggestions open their list on a click or typing, not on focus.

### Fixed

- The amounts toggle of the header now applies to the Reconciliation table.

## [0.72.0] - 2026-12-07 - Transaction Links

### Added

- Records of six tables made from imported transactions, linked to their transaction.
- Transaction status Pending, Approved, or Ignored, with ignore and restore.
- Reconciliation page to review transactions by status and make their records.
- Linked records follow their transaction and are deleted with it.
- Filter of records linked to a transaction, and the bank description in page exports.

## [0.71.0] - 2026-12-07 - Statement Formats

### Added

- Statement formats that read each kind of statement file in named steps.
- Statement wizard on Transactions that finds the stored format of a file.
- Statement Formats page to add, edit, rename, delete, import, and export formats.
- Account identifiers that name the account of a statement row.
- Export All and Import All include the statement formats.

## [0.70.0] - 2026-12-06 - Statement Imports

### Added

- Every statement import is recorded with what it created, updated, or changed.
- Statements page listing imported files with their accounts, periods, and counts.
- Deleting a statement undoes its import.
- Editing the period of an account of a statement.
- History of a transaction in its details, with each value before and after.
- Statement and Operation filters on Transactions.

### Changed

- Export All writes statements from the Statements page; Import All no longer reads them.
- Details panels open with all their sections loaded and keep them while moving between records.
- Data pages keep the page left in sight until their first rows arrive.

## [0.69.1] - 2026-12-06 - System Theme for Native Dialogs

### Fixed

- Native OS file dialogs, message boxes, and menus follow the system theme instead of being overridden by the app's light or dark mode.

## [0.69.0] - 2026-12-06 - Neutral Themes

### Added

- Neutral dark themes Ash, Graphite, and Obsidian.
- Light themes Stone, Linen, and Heather.
- Color swatch previews in the theme and chart color dropdowns.

### Changed

- Ash is the default dark theme.
- Chart color dropdowns list Vivid, Balanced, Soft, and Pastel in order, with Balanced still chosen by default.
- Message boxes, soft badges, and status buttons adapt automatically to the surface and tone of each theme with improved contrast.
- Dropdowns, popovers, and the details panel stand out on an elevated surface in dark themes.
- On macOS, the window header integrates seamlessly with the traffic lights and matches the chosen theme's background, and native dialogs and menus follow the chosen light or dark mode.

### Fixed

- The toggle switch knob stays light and clearly visible in dark themes.

## [0.68.0] - 2026-12-06 - Backup

### Added

- Create Backup and Restore Backup of the database file in the File menu.
- Snapshots of the database before a migration, a restore, and Remove All Data.
- Restore dialog at launch when the database cannot be updated to this version.
- Remove All Data in the File menu.

### Changed

- Migrations run on a copy of the database and refuse unknown recorded migrations.
- Default currency rates are downloaded only from the year of the earliest record.
- Exported values of fixed lists start with a capital letter.
- Export All Data and Import All Data no longer carry links of fees and refunds.
- Export All Data writes headers in title case; imports read headers in any case.

### Removed

- Import and Replace All Data.
- Recovery from the `data.db.backup` file at launch.

## [0.67.0] - 2026-12-05 - Transactions

### Added

- Statement import that stores every operation of a bank, broker, or crypto exchange file on its account.
- Transactions page to browse imported operations with money in and money out.
- Statements that record which periods of each account were imported.
- Transactions and statements in the export and import of all data.
- Columns with data on Transactions: shows only the columns filled in the matching transactions.

### Changed

- The app opens on Transactions instead of Expenses.
- CSV import finds the header row within the top 50 rows of a file.
- CSV import reads a cell of a dash alone as an empty value.
- A currency set by hand in CSV import is picked from a dropdown of every currency.
- The Columns dropdown names the chosen columns and resets them to the default ones.

## [0.66.0] - 2026-12-05 - Crypto Investments

### Added

- Crypto Investments page: buys and sales of crypto currencies at a crypto exchange.
- Crypto section in the menu with Crypto Investments and Crypto Currencies.
- Commissions and taxes can be linked to a crypto investment.

### Changed

- Crypto currency quantities come from crypto investments.
- The name of a crypto currency is optional.
- Text fields with suggestions can show a description after each suggestion.
- Stocks name the ticker Ticker Symbol in the dialog and the details.
- Transfer amounts are compared to cents again.

### Removed

- Crypto accounts and crypto transfers.

## [0.65.0] - 2026-12-04 - Appearance Settings

### Added

- Settings dialog with Appearance: system, light, or dark mode, and a theme for each.
- Light themes Paper, Snow, Mist, and Sage; dark themes Night, Ink, Dusk, and Moss.
- Chart colors chosen for the light and the dark theme: Balanced, Soft, Pastel, or Vivid.

### Changed

- A Settings button in the header replaces the theme switch.
- Buttons, links, and status colors are calmer in dark themes and alike across themes.
- The window opens in the background of its theme instead of white.
- The app icon is one color, without the gold base.
- Capital runway cards show both runways alike, with bordered scenario badges.

### Fixed

- A tooltip no longer appears and stays after a dialog closes.

## [0.64.3] - 2026-12-04 - Light Theme Badges

### Changed

- Category badges in the light theme have a stronger tint and darker icons.
- The app mark in the header is one color, without the gold base.

## [0.64.2] - 2026-12-04 - Unused Report Code

### Added

- Check before a pull request is created or its description edited that the description is the changelog section.

### Removed

- Monthly averages of the expense and cash flow comparison reports, which no page shows; each side of a comparison is read once.
- Line chart component and chart colors that no report uses.

## [0.64.1] - 2026-12-04 - Report Page Skeleton

### Changed

- Report pages are built from one shared frame, year loader, section export, and row drill-down instead of a copy per page.
- Expenses Report drops the period of the year it left when the summary of the new year fails, like the other reports.

## [0.64.0] - 2026-12-04 - Dark Theme

### Added

- Dark theme with a switch in the header.

## [0.63.0] - 2026-12-04 - Category Icons

### Added

- Icons for expense and income categories, picked by group or by search.
- Category badges show the category icon in its color instead of a dot.
- Categories and Income Categories show each name as its category badge.

## [0.62.0] - 2026-12-04 - Amount Range Filter

### Added

- Amount range filter on record pages and Transfers.

## [0.61.0] - 2026-12-04 - Transfer Import Modes

### Changed

- Transfer import maps one side or both sides, with Swap between sent and received.
- Transfer import names missing fields in one message.

## [0.60.0] - 2026-12-04 - Year Arrows

### Added

- Arrows and the `[` and `]` keys in the header select the previous or the next year.

## [0.59.0] - 2026-12-04 - App Icon

### Added

- Own app icon instead of the default Electron icon.

## [0.58.0] - 2026-12-04 - Dialog and Search Fixes

### Fixed

- Delete confirmation shows "Deleting..." while records are deleted.
- Esc that clears a search no longer closes the details panel or a dialog.
- Bulk Update no longer repeats a field label under its checkbox.

## [0.57.0] - 2026-12-04 - Year Comparison Page

### Added

- Year Comparison page: cash flow, capital, and expenses of two years side by side.
- Differences between the two years colored by whether the change is favorable.
- Warnings on the Capital comparison about stocks sold more than held or without a price.
- PNG and CSV export for all Year Comparison charts and tables.

### Changed

- Replaced the four placeholder Comparison menu items with a single Year Comparison entry.
- A third click on a sorted column of a report table returns the default order.

## [0.56.0] - 2026-12-04 - Capital Report Page

### Added

- Capital report: what is owned at year end, where it is held, how long it lasts.
- Runway scenarios with and without passive income, and what changed the capital over the year.
- Multi-year capital history and trends.
- Link from an account of the report to its balances, and PNG and CSV export.

### Fixed

- Investments Report tabs sit at the same distance from the period line as in other reports.
- Switching reports no longer shows a blank page after the open report is clicked again.
- Overview cards have the same height in every report.

## [0.55.0] - 2026-12-04 - Currency Filter Dropdown

### Changed

- Currency filters with more than four currencies become a dropdown.

## [0.54.0] - 2026-12-03 - Import Wizard Lock

### Changed

- Import wizard cannot be closed while an import runs.

## [0.53.0] - 2026-12-03 - Selection Bar All Selected

### Changed

- Selection bar says "All N selected" when every matching record is selected.

## [0.52.0] - 2026-12-03 - Details Panel Long Texts

### Changed

- Details panel shows a long description or name whole, under its label when it does not fit.

## [0.51.0] - 2026-12-03 - Table Empty States

### Changed

- Empty table says "No records yet", or "No matching records" with a Clear search and filters button.

## [0.50.0] - 2026-12-03 - Report Page Switch

### Fixed

- Opening a report keeps the previous page in sight until the report shows its final layout.

## [0.49.0] - 2026-12-03 - Cash Flow Report Page

### Added

- Cash Flow report: where the year's gross income went across expenses, taxes, fees, investing, and liquid cash.
- Cash flow waterfall from gross income to net savings, yearly or as a monthly average.
- Month-by-month timeline and breakdown table, plus multi-year cash flow history and trends.
- PNG and CSV export of the cash flow charts and monthly table.

## [0.48.0] - 2026-12-03 - Resync of a Stock and of a Currency

### Added

- Resync of a stock: deletes all its prices and downloads them again.
- Resync of a currency: deletes all its exchange rates and downloads them again.
- Currency details panel with the number and the dates of its stored rates.

## [0.47.0] - 2026-12-03 - Investments Report Page

### Added

- Investments report page with Overview, Insights, History, and All-Time tabs.
- Links from the report to filtered Investments, Commissions, and Dividends, with Back to the report.
- PNG and CSV export of the investment charts and tables.
- Investment trends for the multi-year trend lines.

## [0.46.1] - 2026-12-03 - Stock Price Symbol Change

### Fixed

- Changing the sync symbol or the ticker of a stock fetches its prices anew.
- A stock without prices for its first investments shows Missing instead of Synced.
- An investment made on a weekend or a holiday is valued at the next close.

## [0.46.0] - 2026-12-03 - Taxes & Fees Report Page

### Added

- Taxes & Fees report: taxes and fees of the year by type, country, and institution.
- Taxes due for the tax year by income category, with paid against expected.
- Monthly timeline, bank commissions spotlight with hidden fees, and largest taxes and commissions.
- Taxes and fees history across years with the effective tax rate and trends.
- Links from the report to the matching records in Taxes, Commissions, and Transfers, with a way back.

### Changed

- Report cards are titled Expenses, Incomes, Subscriptions, and Passive Income, without "Total".

## [0.45.0] - 2026-12-03 - Year Comparison Backend

### Added

- Year comparison of the cash flow and the capital, with changes, averages, and share shifts.
- Expense comparison indicators for mandatory, regular, and subscription spending, with category share shifts.

## [0.44.0] - 2026-12-02 - Capital Report Backend

### Added

- Capital reports: net worth, liquid cash after taxes due, composition, runway, and history.
- Runway scenarios with mandatory, all, and stressed spending, with and without passive income.
- Balance of every account on any day, shared by the reports.

## [0.43.0] - 2026-12-02 - Cash Flow Report Backend

### Added

- Cash flow reports: gross income, taxes, fees, expenses, net invested, and liquid cash.
- Report totals split by month and by year, shared with other reports.

### Changed

- Faster reading of the fees linked to many incomes, dividends, and transfers.

## [0.42.0] - 2026-12-02 - Investments Report Backend

### Added

- Investment reports: holdings by asset class, stock, and broker, trades, dividends, and net return.
- Commissions and taxes of investing, and investment totals shared with other reports.

## [0.41.1] - 2026-12-02 - Linked Commission Investment

### Changed

- A commission linked to a dividend or an investment is always an investment.

## [0.41.0] - 2026-12-02 - Incomes Report Page

### Added

- Incomes report: what you earned in the year by category, active against passive income, expected tax and net income.
- Monthly timeline, income by original currency, largest incomes, and a passive income spotlight with dividends.
- Income history across years with trends per category.
- Links from the report to the matching records in Incomes and Dividends, with a way back.

### Changed

- The Earnings report is now called Incomes.

## [0.40.0] - 2026-12-02 - Taxes & Fees Report Backend

### Added

- Taxes and fees reports: taxes by type and country, fees by institution, hidden fees, taxes due.
- Effective tax rate and taxes and fees totals shared with other reports.

## [0.39.0] - 2026-12-02 - Incomes Report Backend

### Added

- Income reports: gross, expected tax, net, active and passive income by category and dividends.
- Income totals shared with other reports, and cross-checks that reports agree on shared figures.

## [0.38.0] - 2026-12-01 - Shared Report Foundation

### Added

- Shared report calculations: run-rate, year-over-year, trailing monthly average, and runway.
- Taxes due of a tax year: expected taxes of gross incomes less linked and direct taxes.
- External fee adjustments, linked taxes, and period hidden fees of transfers for reports.
- Portfolio valuation by average cost with realized and unrealized gains split by price and rate.

## [0.37.0] - 2026-12-01 - Stock Sync Symbol

### Added

- Sync symbol on stocks: prices are fetched by it when the broker ticker differs.
- Info tooltips on form fields.

## [0.36.0] - 2026-11-29 - Withholding Commissions

### Added

- Withholding flag on commissions: only withholding commissions are linked to records.

## [0.35.0] - 2026-11-29 - Passive Incomes

### Added

- Passive flag on incomes and income categories, taken from the category by default.

## [0.34.1] - 2026-11-29 - Architecture Map

### Added

- Lint rules that enforce the import boundaries between modules.
- Architecture map with LikeC4 diagrams, opened with `npm run architecture`.

### Changed

- Page code is grouped into folders by domain, with imports going one way.
- Electron 45, and the other dependencies are updated; LikeC4 is a pinned dev dependency.

### Fixed

- The fees and refunds in the details panel no longer blink, and their buttons no longer jump, when another record is opened.

## [0.34.0] - 2026-11-29 - External Fees

### Added

- External taxes and commissions: fees taken before the money reached any account.
- External in the Account field, column, filters, and Bulk Update of Taxes and Commissions.
- Export, import, and all data keep External fees.
- An External fee is named External in the Fees of a record and in the choosers.

### Changed

- Fees of an income or a dividend are measured against the amount plus its External fees.
- The hidden fee of a transfer no longer counts what its External fees took.
- A tax return or a refund of a commission is also offered External records.
- Fees in the currency of their record are measured without exchange rates.
- The record of a fee shows its description in Link Transaction and in the details.
- Tables open with original amounts: Convert in the header is off by default.

## [0.33.0] - 2026-11-28 - Record Accounts

### Added

- Optional account on expenses, incomes, taxes, commissions, and dividends, with Unknown for none.
- Account column, field, filters, and Bulk Update on the pages of these records.
- Export, import, and all data keep the account of a record.
- Related Records of an account list its expenses, incomes, taxes, commissions, and dividends.

### Changed

- A commission takes its institution from its account, and a dividend an account of its broker.
- Refunds and fees are offered records of the same account first.
- An account with related records keeps its institution.
- Linking a refund copies the account to the record without one.

## [0.32.0] - 2026-11-28 - Refunds and Returns

### Added

- Refunds of expenses and commissions, returns of taxes, and reversals of incomes and dividends as negative amounts.
- Refund, Return, and Reversal checkbox in the dialogs and filter on the pages.
- A refund links to the record it gives back and takes its category, flags, and other classification.
- Refunds of a record in its details, with the share given back.
- Invert option for the amounts of a file in the import wizard.
- Export All Data and Import All Data keep the links of refunds.

### Changed

- Expense reports count refunds, and shares are counted among the positive amounts.
- Details show an amount with its currency in one row, and a country with its name.
- Link Transaction pins its search and draws its cards as Link Transfer does.

### Removed

- Moving expenses to Taxes or Commissions by their category, with the category target.

## [0.31.0] - 2026-11-28 - Linked Fees

### Added

- Commissions and taxes link to the income, transfer, investment, or dividend they were charged on.
- Fees in the details of a record, with their share of its amount.
- Hidden fee of a transfer: what was lost against the exchange rate.
- Commissions and Taxes show the linked record, with a Link Status filter.
- Withholding Tax mark on taxes: only a withholding tax is linked to a record.
- Export All Data and Import All Data keep the links of commissions and taxes.

### Removed

- Income category and expected taxes of a dividend: its taxes are the ones linked to it.

### Fixed

- A filter line of the import wizard stays on one row with a long column name.

## [0.30.1] - 2026-11-27 - Crypto fixes

### Changed

- An imported transfer with one description column takes that description on both sides.
- Clearer messages for a crypto transfer in two crypto currencies between accounts.

### Fixed

- An exported file of crypto currencies has the quantities of the selected year.

## [0.30.0] - 2026-11-27 - Crypto

### Added

- Crypto Currencies page: the crypto currencies held, with the quantity of each at the end of the year.
- Crypto exchanges among the institutions, with crypto accounts that hold crypto currencies.
- Crypto transfers: crypto currency bought, sold, swapped, and moved, never converted into money.
- A data page remembers how its last import was set, for a file with the same columns.

### Changed

- Amounts of transfers take up to 8 decimals.
- In the account dialog, Type stands after Institution.
- Swap in the transfer dialog exchanges the two cards whole, except their dates.
- An imported transfer with one date column takes that date on both sides.

## [0.29.1] - 2026-11-27 - Transfers performance

### Changed

- Faster import of transfers and balances, bulk update of records, and link candidates of transfers.

## [0.29.0] - 2026-11-27 - Transfers

### Added

- Transfers page: money moved between accounts, cash, and currencies, with standard record operations.
- Merge of two one-sided transfers into one, with candidates by amount and date, and split.
- Import of bank statement rows as one-sided transfers, without duplicates when a statement is loaded again.
- Transfers among the related records of an account, and in the export and import of all data.

### Changed

- An account takes a single currency only when its balances and transfers are in it.
- Import reads files in the Windows-1250 encoding.
- Pull request commands are blocked while changes are left uncommitted.

## [0.28.0] - 2026-11-26 - Account Lookup

### Changed

- Balance import finds the account of a row by any part that names one stored account.
- Balance import no longer adds missing accounts and institutions; such rows fail with the reason.
- Balance import wizard asks for at least one account field before the rows are read.
- Unit tests run in the local checks before a push instead of the Quality gate.

### Fixed

- Import no longer reads a column set to "Do not import" whose header names a field.

## [0.27.1] - 2026-11-26 - Actions Usage

### Changed

- Merges to main only tag the version; installers are built by a manual Release run.
- Quality gate skips draft pull requests and tests only the areas a pull request changes.
- Component, end-to-end, contract, and performance tests run locally only.

## [0.27.0] - 2026-11-25 - Stock Prices

### Added

- Daily closing prices of the stocks with investments, downloaded from Yahoo Finance and kept for offline use.
- Stock Prices page with filters, manual entry, CSV import and export.
- Price status of every stock on the Stocks page, and a Sync prices button on Stocks and Stock Prices.
- Sync rates button on the Rates page.
- Prices sync when the app opens and after investments are written.
- Stock prices in the export and import of all data.

### Changed

- The Rates table loads new rates by itself after a sync, without the refresh notice.

## [0.26.0] - 2026-11-25 - Investments

### Added

- Investments: buys and sales of stocks by broker, with proceeds computed from quantity and price.
- Investments page with separate totals of buys and sales, filters, bulk update, CSV import and export.
- Investments in the export and import of all data, and among the related records of stocks and brokers.

### Changed

- The Broker column of Dividends is hidden until chosen in Columns.
- Columns of type, kind, and asset class badges are as narrow as their longest value.

### Fixed

- Import of dividends failed when the stock was mapped from a column with another name.

## [0.25.0] - 2026-11-25 - Stocks

### Added

- Stocks catalog with asset class, trading currency, and description, on a Stocks page in the Investments section.
- Stocks are created automatically from the tickers of dividends.
- Stocks in the export and import of all data.

### Changed

- Dividends point at a stock of the catalog; the stock field suggests every stock.
- Types of taxes and commissions, kinds of institutions, and account types are grey badges with an icon.
- A dropdown option can show an icon before its label and a muted description after it.

## [0.24.0] - 2026-11-25 - Import Filter

### Added

- Filter step in the import wizard: choose which rows of a file to import.
- Amount rule on import: take only negative or positive amounts, without the minus.
- Row filters on import by the values or the text of any column.
- Count of the rows to import, and of those filtered out in the result.
- Header row of an import file: statements with summary rows above the table are read.

### Changed

- The import wizard is wider: 640px.
- The window cannot be made smaller than 600 x 400.
- Page titles stay on one line: the buttons move under them in a narrow window.
- A choice set by hand in the import wizard reads as in the tables, such as Broker.

### Fixed

- Import preview of Investment for a commission with the type Broker set by hand.

## [0.23.0] - 2026-11-24 - Fees and Taxes

### Added

- Tax year on taxes, with a filter by date paid or by tax year.
- Investment flag and the bank or broker on commissions, with an Institutions filter.
- Category target: expenses of a category are kept as taxes or commissions.
- Tax percentage by year on income categories, with the expected taxes in the details of an income.
- Income category on dividends, with a filter and the expected taxes in the details.
- Commissions among the related records of a bank or broker.
- Export and import of all data as a folder of table files, from the File menu.
- A value set by hand for a field in the import wizard, entered in the field of the Add dialog.
- Search in the Institutions, Accounts, and Brokers filters.
- Bulk update of the institution of commissions, the year of taxes, and the name of accounts.

### Changed

- Taxes and commissions without a kind are Unknown instead of Other.
- Commission types are ATM, Banking, Broker, and Unknown.
- Types of taxes and commissions are shown as colored badges and filtered in a Types dropdown.
- A bank or broker with commissions keeps its kind and cannot be deleted.
- Import reads a date followed by a time and keeps the date.
- The import wizard lists the fields and maps a file column to each.
- The stock of a dividend and the code of a broker are named Ticker Symbol in dialogs and import.
- Accounts search also looks at the name of the institution.
- The year list includes the year a tax was paid for.
- Stock Prices is in the Investments section of the menu.
- Search in a dropdown lists an exact match first.

### Fixed

- Import of several banks without a code from one file.
- Import of numbers without a thousands separator in a file that groups thousands.
- Balances import finds an account without last four digits when only one, or only one active, has that name.
- The selected option of a dropdown is bold in its list.

## [0.22.0] - 2026-11-24 - Expense Subscriptions

### Added

- Subscription flag on expenses with table column, form checkbox, filter, bulk update, and details.
- Optional subscription CSV import mapping and Subscription export column.
- Subscriptions column in Expense Breakdown and subscription icons on Largest Expenses cards.
- Subscriptions Spotlight section and Subs / Other timeline split in Expenses Report Insights.
- All Subscriptions trend card in Expenses Report History.

### Changed

- Combined Mandatory and Regular shares into a single Spending Structure KPI card on Overview.
- Updated Spending Flexibility Matrix cards with proportional bars and inline subscription shares.
- Renamed Category History section to Trends and standardized report drill-down button labels.
- Removed the YTD prefix from Total Expenses for years in progress.

## [0.21.0] - 2026-11-24 - Accounts

### Added

- Accounts page: accounts and cards of banks, brokers, and cash, with a currency and a status.
- Details panel on every data page, with links to the related records.
- Back button to the page a related-records link was opened from.
- Keyboard navigation between table rows, their details, and pages.

### Changed

- Balances belong to an account, which holds the account type and the last four digits.
- Balance import finds or adds the institution and the account of each row.
- A click on a table row opens its details; rows are edited by the Edit button.
- Exports write account type, account status, and institution kind with a capital letter.
- Pagination row starts at the left: range, page buttons, then rows per page.
- Bulk Update fields start with the values the selected records share.
- Category badges stand on a soft tint of the category color.

## [0.20.0] - 2026-11-23 - Banks & Brokers

### Added

- Banks & Brokers page with the built-in Cash institution.
- Account type and last four digits on balances.

### Changed

- Balances belong to an institution, with the total counted per account.
- Dividends point at a broker of Banks & Brokers.

## [0.19.1] - 2026-11-23 - Expenses Report Back Navigation

### Added

- One-step back button and keyboard shortcuts (`Alt+ArrowLeft` / `Cmd+[`) on Expenses when opened from an Expenses Report link, returning to the exact previous report scroll position and state.
- Accent dot indicator on filter group titles in the filter panel when filters are changed from their default values.

### Changed

- Data page total card keeps a stable standalone width, displays the record count at the top-right, and shows the selected year, currency, and table currency mode in the footer.
- Opening Expenses from a category drill-down in Expense Breakdown pre-sorts the table by amount descending so largest expenses appear at the top.

### Fixed

- Report period bar omits the redundant Currency field and wraps Monthly average cleanly onto at most two lines.
- Expanded category drill-down in Expense Breakdown sizes to the visible table viewport width when stacked.
- Report overview cards and section tabs (Overview, Insights, History) enforce minimum widths, while section titles stay on one line with controls wrapping right-aligned below when needed.

## [0.19.0] - 2026-11-22 - Expense Reports Rework

### Added

- Report period bar with whole-month divisor and unconverted exchange-rate warning.
- KPI summary strip showing total, monthly average, mandatory share, and regular share.
- Ranked horizontal bar chart view for spending by category.
- Monthly spending timeline comparing actual monthly totals against the whole-month average.
- Four-quadrant spending flexibility matrix grouping expenses by mandatory and regular flags.
- Original currency spending mix breakdown.
- Largest individual expenses list and per-category drill-down with monthly pattern.
- Multi-year category history sparkline grid.
- Deep-links from report sections to filtered Expenses and Currencies pages.

### Changed

- Reorganized Expenses report into Overview, Insights, and History tabs.
- Unified yearly and monthly average breakdown tables with sorting, muted zeros, and currency symbols.
- Replaced five-line expense history with stacked composition bars and partial-year run-rate projection.
- Enhanced category donut with legend hover sync and compact amounts.

## [0.18.0] - 2026-11-22 - Record Pages

### Added

- Incomes, Balances, Dividends, Taxes, and Commissions pages.
- Income Categories page with its own built-in Unknown category.
- Balances total adds the latest value of every balance.
- Fixed catalogs of countries and brokers for dropdowns with search.
- Balance names and dividend stocks suggest the values already stored.
- Delete button on every row of data tables, after a confirmation.
- New and imported categories get a distinct, non-grey color; a dice button picks another.
- Category badges of Expenses and Incomes show the category color.

### Removed

- Type of expense categories.

## [0.17.0] - 2026-11-22 - Rates

### Added

- Rates page for browsing, editing, deleting, importing, and exporting exchange rates.
- Rate filters by currency, searchable by name, and by source.
- Searchable multi-select dropdown for long lists.
- Rate search by date as well as currency code.

### Changed

- Exported rates name their source as Entered, Fetched, Imported, or Preloaded.

## [0.16.0] - 2026-11-22 - Expense Reports

### Added

- Expenses report with a category donut, summary and monthly tables, and yearly history.
- Report tables with a Total row and a sticky first column.
- Export PNG for report charts on html-to-image and Export CSV for report tables.
- Chart components on Recharts: donut chart, line chart with legend toggles, chart tooltip.

## [0.15.0] - 2026-11-22 - Currencies Page

### Added

- Currencies page for choosing and ordering the default currencies.
- Sync status of each currency on the Currencies page.
- Sync rates button that downloads missing exchange rates for all currencies.
- Switch control for toggling default currencies.
- Exchange rates sync once in the background when the app opens.

### Changed

- Header sync indicator stays quiet when synced or syncing and escalates to alert pills for issues.
- Header app title styled with a Landmark icon between Grand and Capital.
- Component gallery reorganized with sidebar navigation and preview width switcher.

### Fixed

- Pagination row wraps neatly on narrow pages.
- Header keeps its controls on one line in a narrow window.
- Page title row keeps a consistent height across pages.
- Header sync status updates after records are added, edited, or deleted.
- Currencies with working-day rates only no longer stay outdated.
- Rate syncs download only the days not asked for yet.
- Refresh notice appears once per rate download instead of after every batch.

## [0.14.0] - 2026-11-21 - Expenses Page

### Added

- Expenses page with month, category, flag, and original currency filters.
- Total block with the converted total and an unconverted amounts warning.
- Header toggle between converted and original amounts on data pages.
- Calendar picker in the date field on react-day-picker.
- Dropdown with search for long lists, such as every currency.

### Changed

- Data pages follow the header year and currency in lists, totals, and exports.
- Exported files head converted columns as Converted Amount and Converted Currency.
- Year list refreshes after records are added, changed, imported, or deleted.
- Expense descriptions are limited to 500 characters.
- Expense dates cannot be earlier than 1999-01-01.
- Checkbox and Edit columns stay in place while a table scrolls sideways.
- Empty dropdowns show a "No options" row.

### Fixed

- Missing required values report "is required" instead of a format error.
- Toolbar button labels no longer wrap.

## [0.13.0] - 2026-11-21 - Unknown Category

### Added

- Hidden built-in Unknown category for expenses without a category.
- Category choices for the expense Category field, Unknown last.

### Changed

- Expense import accepts rows without a category; they get Unknown.
- Reports leave out Unknown when its amount is 0.

## [0.12.0] - 2026-11-21 - Data Changed Notice

### Added

- "Exchange rates were updated" pill with Refresh on data pages when rates change.

## [0.11.1] - 2026-11-21 - Docs formatting

### Changed

- Format script also formats Markdown docs, matching the pre-commit hook.

## [0.11.0] - 2026-11-20 - Categories

### Added

- Categories page with sorting, search, filters, column choice, and selection across pages.
- Add, Edit, Bulk Update, and Delete dialogs for data pages.
- CSV export of the matching records through the system save dialog.
- CSV import wizard with separator and encoding detection and column mapping.
- Downloads of skipped duplicates and failed rows after an import.
- Alert dialog with an icon and tone for warnings and errors.

### Changed

- Category type "fees" renamed to "commissions".
- Message boxes tinted in the color of their kind.
- Selection bar shows the count as a chip that clears the selection.

## [0.10.0] - 2026-11-19 - Application Shell

### Added

- Tailwind CSS styles with color roles, text styles, and bundled Inter and JetBrains Mono.
- Base controls of the interface on Radix UI, with Lucide icons.
- Shared dialog frame with Enter, Esc, and Tab behavior.
- Form fields for text, dates, amounts, and colors with labels and errors.
- Application window with a header, a collapsible sidebar, and the Data and Reports menu.
- Year and currency selection shared by every page, with a rates sync indicator.
- Data table on TanStack Table with sorting, selection across pages, and pagination.
- Data page toolbar with search, column choice, a filter panel, and a selection bar.
- Component gallery showing every control in every state.
- Component tests in Vitest browser mode.

## [0.9.0] - 2026-11-17 - Backend for the Interface

### Added

- Typed IPC bridge to the backend, with events for background data changes.
- Year list with report periods across all records.
- Totals of converted amounts on expense lists.
- Expense list of original currencies and search by date, amount, and description.
- Cross rates through another default currency when a pair has no stored rate.
- Sync status for every currency, with events when a sync starts and ends.
- Import returns the skipped duplicate rows as a table.
- Category colors and donut slices in expense reports.

### Changed

- Text sorts alphanumerically, ignoring case, with numbers by value.
- Expense amounts may be zero.
- The last default currency cannot be removed from the defaults.
- Sync also fetches rates for records in other currencies and for new default currencies.
- Expense comparison is sorted by the size of the change.
- A change from zero in expense comparison is 100%.

## [0.8.0] - 2026-10-18 - Expense Reports

### Added

- Expense reports in a chosen default currency: category summary, monthly averages, yearly history.
- Side-by-side comparison of expenses for two periods.

### Changed

- Faster expense import on large files.

## [0.7.0] - 2026-10-13 - Expenses

### Added

- Expenses with CRUD, list, batch operations, import, and export.
- Expense amounts kept converted into every default currency, updated as rates change.
- Expense import creates missing categories and skips expenses already stored.

### Changed

- Names and types match regardless of case, surrounding spaces, and singular or plural.
- Categories with expenses cannot be deleted; batch delete reports the rows it kept.
- Batch update cannot rename categories, since names are unique.
- Export rejects empty, repeated, or unknown columns.
- Date format recognition prefers formats without future dates.

## [0.6.0] - 2026-10-12 - Import formats

### Added

- Import recognises date and number formats of the file, or uses the given ones.
- Import maps file columns to fields by a given column mapping.

## [0.5.3] - 2026-10-12 - Release notes

### Added

- CI check that every pull request has a changelog section for its version.

### Changed

- GitHub releases take their title and notes from the changelog.

## [0.5.2] - 2026-10-12 - App name

### Fixed

- Installers and the app are named GrandCapital instead of a template placeholder.

## [0.5.1] - 2026-10-12 - Release workflow

### Added

- Release workflow that tags each new version on main and publishes installers to a draft GitHub release.
- CI check that every pull request bumps the version.

## [0.5.0] - 2026-10-12 - Logging

### Added

- Log file per launch for important events, failures, and crashes.
- Help menu item to open the logs folder.

## [0.4.0] - 2026-10-11 - Exchange rates

### Added

- Daily exchange rates stored locally for offline currency conversion.
- Automatic sync of missing rates from the Frankfurter online source.
- Standard CRUD operations, export, and import for rates.
- Shared queue for online requests with retries and cooldowns.
- Preloaded default categories and historical rates for new installations.

### Changed

- Category type filter accepts multiple types.
- Upgraded toolchain: Electron 44, Vitest 5, better-sqlite3 13, Node 24 for local and CI.

## [0.3.0] - 2026-05-03 - Currencies

### Added

- Pre-populated catalog of ISO 4217 currencies.
- Mark, unmark, and reorder default currencies.

## [0.2.0] - 2026-05-03 - Category management

### Added

- Drizzle ORM integration for database management.
- Standard CRUD operations for categories.
- Export categories to a tabular format.
- Import categories from a tabular format.
- Automatic database migrations at startup with backup and restore.

### Changed

- Upgraded toolchain: React 19, Electron 41, Vite 8, TypeScript 6, ESLint 9 flat config.

## [0.1.0] - 2026-04-18 - Local data persistence foundation

### Added

- Local SQLite database for private, on-device data storage.
