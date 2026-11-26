# Design: Account Lookup

Status: Approved (2026-11-26)

## Problem

An import of balances adds an account, and its institution, whenever a row names one the app does not have, so a typo
in a file leaves accounts nobody asked for among the real ones. An import has to find the account of a row among the
stored accounts by whatever the row says about it, and fail the row when it cannot.

## Public interface

### `AccountService.lookup` (`electron/services/accounts.ts`)

Replaces `find` by parts, `findByLabel`, and the adding of accounts for another service's import.

```ts
/** What a file row says about an account; every part is optional. */
type AccountCriteria = {
  /** The name of an institution, or the code of a broker. */
  institution?: string | null;
  /** `Account` or `Card`. */
  type?: string | null;
  name?: string | null;
  /** Four digits, or a longer number whose last four characters are read. */
  last_four?: string | null;
};

class AccountService {
  /**
   * The stored account the criteria name.
   * @param criteria - the parts a row gives; a blank part is not given.
   * @param role - what the account is in the message: `account`, later `from account` and `to account`.
   * @returns the account, or the issue to report under the row.
   */
  lookup(criteria: AccountCriteria, role?: string): Result<AccountDto>;
}
```

Rules, the first that gives an account:

1. No part is given: `Account is required`.
2. Institution and name are given: the account of that institution and name whose last four digits are exactly the
   given ones, none when they are not given, and whose type is the given one when a type is given. This is how an
   exported row names its account, so an exported file finds the same accounts.
3. The accounts that match every given part. Exactly one: that account. Several, and exactly one of them active: the
   active one.
4. No account matches: `Couldn't find the account by institution=Monobank, name=Blak`. Several match and rule 3
   chose none: `Several accounts match institution=Monobank, name=Black`.

Comparing:

- Every part is compared ignoring case and surrounding spaces.
- The institution matches by its name or, for a broker, by its code.
- The last four digits are the last four characters of the cell, as `lastFourOf` reads them. The last four digits of
  a row whose institution is Cash are not read.
- A message names only the given parts, in the order `institution`, `type`, `name`, `last 4 digits`, each as the row
  wrote it.

Nothing is added: neither an account nor an institution.

### `BalanceService` import

- Import reads `date`, `original_amount`, `original_currency` (required) and `institution`, `account_type`, `account`,
  `last_four`, `description` (optional). `account` is no longer required: any part that names one account is enough.
- The account of a row is the account `lookup` gives for its four cells. A row whose account is not found fails with
  the issue of `lookup` under the account, and is listed among the failed rows.
- An import adds no accounts and no institutions; its result reports none as created.
- Two rows are the same balance when they name the same stored account, whatever parts each of them gives.
- Export is unchanged: `institution`, `account`, `account_type`, `last_four` hold every part of the account, so an
  exported file imports back as is.

The dialog, bulk update, and the list of Balances are unchanged: they take the account by its id.

## Data model

No change.

## Module shape

```
electron/
  services/accounts.ts    # lookup; find by parts, findByLabel, accountRefLabel, and createImported by label go
  services/balances.ts    # import reads the account through lookup; the account field no longer adds accounts
```

No new folder.

## Boundaries

- [electron/README.md](../../electron/README.md): services return `Result`; a field that points at another table
  resolves its label through the service of that table, so only `AccountService` knows how an account is found.
- New rule: an import never adds an account. A service whose import names accounts (Balances now, Transfers next)
  goes through `AccountService.lookup` and reports its issue.
- The import of Accounts itself is unchanged: a row of `accounts.csv` adds an account, and an institution it names.
- Import of all data is unchanged: accounts are read before the records that point at them.
- Behavior goes to [balances.md](../balances.md) and [accounts.md](../accounts.md).
- Later releases, not here: Transfers, which looks up the account of each side with the roles `from account` and
  `to account`.
