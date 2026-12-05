# Data storage

## Purpose

Grand Capital keeps every piece of user data on the user's own machine,
persists it across launches, and protects it from loss when the app is
upgraded.

## Capabilities

- [Local-only storage](#local-only-storage) — where data lives and what leaves the machine
- [Automatic migrations](#automatic-migrations) — how schema changes apply at startup
- [Crash recovery](#crash-recovery) — restoring an unreadable database from a backup
- [Seed data](#seed-data) — default data a new installation starts with
- [Export and import all data](#export-and-import-all-data) — save every table into a folder and load it back

## Global rules

- [ ] All user data is stored in a single local file in the operating
      system's per-user application data directory, and no sign-in is
      required.
- [ ] No user data is transmitted off the device. The only outgoing
      requests ask the online rates source for exchange rates, sending
      currency codes and dates (see [Rates](rates.md)).
- [ ] Log files are stored locally in the operating system's standard
      logs folder and are never sent anywhere; they may contain user data (see [Logging](logger.md)).
- [ ] After a successful launch, no backup file remains in the data
      directory.

---

### Local-only storage

**Purpose.** Keep financial data on the user's machine and persist it
across sessions.

**Workflow.**

1. User installs Grand Capital and launches it for the first time. The app
   creates an empty database in the per-user data directory and opens the
   main window.
2. User adds data and closes the app.
3. On the next launch — or after restarting the machine — all data is still
   there.

**Rules.**

- [ ] Data entered in one session is still present in the next session,
      including after the app or the machine is restarted.

---

### Automatic migrations

**Purpose.** Apply schema changes on startup so the user never runs a manual
upgrade step, and never continues with half-migrated data.

**Workflow — success.**

1. User installs a new version that ships with schema changes.
2. On launch, the app backs up the database.
3. The app applies each change in its own transaction.
4. All changes succeed — the backup is removed and the main window opens.

**Workflow — failure.**

1. A change cannot be applied cleanly on this user's data.
2. The app restores the database from the backup.
3. The app shows a native error dialog with the failure reason and quits.
4. The user re-opens the previous version; their data is intact.

**Rules.**

- [ ] When a new version of the app ships with schema changes, those changes
      are applied automatically on the next launch with no manual step from
      the user.
- [ ] Each schema change is applied inside a single transaction.
- [ ] Before any schema change is applied, the app creates a backup copy of
      the database. On success the backup is removed; on failure the database
      is restored from the backup.
- [ ] If a schema change fails and cannot be rolled back cleanly, the app
      shows a native error dialog with the failure reason and refuses to
      launch — the user is never dropped into a partially migrated state.
- [ ] If migration fails on a first launch — before any database existed —
      no partial database file is left on disk.
- [ ] If restoring from the backup itself fails, the backup file is
      preserved and its path is included in the error dialog so the user
      can recover manually.

---

### Crash recovery

**Purpose.** Survive a previous launch that left the main database unreadable
(e.g. power loss) or an external event that removed the main database file
(e.g. the user or a sync tool deleting it) while a backup is still present.

**Workflow.**

1. The main database file is unreadable or missing, but a backup from a
   previous launch still exists.
2. On the next launch, the app detects the unreadable or missing file.
3. The app restores the backup before doing anything else and proceeds
   normally.

**Rules.**

- [ ] If the main database file is unreadable or missing at startup and a
      backup from a previous launch exists, the app restores the backup
      automatically before continuing.
- [ ] A backup left behind by a prior unsuccessful launch is not overwritten
      on the next launch — it remains available for recovery until a launch
      succeeds.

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
- [ ] Fixed catalogs every installation needs (such as the currency list
      and the built-in Unknown category) are not seed data: they are part of
      the schema changes and reach existing installations too.

---

### Export and import all data

**Purpose.** Keep a copy of everything the user entered, and bring it into another database, in one step instead
of one file dialog per table.

**Workflow.**

1. User opens File → Export All Data in the app menu and picks a folder.
2. The app writes one table file per table into the folder and shows how many rows each file got.
3. Later, or in a new database, user opens File → Import All Data and picks the folder.
4. The app imports the files and shows, per file, how many rows were imported, skipped as duplicates, and failed;
   the window then shows the imported data.
5. _Alternative, in a development run only:_ File → Import and Replace All Data asks to confirm, deletes the stored
   records, and imports the folder.

**Rules.**

- [ ] The folder gets `rates.csv`, `categories.csv`, `income-categories.csv`, `crypto-currencies.csv`,
      `institutions.csv`, `accounts.csv`, `stocks.csv`, `stock_prices.csv`, `expenses.csv`, `incomes.csv`,
      `dividends.csv`, `investments.csv`, `crypto-investments.csv`, `taxes.csv`, `commissions.csv`, `balances.csv`,
      and `transfers.csv`.
- [ ] The folder also gets `refs_commissions.csv` and `refs_taxes.csv`: which record each commission and each tax
      is linked to, by the row numbers of both in their files ([Fees](fees.md#all-data)), and `refs_refunds.csv`:
      which record each refund gives back ([Refunds](refunds.md#all-data)). Import reads them after
      every table and shows how many links were made and how many failed. A row moved or removed in a file by hand
      changes the rows the links name.
- [ ] A file has every column the import of its table reads; converted amounts are left out and computed again on
      import. Rows are in the order they were added.
- [ ] `income-categories.csv` has a row per year of a category that has a tax rate, with the year and the rate, and
      one row for a category without taxes.
- [ ] A file can be edited, or imported on its own on the page of its table.
- [ ] An empty table gets a file with the header only.
- [ ] Export overwrites a file of the same name and leaves the other files of the folder alone.
- [ ] Import reads the files in the order above, so a record finds the category, institution, account, or stock it names.
- [ ] Import keeps the stored rows; a row that is already stored is counted as a duplicate by the rules of its
      table.
- [ ] A file missing from the folder is skipped, so removing a file leaves its table out of the import.
- [ ] Failed rows of one file do not stop the other files.
- [ ] A folder with none of the files gives `No data files found in <folder>`; a file that cannot be read or
      written gives an error that names it.
- [ ] Importing an exported folder into an empty database and exporting again gives the same files.
- [ ] Imported rows are marked as imported, whatever their source was. Default currencies are not part of the
      folder.
- [ ] Import and Replace All Data deletes the records of every table before the import; rates are deleted only when
      the folder has `rates.csv`. Stock prices are deleted with their stocks, also when the folder has no
      `stock_prices.csv`. The built-in Unknown categories stay.
- [ ] When a file of the folder cannot be read, Import and Replace All Data deletes nothing.
- [ ] Import and Replace All Data with a folder that has none of the files deletes the records and keeps the
      rates, so an empty folder gives an empty database.
- [ ] Import and Replace All Data is not in the menu of an installed app.
