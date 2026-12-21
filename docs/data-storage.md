# Data storage

## Purpose

Home Capital keeps every piece of user data on the user's own machine,
persists it across launches, and protects it from loss when the app is
upgraded.

## Capabilities

- [Local-only storage](#local-only-storage) — where data lives and what leaves the machine
- [Automatic migrations](#automatic-migrations) — how schema changes apply at startup
- [Snapshots](#snapshots) — copies of the database kept before it changes
- [Backup and restore](#backup-and-restore) — save the database to a file and put a file back in its place
- [Scheduled backups](#scheduled-backups): backups into a folder, made on a schedule
- [Launch restore](#launch-restore) — what a launch offers when it cannot update the database
- [Seed data](#seed-data) — default data a new installation starts with
- [Export all data](#export-all-data) — save every table into a folder
- [Remove all data](#remove-all-data) — start again with an empty database
- [Demo](#demo): look around in invented data, in a database of its own

## Global rules

- [ ] All user data is stored in a single local file, `data.db`, in the operating
      system's per-user application data directory, named after the app as
      `home-capital` (on macOS, `~/Library/Application Support/home-capital`),
      and no sign-in is required.
- [ ] The only outgoing requests that carry user data ask the online rates
      source for exchange rates, sending currency codes and dates (see
      [Rates](rates.md)), the online stock price source for daily closes,
      sending stock tickers and dates (see [Stock prices](stock-prices.md)),
      and a connected bank for its accounts and operations, sending the token
      of the user, account ids, and dates (see
      [Bank connections](bank-connections.md)).
- [ ] Log files are stored locally in the operating system's standard
      logs folder and are never sent anywhere; they may contain user data (see [Logging](logger.md)).
- [ ] Nothing changes the database file in place when the change can fail: a
      schema change and a restore work on a copy, which takes the place of the
      database only when it succeeded.

---

### Local-only storage

**Purpose.** Keep financial data on the user's machine and persist it
across sessions.

**Workflow.**

1. User installs Home Capital and launches it for the first time. The app
   creates an empty database in the per-user data directory and opens the
   main window.
2. User adds data and closes the app.
3. On the next launch — or after restarting the machine — all data is still
   there.

**Rules.**

- [ ] Data entered in one session is still present in the next session,
      including after the app or the machine is restarted.
- [ ] Before 1.0.0 the app was named Grand Capital and kept its data in
      `grand-capital`. On the first start of Home Capital, when `home-capital`
      does not exist and `grand-capital` does, the folder is moved to the new
      name with one rename, before anything opens a file in it: the database,
      the demo, `settings.json` with the backup folder, and the snapshots come
      with it, and no copy is left. On macOS the logs of
      `~/Library/Logs/grand-capital` move the same way. The move is logged.
- [ ] When both folders exist, `home-capital` is used and `grand-capital` is
      left as it is. When the rename fails, its reason is logged and the app
      starts on a new empty `home-capital`; the old folder is never deleted or
      changed.

---

### Automatic migrations

**Purpose.** Apply schema changes on startup so the user never runs a manual
upgrade step, and never continues with half-migrated data.

**Workflow — success.**

1. User installs a new version that ships with schema changes.
2. On launch, the app checks that the database has no schema change the
   version does not know.
3. The app copies the database and applies the changes to the copy.
4. All changes succeed: the database of before goes into the snapshots
   folder, the copy takes its place, and the main window opens.

**Workflow — failure.**

1. A change cannot be applied on this user's data, or the database has a
   change this version does not have, or the file cannot be read.
2. The database file stays as it was and no snapshot is made.
3. The app asks what to restore (see [Launch restore](#launch-restore)).

**Rules.**

- [ ] When a new version of the app ships with schema changes, those changes
      are applied automatically on the next launch with no manual step from
      the user.
- [ ] The changes are applied to a copy of the database. A failure removes
      the copy and leaves the database file as it was.
- [ ] A launch that applies a change keeps the database of before as a
      snapshot; a launch with no change to apply makes none.
- [ ] The schema changes recorded in the database must be the first changes
      of the running version, in the same order. A change the version does
      not have, also one that was replaced by another, stops the launch
      before anything runs, and the reason names it.
- [ ] A change is named by its name, such as `0031_statement_imports`. A
      change applied by a version older than 0.68.0 that the running version
      does not have is named by its date, such as `05.12.2026 14:02`.
- [ ] A database file that cannot be read stops the launch with the reason.
- [ ] A missing database file is created new, whatever the snapshots folder
      holds. A failure on that first launch leaves no database file.

---

### Snapshots

**Purpose.** Keep the database of before every change the app makes to it as
a whole, so the user can go back to it.

**Rules.**

- [ ] Snapshots are kept in the folder `snapshots` next to the database.
- [ ] A snapshot is made by a launch that applies a schema change, by a
      restore, and by Remove All Data.
- [ ] A snapshot is named `before-{NNNN}-{YYYY-MM-DD-HHmm}.db`: the number of
      schema changes recorded in it, four digits, and the time it was made. A
      second snapshot of the same minute gets `-2` before the extension, a
      third `-3`, whatever the number of schema changes of the others.
- [ ] The folder keeps the 5 newest snapshots; older ones are removed when a
      new one is made. Other files of the folder are left alone.
- [ ] A snapshot made while the app runs holds every saved change.
- [ ] A snapshot or a backup that cannot be written leaves no file behind.

---

### Backup and restore

**Purpose.** Save the whole database in one file, and put such a file, or a
snapshot, back in place of the database.

**Workflow — create.**

1. User opens File → Create Backup... in the app menu.
2. The save dialog starts with `home-capital-{YYYY-MM-DD}-{version}.db`.
3. The app writes the backup to the chosen file.

**Workflow — restore.**

1. User opens File → Restore Backup...; the file dialog opens in the
   snapshots folder.
2. User picks a backup or a snapshot.
3. The app checks the file, applies to a copy of it the schema changes it
   lacks, keeps the current database as a snapshot, and puts the copy in its
   place.
4. Every page shows the restored data; the app does not start again.
5. _Alternatively,_ a refused file is shown in a message box with the reason,
   and nothing changes.

**Rules.**

- [ ] A backup holds every saved change, the [versions](versions.md) of the rules and of the formats included, and
      replaces a file of the same name.
- [ ] A backup holds the [bank connections](bank-connections.md) without their tokens: restored where a token is
      not kept, its connection asks for it again.
- [ ] A backup opens in the same version, and in every later version: a
      restore applies the schema changes the backup lacks.
- [ ] A restore never changes the chosen file.
- [ ] A backup made with a schema change the running version does not have
      is refused: `This backup was made with a migration this version does
not have: {name}. Restore a backup made before it.`
- [ ] A file without the records of the app's schema changes is refused:
      `This file is not a Home Capital database.`
- [ ] A file that cannot be read is refused: `This file cannot be read:
{error}.`
- [ ] A backup whose schema change fails is refused: `A migration failed:
{error}.`
- [ ] A refused restore leaves the database as it was and makes no snapshot.
- [ ] A restore that fails while it puts the backup in place leaves the database in its place, and the app keeps
      working on it.
- [ ] A restore loads no seed data.
- [ ] A restore never waits for downloads of rates or prices: the restored data has the rates of its own time,
      and the download of what it lacks starts in the background.

---

### Scheduled backups

**Purpose.** Make a backup on a schedule into a folder the user picks, keeping the latest few, without a step of
the user each time.

**Workflow.**

1. User opens Settings → Backups, chooses a folder, and turns on Back up on a schedule
   ([User interface](user-interface.md#35-settings)).
2. The app makes the first backup at once.
3. At its start and every hour while it runs, the app makes a backup when one is due, and deletes the scheduled
   backups beyond Keep.
4. _Alternatively,_ Back up now makes a scheduled backup at once.

**Rules.**

- [ ] The settings are kept on the computer, in `settings.json` in the folder of the app, never in the database, so
      a restored backup does not bring them along. A new install has the schedule off, no folder, Daily, and Keep 3.
- [ ] The schedule cannot be turned on without a folder (`Choose a folder first`). Keep is a whole number from 1 to
      100 (`Keep must be a whole number from 1 to 100`).
- [ ] A backup is due when the schedule is on and a day (Daily) or seven days (Weekly) passed since the last one
      that succeeded, or none did.
- [ ] A scheduled backup is written as Create Backup writes one, named
      `home-capital-auto-{YYYY-MM-DD-HHmmss}-{version}.db`, and restored as any backup.
- [ ] A scheduled backup never replaces a file: when one of that name is in the folder, the attempt fails.
- [ ] After a backup succeeds, the files of the folder named `home-capital-auto-*.db`, or `grand-capital-auto-*.db` of the name before
      1.0.0, beyond Keep are deleted, oldest first by the time in their name,
      oldest first by their name; no other file of the folder is touched.
- [ ] A failed attempt deletes nothing, is kept as the last attempt with its reason, stays due, and is shown in
      the app.

---

### Launch restore

**Purpose.** Let the user go back to a database the version can use when a
launch cannot update the database, instead of showing an error.

**Workflow.**

1. A launch cannot update the database.
2. The app shows `The database cannot be updated to this version` with the
   reason, and, when a snapshot fits the version, the time of the last such
   snapshot.
3. User picks Restore Last, Choose a File..., or Quit.
4. Restore Last or a chosen file is restored as in
   [Backup and restore](#backup-and-restore), and the app opens.
5. _Alternatively,_ a refused file shows the box again with its reason above
   the reason of the launch.

**Rules.**

- [ ] The reason names the schema change the version does not have (`It has
a migration this version does not have: {name}.`), gives the error of
      the failed change (`A migration failed: {error}.`), or says the file
      cannot be read.
- [ ] The last snapshot is the newest snapshot that could be restored. Without
      one, the box says `No snapshot fits this version. Choose a backup file.`
      and offers only Choose a File... and Quit.
- [ ] Choose a File... opens the file dialog in the snapshots folder;
      cancelling it shows the box again.
- [ ] A restore keeps the current database as a snapshot.
- [ ] Quit closes the app and leaves every file as it was.

---

### Seed data

**Purpose.** Give a new installation useful default data (for example
default categories and past exchange rates) without ever touching the data
of an existing installation.

**Workflow.**

1. User installs the app and launches it for the first time.
2. The app creates the database and applies all schema changes.
3. Because the database did not exist before this launch, the app loads the
   seed data shipped with the app, one data set at a time.
4. The user works with the seeded rows like with their own: edits them,
   deletes them, adds more.
5. On every later launch, including after an upgrade, no seed data is
   loaded.

**Rules.**

- [ ] Seed data is loaded only when the database did not exist before the
      launch; an existing installation never receives seed data, including
      on upgrade, so its own rows, edits, and deletions stay as they are.
- [ ] Seed data never replaces a row that is already stored.
- [ ] Seeded rows follow the same validation as imported rows.
- [ ] Each data set is loaded on its own; if one fails, the others still
      load and the app still starts.
- [ ] Fixed catalogs every installation needs (such as the currency list,
      the time zones, and the built-in Unknown category) are not seed data:
      they are part of the schema changes and reach existing installations
      too.

---

### Export all data

**Purpose.** Keep the records of every table outside the app, or edit them in table files, in one step instead of
one file dialog per table.

**Workflow.**

1. User opens File → Export All Data... in the app menu and picks a folder.
2. The app writes one table file per table into the folder and shows how many rows each file got.

**Rules.**

- [ ] The folder gets `rates.csv`, `categories.csv`, `income-categories.csv`, `crypto-currencies.csv`,
      `institutions.csv`, `accounts.csv`, `cards.csv`, `statements.csv`, `transactions.csv`, `stocks.csv`,
      `stock_prices.csv`,
      `expenses.csv`, `incomes.csv`, `dividends.csv`, `investments.csv`, `crypto-investments.csv`, `taxes.csv`,
      `commissions.csv`, `balances.csv`, `transfers.csv`, and `debts.csv`, with the statement formats in
      `statement_formats.json` and the rules in `rules.json` ([Classification rules](classification-rules.md#rules-file)),
      and no other file.
- [ ] Links are not part of the folder ([Fees](fees.md#all-data), [Refunds](refunds.md#all-data)).
- [ ] [Bank connections](bank-connections.md) and their tokens are not part of the folder.
- [ ] A file has every column of its table, without converted amounts. Rows are in the order they were added.
      `statements.csv` has the columns of the page Statements ([Statements](statements.md#export-and-all-data)).
- [ ] The headers are the column names in title case, such as `Original Amount`. Dates are written as `YYYY-MM-DD`
      and numbers as `1234.5`.
- [ ] A value of a fixed list is written with a capital first letter (`Transfer`, `Atm`, `Buy`, `Equities`); the
      icon of a category is written as stored (`shopping-cart`).
- [ ] `income-categories.csv` has a row per year of a category that has a tax rate, with the year and the rate, and
      one row for a category without taxes.
- [ ] `accounts.csv` has a row per start balance of an account, with its date, amount, and currency, and one row
      for an account without start balances ([Accounts](accounts.md#start-balances)).
- [ ] An empty table gets a file with the header only.
- [ ] Export overwrites a file of the same name and leaves the other files of the folder alone.
- [ ] A file that cannot be written gives an error that names it. Default currencies are not part of the folder.

---

### Remove all data

**Purpose.** Start again with an empty database without reinstalling the app.

**Workflow.**

1. User opens File → Remove All Data... in the app menu.
2. The app asks `Remove all your data? This is your own database, not the demo.` with `Every record, account,
institution, category, and rate is deleted. The current database is kept as a snapshot.`, and the buttons Remove
   and Cancel. While the demo is open it asks `Remove the demo data?` instead, and works as
   [Remove Demo](#demo).
3. On Remove, the app keeps the database as a snapshot, deletes the data, and every page shows the empty tables.

**Rules.**

- [ ] Every row of every table of the export of all data is deleted, rates included, and so are the statement
      formats, the rules of the user, the approvals, and the [versions](versions.md) of the rules and of the formats;
      the built-in rules get their first values ([Classification rules](classification-rules.md)).
- [ ] The [bank connections](bank-connections.md) and their tokens are deleted too.
- [ ] The built-in rows stay: the institution Cash and the Unknown category of expenses and of incomes. The
      currencies stay, and so do the default currencies.
- [ ] No seed data is loaded after it.
- [ ] When the snapshot cannot be made, nothing is deleted and the app shows why.
- [ ] Remove All Data deletes everything in one step: a failure deletes nothing.

---

### Demo

**Purpose.** Look around the app in data that shows every page and report, without touching the own data.

**Workflow.**

1. User opens File → Open Demo in the app menu, or Open Demo of the welcome question: the launch that created a new
   own database asks once `Welcome to Home Capital` with `Look around with demo data, or start with your own.` and `You can open or remove the demo later from the File menu.`, and the buttons Open Demo and Start with
   My Data, which keeps the empty own database.
2. The first time, the app generates the demo, and the window shows `Generating the demo...` until it ends, with the
   menu items of the demo disabled; then it shows the demo, with a bar above the working area:
   `You are looking at demo data. Your own data is not changed.`, with Open My Data and Remove Demo.
3. Open My Data, in the bar or in the File menu, opens the own data again and keeps the demo for the next Open Demo.
4. Remove Demo asks `Remove the demo?` with `This deletes the demo data.`, and the buttons Remove Demo and Cancel. On
   Remove Demo the demo is deleted and the own data opens.

![The demo bar above the Cash Flow Report](screenshots/demo-bar.png)

**Rules.**

- [ ] The demo is the file `demo.db` next to `data.db`. The own database is never written while the demo is open, and
      nothing of the demo goes into it.
- [ ] The welcome question shows only on the launch that created the own database, until it is answered: never on a
      later launch, after a restore, after Remove All Data, or when the app starts on the demo.
- [ ] The app starts on the database it was on when it closed: whether the demo is open is kept in `settings.json`,
      never in a database.
- [ ] Open Demo opens a kept `demo.db` as it is. A demo that cannot be opened, damaged or failing its migrations, is
      deleted and generated again without a question.
- [ ] The demo is generated through the services of the app, as an import is: the [seed data](#seed-data), then
      accounts, statement formats, rules, rates, and stock prices, and then the statements, imported so the rules
      propose and approve their transactions. The transactions of the last three weeks that the rules were not sure
      of stay Pending.
- [ ] The demo runs from January 1 three years before the day it is generated to the day before it. Two demos
      generated on the same day are equal.
- [ ] It is the story of an invented person: first in Ukraine, paid in UAH, then in Czechia, paid in CZK, with cash in
      EUR from a holiday, a dip year between jobs, investments with dividends and taxes, a debt borrowed and one lent,
      transfers, a refund every year, and the fees of the bank and the broker. The accounts left in Ukraine are
      emptied after the move and closed, and every account of a bank or the broker has the balances its statements
      wrote, so Balance Check has something to compare. Every name, number, and amount is
      invented.
- [ ] Rates of every day of the period and the closes of every weekday of the stocks are stored with the demo, so it
      is complete offline. A sync later only adds the days that are missing.
- [ ] While the demo is open, Restore Backup... is disabled, the [scheduled backups](#scheduled-backups) are paused
      (Settings → Backups says `Paused while the demo is open`), Remove All Data removes the demo, and the first step
      of the import of a statement says `This goes into the demo data, which Remove Demo deletes.`
