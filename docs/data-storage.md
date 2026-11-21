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
