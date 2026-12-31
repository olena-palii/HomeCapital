# Claude MCP

## Purpose

Lets Claude Desktop read the data of the user, change their classification rules and statement formats, and update the
categories and flags of expenses and incomes through the running app, as the user would: with the checks of the app and
the switches the user set. A version is kept before every change of the rules and the formats. Claude never writes the database file itself.

## Capabilities

- [Add to Claude Desktop](#add-to-claude-desktop): connect Claude Desktop to the app once
- [Instructions for Claude](#instructions-for-claude): how Claude works with the app, and what the keys of the files mean
- [What Claude may use](#what-claude-may-use): the five switches of Settings
- [Read data](#read-data): tables page by page and the summaries of the reports
- [Transaction approval](#transaction-approval): how a transaction was approved or ignored
- [Preview a statement](#preview-a-statement): how a format reads a file, and what its import would do
- [Preview classification](#preview-classification): what a rules file would change before it is imported
- [Replace rules or formats](#replace-rules-or-formats): import a whole rules or formats file
- [Update expenses or incomes](#update-expenses-or-incomes): set a category or flags on many rows at once
- [Versions](#versions): list, read, and restore the kept versions

## Global rules

- [ ] Claude reaches the data only while HomeCapital is open. With the app closed, every tool answers
      `HomeCapital is not open. Open HomeCapital and try again.`, and the next call after the app opens works without
      a restart of Claude Desktop.
- [ ] Claude Desktop lists the tools with their descriptions also while the app is closed.
- [ ] The text of a request and of an answer arrives with every letter as written, in any language and at any size.
- [ ] Claude works on the data that is open: the own data of the user, or the demo while it is open. Get status says
      which.
- [ ] A tool whose switch does not allow it changes nothing and answers which switch it needs:
      `Turned off in HomeCapital: Settings > Claude MCP > Classification Rules needs Write. Ask the user to allow it there.`
- [ ] Claude gives only what a user gives: a statement file, the name of a format, a rules file, a formats file.
      The internal values the import wizard works out are never given or answered.
- [ ] No tool imports a statement, creates or deletes a record, or deletes a version. The only tables a tool writes are
      the rules, the formats, and the categories and flags of expenses and incomes.
- [ ] The confirmation of a change is the permission prompt of Claude Desktop; the app asks nothing.
- [ ] A preview never changes the data of the user and never reaches the network: it runs on a copy of the open
      database in memory, which is thrown away after it.
- [ ] Every call is written to the log with its tool and whether it was refused ([Logging](logger.md)).

---

### Add to Claude Desktop

**Purpose.** Connect Claude Desktop once, without typing paths.

**Workflow.**

1. User opens Settings > Claude MCP.
2. Add to Claude Desktop shows the config and the file of Claude Desktop it goes into.
3. User clicks Copy, adds the config to that file, and restarts Claude Desktop.

**Rules.**

- [ ] The config names the server Home Capital, as Claude Desktop shows it.
- [ ] The config names the app binary, the proxy shipped with the app, and the socket of this data folder, so a
      config copied from one install fits only that install and its data folder.
- [ ] The file is `~/Library/Application Support/Claude/claude_desktop_config.json` on macOS and
      `%APPDATA%\Claude\claude_desktop_config.json` on Windows.
- [ ] Claude Desktop runs the proxy with the app binary as Node (`ELECTRON_RUN_AS_NODE=1`), so no Node install is
      needed.

---

### Instructions for Claude

**Purpose.** Tell Claude how to work with the app safely, and what the files it changes mean, since it cannot read
these docs.

**Workflow.**

1. When Claude Desktop connects, the proxy gives the instructions of the server, also while the app is closed.
2. Claude reads the signs of the amounts in List tables, and the steps of a change in the descriptions of the imports.
3. Before Claude changes a rules or formats file, it reads Describe the rules file or Describe the formats file.

**Rules.**

- [ ] The instructions are short: what HomeCapital keeps, start with Get status, and ask the user to allow a tool
      that is turned off.
- [ ] List tables gives, once, what original amount, amount, and rate match are, and for each table with amounts a
      note on their sign: only a transaction has the sign of the bank (below zero is money out); a record is 0 or
      above, and below zero only as a refund, a return, or a reversal; transfers, investments, crypto investments, and
      debts are never below zero; a start balance and a written balance are below zero for money owed.
- [ ] Each import says, before it: export, read the guide, change only what the user asked, preview, show the user.
      It replaces everything, and the set from before is kept as a version, which a restore undoes.
- [ ] The texts of the tools are terse, to cost Claude few tokens, but spell out the safeguards and the meaning of
      each field in plain words.
- [ ] The instructions and the descriptions name only tools the server has.
- [ ] Describe the rules file explains every key of the rules file of Export, every field of a condition and every
      operator with the values it takes, the values of each table of a result, and the built-in rules. Describe the
      formats file explains every key of the formats file, the filters, the sign rules, who paid a commission, the row
      orders, and every field of a transaction a step maps or sets.
- [ ] Both are built from the lists of the app (fields, operators, tables, types), so they change with them; a key the
      export writes that they do not explain fails a test.
- [ ] Describe the rules file needs Classification Rules: Read; Describe the formats file needs Statement Formats: Read.

---

### What Claude may use

**Purpose.** Let the user decide what Claude reads and changes.

**Workflow.**

1. User opens Settings > Claude MCP.
2. User sets each row of What Claude may use.

**Rules.**

- [ ] Classification Rules, Statement Formats, and Expenses & Incomes are Off, Read, or Write. Write includes Read; Off allows neither.
- [ ] Other Data Tables (every table but the rules, the formats, the expenses, and the incomes) and Reports are Off or Read.
- [ ] A new install has Classification Rules and Statement Formats on Write; Expenses & Incomes, Other Data
      Tables, and Reports on Read.
- [ ] Expenses & Incomes starts as Off for a user who had turned Other Data Tables off before the row existed, as that
      row held them. From the first change of Other Data Tables on, the two rows do not move each other.
- [ ] Only a row the user changed is kept; the others follow the defaults. A row kept by 1.3.0, which kept all four
      rows at every change, stays as it was kept.
- [ ] The switches of the five rows start at one place, so their choices are under one another.
- [ ] A change applies to the next call at once.
- [ ] The switches are kept on the computer, in `settings.json` in the folder of the app, never in the database, so a
      restored backup does not bring them along.

---

### Read data

**Purpose.** Let Claude answer questions about the data.

**Workflow.**

1. Claude lists the tables it may read, with their columns.
2. Claude reads a table one page at a time, with a search, a sort, and a period; or
3. _Alternatively,_ Claude gets the summary of a report page for a period and a default currency.

**Rules.**

- [ ] A page has at most 100 rows, with the total and the number of pages.
- [ ] List tables names the columns a search of each table looks in. A search finds what the search field of the
      page finds; a period keeps the rows of a table with a date by
      that date.
- [ ] Reading expenses or incomes needs Expenses & Incomes: Read, any other table Other Data Tables: Read; a report
      summary needs Reports: Read. The list of tables has only the tables Claude may read, and names a row that is off.
- [ ] A report summary is the one its page shows, for Expenses, Incomes, Taxes & Fees, Investments, Cash Flow,
      Capital, and Debts.
- [ ] Export of the rules and of the formats gives the files Export JSON writes; each needs Read of its own row.

---

### Transaction approval

**Purpose.** Let Claude explain why a transaction is approved or ignored.

**Workflow.**

1. Claude reads the transactions and takes the id of one.
2. Get transaction approval answers its status and every approval that still holds for it.

**Rules.**

- [ ] Each approval has its action, by whom, when, the rules that matched, the record it made, and whether the user
      edited that record after the approval. An action is made (records made, or the transaction ignored), replaced
      (an answer of a review that made new records in place of the old), category (an answer that changed the
      category, with the category of before), or kept (an answer of Keep as is).
- [ ] By whom is manual for the user, auto for auto approval.
- [ ] A pending transaction answers that it is not approved and that its proposal is in the transactions table.
- [ ] It only reads what the app keeps of an approval, as the history of the transaction does; it adds nothing.
- [ ] An unknown transaction answers that it is not found. It needs Other Data Tables: Read. Without Expenses & Incomes:
      Read, an expense or an income it made is only its table and id, and the category of before is left out.

---

### Preview a statement

**Purpose.** Let Claude set up and check a statement format before the user imports a file.

**Workflow.**

1. Claude gives a statement file, by its path on the computer or as its text.
2. Claude names a stored format, gives one as JSON to try, or names none: then the most recently used format that
   fits the file is taken, as the wizard takes it.
3. Preview of the format answers the formats that fit, the steps with how many rows each takes and its first rows,
   the rows no step takes, and the period of the statement.
4. _Alternatively,_ Preview of the import runs the real import on a copy and answers the new transactions, the
   duplicates, the changed operations, the rows that fail with their reason, what the rules propose, and what is
   approved on its own.

**Rules.**

- [ ] A file by its path is read as the wizard reads it: its encoding and separator are found from its bytes.
- [ ] A preview takes exactly one of a file path and a file text; with neither or both it answers which to give.
- [ ] A file and its text give the same preview.
- [ ] A format given as JSON is used for the preview only; it is never saved.
- [ ] A step that [calculates fields](transactions.md#statement-import) also shows the calculated
      values of its first rows, and nothing where one cannot be calculated.
- [ ] A file no format fits answers that, with the header of the file; a named format that does not fit or does not
      exist answers which.
- [ ] The period of an import preview is the first and the last date of the rows, unless Claude gives one.
- [ ] The account of an import preview is the account of the format, unless Claude gives one of the same institution.
- [ ] A file with only a header, or with no row a step takes, is a statement without transactions: both previews
      answer that, and the account it would cover. A file with nothing in it answers `The file is empty`.
- [ ] The import preview of a statement without transactions also answers the period it would cover. As in the import,
      it needs both ends of the period, and an account: the one Claude gives, else the one of the format, else the only
      one the steps set.
- [ ] A file whose rows all fail is not a statement without transactions.
- [ ] Preview of the format needs Statement Formats: Read; Preview of the import also needs Other Data Tables: Read,
      as it answers transactions.
- [ ] After a preview the transactions, the statements, the rates, and the formats of the user are as they were.

---

### Preview classification

**Purpose.** Show what a rules file would change before Claude imports it.

**Workflow.**

1. Claude gives a whole rules file.
2. On a copy, the app replaces the rules with the file.
3. The app answers, for every rule now or in the file, its pending transactions and conflicts now and after.

**Rules.**

- [ ] A rule only in the current set has nothing after; a rule only in the file has nothing now.
- [ ] A file that is not a rules file answers `The file is not a file of rules` and changes nothing.
- [ ] Needs Classification Rules: Read and Other Data Tables: Read.

---

### Replace rules or formats

**Purpose.** Let Claude change the rules or the formats as a whole, the way Import JSON does.

**Workflow.**

1. Claude gives a whole rules file or formats file, usually an export it changed.
2. The app keeps the current set as a version with the source Edits, replaces the set with the file, and keeps the
   new set with the source MCP.
3. The open pages load again.

**Rules.**

- [ ] The replace is whole: a rule or a format not in the file is deleted, the others are added or changed.
- [ ] A file equal to the current set changes nothing and keeps no version.
- [ ] A file that cannot be read changes nothing and keeps no version.
- [ ] Needs Write of its row.

---

### Update expenses or incomes

**Purpose.** Let Claude correct the category and the flags of many expenses or incomes at once.

**Workflow.**

1. Claude reads the table and takes the ids of the rows.
2. Claude shows the user the rows and the change.
3. Claude gives the table, the ids, and the new values; every row gets the same values.
4. The app answers how many rows changed, and the open pages load again.

**Rules.**

- [ ] An expense takes category, mandatory, regular, and subscription; an income takes category and passive. Any other
      field, also one of the other table, is refused with its name, and nothing changes.
- [ ] Rows are chosen only by ids, from 1 to 100 in a call. An id the table does not have is named, and nothing changes.
- [ ] A category is given by its name, in any case. A name that does not exist is refused; it is never created.
- [ ] A value not given stays as it is; with no value at all the call is refused.
- [ ] A linked refund keeps the values of its original ([Refunds](refunds.md)): updating the original updates it too,
      updating only the refund does not, and the answer says how many rows kept their values.
- [ ] A row that already has the values is counted as unchanged. When no row changed, the pages do not load again.
- [ ] There is no undo: no version and no backup is made, and the description of the tool says so. A backup before is
      up to the user ([Data storage](data-storage.md)).
- [ ] Needs Expenses & Incomes: Write.

---

### Versions

**Purpose.** Let Claude undo its own changes, or bring back an earlier set.

**Workflow.**

1. Claude lists the versions of the rules or of the formats, newest first, as Versions shows them.
2. Claude reads the file of a version, or restores it.

**Rules.**

- [ ] A restore keeps the set of before as Edits and the restored set as MCP, as Restore keeps Edits and Restore
      ([Versions](versions.md)).
- [ ] Listing and reading need Read of the row of the kind; a restore needs Write.
- [ ] Versions of rules and of formats share one sequence of ids, so an id names one version of either kind.
- [ ] There is no tool to delete a version.
