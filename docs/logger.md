# Logging

## Purpose

Keep a record of important events and failures on the user's machine, so
problems that the app handles quietly or that make it crash can be
investigated afterwards.

## Capabilities

- [Launch log](#launch-log) — what each launch records
- [Open logs folder](#open-logs-folder) — find the log files from the app menu
- [Crash handling](#crash-handling) — what happens when the app hits an unexpected error

## Global rules

- [ ] Each launch writes its own log file, named after the date and time
      the app started.
- [ ] Only the 30 most recent log files are kept; older ones are removed
      when the app starts. Other files in the logs folder are not touched.
- [ ] Each line shows the date and time, the level (error, warning, or
      info), and the message.
- [ ] Log files are stored locally and are never sent anywhere. They may
      contain user data.
- [ ] A failure to write the log (for example, a full disk) never stops
      the app.
- [ ] Errors are also printed to the console of the terminal the app was
      started from.

---

### Launch log

**Purpose.** Show what the app did at startup and which failures it worked
around.

**Workflow.**

1. User launches the app.
2. The app starts a new log file and records the version and platform.
3. The app records whether the database was created or found, whether
   new schema changes were applied, and whether seed data was loaded.
4. While the user works, the app records the user's actions, failed online
   requests, finished rate and stock price syncs, and backups.

**Rules.**

- [ ] A new database is recorded as created; an existing one as found,
      with its location.
- [ ] Startup records either that schema changes were applied or that
      there were none to apply.
- [ ] A launch that cannot update the database is recorded as a warning
      with the reason; a database restored at startup is recorded with the
      file it was restored from.
- [ ] Each seed file that loads is recorded with its counts; rows rejected
      by validation are recorded as a warning; a seed file that fails to
      load is recorded as an error with technical details.
- [ ] When the database already existed, startup records that seed data
      was skipped.
- [ ] A failed online request is recorded as a warning with its kind of
      failure and the cooldown it started (see
      [Online requests](online-requests.md)). Requests refused during a
      cooldown are not recorded.
- [ ] Each finished rate sync is recorded with the number of rates added
      and the number of currency pairs that failed; each finished stock price
      sync with the number of prices added and the number of stocks that
      failed.
- [ ] An action of the user is recorded once, with a short form of what it
      was given and what it answered; the reads the pages make on their own
      are not recorded. A failed call is recorded as an error with technical
      details.
- [ ] A backup, a restore, a scheduled backup, Export All Data, and Remove
      All Data are recorded; a failed scheduled backup as a warning with its
      reason.
- [ ] Every call of Claude ([Claude MCP](claude-mcp.md)) is recorded with its
      tool, and with the reason when it was refused; where the app listens for
      Claude is recorded at the start.

---

### Open logs folder

**Purpose.** Let the user reach the log files without knowing where they
are stored.

**Workflow.**

1. User opens Help → Open Logs Folder in the app menu.
2. The folder with the log files opens in the file manager.

**Rules.**

- [ ] The menu item works even when the app window has crashed.
- [ ] The logs folder is the operating system's standard location for app
      logs (on macOS, `~/Library/Logs/home-capital`; those of Grand Capital, the name
      before 1.0.0, move there at the first start).

---

### Crash handling

**Purpose.** Leave a trace of unexpected errors instead of failing
silently.

**Workflow.**

1. An unexpected error happens in the app's background process.
2. The app records the error with technical details.
3. The app shows an error dialog and quits.

**Rules.**

- [ ] The app does not keep running after an unexpected error in its
      background process, since its state is unknown.
- [ ] A crash of the app window is recorded with its reason.
- [ ] Errors reported by the app window are recorded with where they
      happened.
