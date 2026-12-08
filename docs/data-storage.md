# Data storage

## Purpose

Grand Capital keeps every piece of user data on the user's own machine,
persists it across launches, and protects it from loss when the app is
upgraded.

## Capabilities

- [Local-only storage](#local-only-storage) — where data lives and what leaves the machine
- [Automatic migrations](#automatic-migrations) — how schema changes apply at startup
- [Snapshots](#snapshots) — copies of the database kept before it changes
- [Backup and restore](#backup-and-restore) — save the database to a file and put a file back in its place
- [Launch restore](#launch-restore) — what a launch offers when it cannot update the database
- [Seed data](#seed-data) — default data a new installation starts with
- [Export and import all data](#export-and-import-all-data) — save every table into a folder and load it back
- [Remove all data](#remove-all-data) — start again with an empty database

## Global rules

- [ ] All user data is stored in a single local file in the operating
      system's per-user application data directory, and no sign-in is
      required.
- [ ] No user data is transmitted off the device. The only outgoing
      requests ask the online rates source for exchange rates, sending
      currency codes and dates (see [Rates](rates.md)).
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
2. The save dialog starts with `grand-capital-{YYYY-MM-DD}-{version}.db`.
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

- [ ] A backup holds every saved change and replaces a file of the same name.
- [ ] A backup opens in the same version, and in every later version: a
      restore applies the schema changes the backup lacks.
- [ ] A restore never changes the chosen file.
- [ ] A backup made with a schema change the running version does not have
      is refused: `This backup was made with a migration this version does
not have: {name}. Restore a backup made before it.`
- [ ] A file without the records of the app's schema changes is refused:
      `This file is not a Grand Capital database.`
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

### Export and import all data

**Purpose.** Bring the records of every table into another database, or edit them in table files, in one step
instead of one file dialog per table.

**Workflow.**

1. User opens File → Export All Data... in the app menu and picks a folder.
2. The app writes one table file per table into the folder and shows how many rows each file got.
3. Later, or in another database, user opens File → Import All Data... and picks the folder.
4. The app imports the files and shows, per file, how many rows were imported, skipped as duplicates, and failed;
   the window then shows the imported data.

**Rules.**

- [ ] The folder gets `rates.csv`, `categories.csv`, `income-categories.csv`, `crypto-currencies.csv`,
      `institutions.csv`, `accounts.csv`, `cards.csv`, `statements.csv`, `transactions.csv`, `stocks.csv`,
      `stock_prices.csv`,
      `expenses.csv`, `incomes.csv`, `dividends.csv`, `investments.csv`, `crypto-investments.csv`, `taxes.csv`,
      `commissions.csv`, `balances.csv`, and `transfers.csv`, and no other file.
- [ ] Links are not part of the folder: an imported fee is linked to no record and an imported refund to no
      original ([Fees](fees.md#all-data), [Refunds](refunds.md#all-data)). Other files of the folder are ignored.
- [ ] A file has every column the import of its table reads; converted amounts and columns the import cannot read
      are left out. Rows are in the order they were added. `statements.csv` has the columns of the page Statements,
      and Import All Data does not read it ([Statements](statements.md#export-and-all-data)).
- [ ] The headers are the column names in title case, such as `Original Amount`. Import reads a header in any
      case, with spaces or underscores, so `original_amount` reads too.
- [ ] A value of a fixed list is written with a capital first letter (`Transfer`, `Atm`, `Buy`, `Equities`); the
      icon of a category is written as stored (`shopping-cart`). Import reads such a value in any case.
- [ ] `income-categories.csv` has a row per year of a category that has a tax rate, with the year and the rate, and
      one row for a category without taxes.
- [ ] `accounts.csv` has a row per start balance of an account, with its date, amount, and currency, and one row
      for an account without start balances ([Accounts](accounts.md#start-balances)).
- [ ] A file can be edited, or imported on its own on the page of its table.
- [ ] An empty table gets a file with the header only.
- [ ] Export overwrites a file of the same name and leaves the other files of the folder alone.
- [ ] Import reads the files in the order above, so a record finds the category, institution, account, or stock it
      names, and a card the account it leads to.
- [ ] Import keeps the stored rows; a row that is already stored is counted as a duplicate by the rules of its
      table.
- [ ] A file missing from the folder is skipped, so removing a file leaves its table out of the import.
- [ ] Failed rows of one file do not stop the other files.
- [ ] A folder with none of the files gives `No data files found in <folder>`; a file that cannot be read or
      written gives an error that names it.
- [ ] Imported rows are marked as imported, whatever their source was. Default currencies are not part of the
      folder.

---

### Remove all data

**Purpose.** Start again with an empty database without reinstalling the app.

**Workflow.**

1. User opens File → Remove All Data... in the app menu.
2. The app asks `Remove all data?` with `Every record, account, institution, category, and rate is deleted. The
current database is kept as a snapshot.`, and the buttons Remove and Cancel.
3. On Remove, the app keeps the database as a snapshot, deletes the data, and every page shows the empty tables.

**Rules.**

- [ ] Every row of every table of the export of all data is deleted, rates included.
- [ ] The built-in rows stay: the institution Cash and the Unknown category of expenses and of incomes. The
      currencies stay, and so do the default currencies.
- [ ] No seed data is loaded after it.
- [ ] When the snapshot cannot be made, nothing is deleted and the app shows why.
- [ ] Remove All Data deletes everything in one step: a failure deletes nothing.
