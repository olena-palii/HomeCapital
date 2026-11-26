# Plan: Account Lookup

Status: Approved (2026-11-26)

## Reference

[design-2026-11-26-05-20-account-lookup.md](../design/design-2026-11-26-05-20-account-lookup.md)

## Behaviors to test

### Lookup

1. finds the account of an institution and name with exactly the given last four digits, and the one without digits
   when none are given, also when another account of that institution and name exists →
   tests/unit/accounts/accounts.lookup.test.ts
2. criteria without any part are rejected with `Account is required` → tests/unit/accounts/accounts.lookup.test.ts
3. finds the only account that matches every given part: by name alone, by institution alone, by last four digits
   alone, by type with an institution → tests/unit/accounts/accounts.lookup.test.ts
4. of several matching accounts it gives the only active one → tests/unit/accounts/accounts.lookup.test.ts
5. compares ignoring case and surrounding spaces, takes an institution by its name or by the code of a broker, and
   reads the last four characters of a full card number or IBAN → tests/unit/accounts/accounts.lookup.test.ts
6. does not compare last four digits for an account of Cash → tests/unit/accounts/accounts.lookup.test.ts
7. no match is rejected with `Couldn't find the account by ...`, naming only the given parts in the order institution,
   type, name, last 4 digits, as written → tests/unit/accounts/accounts.lookup.test.ts
8. several matches with none or several active are rejected with `Several accounts match ...` →
   tests/unit/accounts/accounts.lookup.test.ts
9. a given type that differs from the type of the account of that institution, name, and digits finds no account →
   tests/unit/accounts/accounts.lookup.test.ts
10. the role is used in the messages: `Couldn't find the from account by ...`, `Several from accounts match ...` →
    tests/unit/accounts/accounts.lookup.test.ts

### Import of balances

11. a row finds its stored account by institution, account name, and last four digits, and is imported →
    tests/unit/balances/balances.import.test.ts
12. a row whose account is not found fails with the message of the lookup under the account, is listed among the
    failed rows, and adds neither an account nor an institution → tests/unit/balances/balances.import.test.ts
13. a row without `account` is imported when its other cells name one account; a row with no account cell filled
    fails with `Account is required` → tests/unit/balances/balances.import.test.ts
14. a row that matches several accounts fails with `Several accounts match ...` →
    tests/unit/balances/balances.import.test.ts
15. two rows that name the same stored account by different parts, with the same date, amount, currency, and
    description, are one balance and its duplicate → tests/unit/balances/balances.import.test.ts
16. the import fields are `date`, `original_amount`, `original_currency` required, and `institution`, `account_type`,
    `account`, `last_four`, `description` optional → tests/unit/balances/balances.import.test.ts
17. an export with the columns that name the account is imported back into the same accounts (kept, with stored
    accounts) → tests/unit/balances/balances.import.test.ts
18. a row in another currency than the currency of its found account fails (kept) →
    tests/unit/balances/balances.import.test.ts

The tests of rows that add an account or an institution, and of a blank institution read as Cash, are removed with
that behavior. `tests/unit/transfer/transfer.test.ts` keeps pinning that an exported folder imports back with its
balances.

### Docs, in the commits of the behaviors they describe

- `docs/balances.md`, `docs/accounts.md`, `docs/design/user-interface.md` where it names the import fields of
  Balances.
- Version 0.28.0 and changelog at the end, with the update-changelog skill.

## Out of scope

- Transfers, and the roles `from account` and `to account` in an import.
- The import of Accounts itself, which keeps adding the institution a row names.
- Records other than balances that add what an import names (stocks, categories, countries).
