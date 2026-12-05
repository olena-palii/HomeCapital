# Banks & Brokers

## Purpose

Keep one list of the places where money is held and who charges fees: banks, brokers, and crypto exchanges, plus the
built-in Cash.
Accounts belong to an institution, and dividends and investments point at their broker.

## Capabilities

- [Single-institution CRUD](#single-institution-crud) — add, update, delete one at a time
- [List and browse](#list-and-browse) — sort, filter by kind, search, paginate
- [Batch delete](#batch-delete) — delete many institutions in one call
- [Export](#export) — export selected institutions as a table with chosen columns
- [Import](#import) — load institutions from a table file, row by row
- [Cash](#cash) — built-in institution of money held outside any bank or broker
- [Picking an institution](#picking-an-institution) — the lists the fields of the records offer
- [Related records](#related-records) — the accounts, commissions, dividends, and investments that point at an institution

## Global rules

- [ ] An institution has a name and a kind. A broker also has a code, its ticker code; a bank and a crypto exchange
      have none.
- [ ] Names are required, up to 100 characters, and unique regardless of case, surrounding spaces, and singular or
      plural, as for [expense categories](categories.md#global-rules). The page shows a clash as "Duplicate entry".
- [ ] The kind is `bank`, `broker`, or `exchange`, a crypto exchange. Any other value is rejected with
      `Invalid kind: <value>. Expected format: bank | broker | exchange`.
- [ ] A crypto exchange is where [crypto investments](crypto-investments.md) are made. Like a bank, it has accounts
      and cards of money.
- [ ] The code is up to 10 characters, stored in capitals without surrounding spaces, and unique ignoring case when
      set: `ibkr` is stored as `IBKR`, and a second `Ibkr` is a "Duplicate entry". A broker
      without a code is rejected with `Code is required`.
- [ ] A code given to a bank or a crypto exchange is not stored, and a broker that becomes one loses its code.
- [ ] An institution that records point at cannot be deleted; the reason is
      `Institutions with related records cannot be deleted.`
- [ ] A new installation has the broker Interactive Brokers with the code `IBKR`. It can be changed or deleted like any
      other institution.
- [ ] Institutions do not depend on the year.

## Shared concept: selection model

Batch delete and export pick their institutions as described in the
[selection model of Categories](categories.md#shared-concept-selection-model).

---

### Single-institution CRUD

**Purpose.** Let the user add, update, and delete one institution at a time.

**Workflow.**

1. User adds the bank Monobank.
2. User adds the broker XTB with the code `XTB`.
3. User changes the kind of XTB to bank; it works while no record needs XTB as a broker, and XTB loses its code.

**Rules.**

- [ ] Update accepts a partial set of fields; fields not included keep their current values.
- [ ] A broker that dividends, investments, or Broker commissions point at cannot become a bank; the reason names its
      code: `IBKR has dividends, investments, or broker commissions, so it must stay a broker.`
- [ ] A bank that ATM or Banking commissions point at cannot become a broker; the reason names it:
      `Monobank has ATM or banking commissions, so it must stay a bank.`
- [ ] A crypto exchange that crypto investments point at cannot become a bank or a broker; the reason names it:
      `Binance has crypto investments, so it must stay a crypto exchange.`
- [ ] An institution that records point at is kept when deleted, with the reason above.

---

### List and browse

**Purpose.** Let the user find and review institutions.

**Rules.**

- [ ] Listing is sorted by name ascending by default; sort supports kind, name, and code, in either order.
- [ ] The kind filter accepts any of banks, brokers, and crypto exchanges; selecting none shows every institution.
- [ ] Search is a partial, case-insensitive match on the name and the code.
- [ ] Pagination and empty results behave as for [Categories](categories.md#list-and-browse).

---

### Batch delete

**Purpose.** Delete many institutions in a single call.

**Rules.**

- [ ] Selection follows the [shared selection model](#shared-concept-selection-model).
- [ ] Institutions that records point at are kept and the others are deleted; each kept institution is reported by
      name with the reason, so the app can say "Cannot delete 2 institutions: Interactive Brokers, XTB."
- [ ] Institutions are not changed in bulk: a batch update is rejected with `Batch update is not supported`.

---

### Export

**Purpose.** Export institutions as a table with chosen columns.

**Rules.**

- [ ] Columns can be `name`, `code`, and `kind`; the kind is written with a capital letter (`Bank`, `Broker`,
      `Exchange`), and an institution
      without a code has an empty code.
- [ ] The file is saved as `institutions-{today}.csv`.
- [ ] An export can be imported back as is.

---

### Import

**Purpose.** Bulk-add institutions from a table file.

**Rules.**

- [ ] `Name` and `Kind` are required. `Code` is required for a broker row and not read for a row of another
      kind.
- [ ] The kind is read ignoring case: `Broker` is `broker`. A row with another kind, `cash` included, fails with the
      reason of the [global rules](#global-rules).
- [ ] A row whose name or code is already stored, or appears earlier in the file, is a duplicate and skipped.
- [ ] Rows are validated one by one and the result is reported, as for [Categories](categories.md#import).

---

### Cash

**Purpose.** Give money held outside any bank or broker an institution of its own, outside the user's list.

**Rules.**

- [ ] Every installation has the built-in institution Cash, of its own kind `cash`, without a code.
- [ ] Cash is not listed, counted, matched by a filter or a search, selected, or exported.
- [ ] Cash cannot be changed or deleted: `Cash is an immutable built-in institution`.
- [ ] No institution can take the name Cash, in any case or number: `Cash is a built-in institution name`. An imported
      row named Cash is a duplicate.

---

### Picking an institution

**Purpose.** Offer the right institutions where a record points at one.

**Rules.**

- [ ] The list has Cash first, then every other institution A→Z by name.
- [ ] A field that takes some kinds only lists only those kinds; the broker of a dividend lists brokers only, without
      Cash; the institution of a commission lists banks for ATM and Banking, and brokers for Broker.

---

### Related records

**Purpose.** Show which records point at an institution, the records that keep it from being deleted.

**Rules.**

- [ ] The related records of an institution are its accounts (how many), then its commissions, its dividends, and its
      investments (how many of each, and their original currencies A→Z).
- [ ] Records of every year are counted.
- [ ] A table without such records is left out; an institution nothing points at, or an unknown id, has no related records.
