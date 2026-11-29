# Design — External Fees

Status: Approved (2026-11-29)

## Problem

Some fees are taken before the money reaches any account of the user: the fee of an intermediary bank on an incoming
wire (`1,000` sent, `980` received), the fee a platform keeps before a payout, the tax an employer withholds
(`1,000` gross, `800` received). Such a fee has no account, but a record without an account is Unknown, a record
that waits for its account; and the percent of the fees of an income is worked out against what was received
(`200 / 800 = 25%`) instead of what was paid (`20%`). The user needs a fee that is outside every account without
being Unknown, and a percent against the whole payment.

## Terms

A tax or a commission is **External** when it was taken before the money reached any account of the user. It has no
account and needs none. External is shown and filtered where the account is, next to Unknown, but it is not an
account: it is a flag of the record.

| Record                                | `external` | `account_id` | Account     |
| ------------------------------------- | ---------- | ------------ | ----------- |
| Tax an employer withheld              | yes        | empty        | External    |
| Fee of an intermediary bank           | yes        | empty        | External    |
| Tax a broker withheld on a dividend   | no         | set          | the account |
| The same tax, its account not set yet | no         | empty        | Unknown     |

Unknown stays what it is on all five tables: a record that waits for its account. Expenses, Incomes, and Dividends
have no External.

The **whole amount** of an income or a dividend is what was paid before anything was taken outside the accounts:
the amount of the record plus its External fees that are charges, those with an amount above zero.

## Public interface

### External

`TaxService`, `CommissionService`:

- `create`, `update`, `batchUpdate`, `import` take `external`, optional; a record that does not say so is not
  External.
- An External record has no account: one with an account is rejected under `account_id` with
  `External record cannot have an account`. This also rejects an account set on a stored External record, alone or
  in a batch, unless the same call sets `external` to `false`.
- A refund does not mirror `external`: the refund of an External fee is a record of its own account.
- Filter `account_id?: (number | null | 'external')[]`: `'external'` is the External records; `null` is Unknown,
  the records without an account that are not External; an id is the records on that account. The values are
  alternatives.
- Sorting by `account_id`: Unknown first, then External, then the accounts in their order; descending, the reverse.
- `list` gives an External row no columns of an account, as a row of Unknown.
- `batchValues` gives `external` with the account. Unknown and External are different values: selected records
  that are all External share External, and a selection of both shares no account.
- The account type and institution filters of an account leave out External, as they leave out Unknown.

`TaxService`:

- An External tax is always a withholding tax, whatever was sent when adding, changing, batch updating, or
  importing it. A tax that stops being External keeps `withheld` as it is.

`CommissionService`:

- The institution stays as it is: without an account, Unknown or External, it is optional and follows the rules of
  the type.

### Files

Export, import, and the export and import of all data, on Taxes and Commissions:

- The column `external`, written `Yes` or `No`; in an import a blank cell, or no such column, is no. The account
  columns of an External record are empty.
- An import row that is External and names an account fails with the reason above.
- Duplicates stay as in Record Accounts; `external` is not part of the rule.

### Refunds

`RefundService`, on Taxes and Commissions:

- `candidates` — without a search, a refund with an account is offered the records on that account, of Unknown,
  and External: a tax return that reached a bank account is offered the tax the employer withheld.
- `link` — only a record of Unknown takes the account of the other. An External record never takes one: a refund
  on `Revolut - USD` linked to an External commission leaves the commission External, and a refund of Unknown
  linked to it stays Unknown.

### Fees

`FeeService`:

- `of` gives every item `external`; it is `false` for the hidden fee of a transfer.
- `candidates` and `records`: the account limits as in Record Accounts. An External fee has no account, so it is
  offered the records of any account, and offered to them: the External fee of an intermediary bank is offered to
  an income on `Revolut - USD`.
- The share of a fee among the candidates of an income and a dividend, the half a tax stays below and the tenth
  that puts a small fee first, is measured against the whole amount of the record; an External fee that is not
  linked yet counts in it. A tax of `400` withheld from a payment of `1,000` is offered to the income of `600`:
  `400 / (600 + 400)` is below a half. The share compares amounts of one currency, so only the External fees in
  the currency of the record count in it. The linked External fees of all the listed records are read in one call.
  For a transfer and an investment the share stays as it is.
- `percent`, for an income and a dividend, is the sum of the fees against the whole amount of the record, each
  External fee brought into the chosen currency as any fee is. There is no percent when the whole amount is `0`: a
  reversed income of `-200` with an External tax of `200` has none.

  | Record                         | Fees                                                              | Percent               |
  | ------------------------------ | ----------------------------------------------------------------- | --------------------- |
  | Income `980`                   | External commission `20`                                          | `20 / 1,000 = 2%`     |
  | Income `800`                   | External tax `200`                                                | `200 / 1,000 = 20%`   |
  | Income `780`                   | External tax `200`, External commission `20`, bank commission `5` | `225 / 1,000 = 22.5%` |
  | Dividend `10` on `IBKR - USD`  | Tax `1.50` withheld on `IBKR - USD`                               | `1.50 / 10 = 15%`     |
  | Dividend `10`, account Unknown | Tax `1.50` withheld, account Unknown                              | `1.50 / 10 = 15%`     |

- `percent`, for a transfer and an investment, stays as it is: against the sent amount and the proceeds.
- The hidden fee of a transfer is what vanished without a line of its own, so the External fees linked to the
  transfer are taken out of it: the sent amount at the rate of the sent date, less the received amount, less the
  linked External commissions and taxes that are charges, those with an amount above zero. Each of them is brought
  into the received currency at the stored rate of its own date; without that rate there is no hidden fee. A transfer of `1,000` that arrived as `980` with a linked
  External commission of `20` has no hidden fee and fees of `2%`.

### Pages

Taxes, Commissions:

- Add and Edit: Account stays the first field and required; its list has Unknown, then External, then the accounts.
  On Taxes picking External checks Withholding Tax and disables it; picking anything else enables it again and
  leaves it checked. On Commissions External offers every type, Broker among them, as Unknown does.
- Table and Details: Account shows the account, Unknown muted, or External in a neutral style of its own.
- Filters: Account offers Unknown and External before the accounts; a change of Institution or Account Type keeps
  both when chosen.
- Bulk Update: the Account list has Unknown, to clear the account, and External. It opens with External when every
  selected record is External, and with no account chosen for any other selection without one shared account, as
  today. On Taxes Withholding Tax is checked and disabled while the account of the update is External, picked or
  shared by the selection.
- Import: External, an optional yes / no column.

Incomes, Transfers, Investments, Dividends:

- Fees in the details: an External fee has the tag External.

## Data model

Migration `0024_external_fees.sql`, the one migration of the release:

| table         | column     | type    | notes                     |
| ------------- | ---------- | ------- | ------------------------- |
| `commissions` | `external` | INTEGER | not null, default `false` |
| `taxes`       | `external` | INTEGER | not null, default `false` |

The views `commissions_list` and `taxes_list` are rebuilt with the column. No other table changes.

## Module shape

- `electron/db/schema/commissions.ts`, `taxes.ts` — the column.
- `electron/services/record-accounts.ts` — for a service whose records have `external`: the rule of no account,
  `'external'` in the account filter, and `external` right after the account in a sort by account, so
  `electron/db/query.ts` does not change.
- `electron/services/commissions.ts` — the field `external` and its file column.
- `electron/services/taxes.ts` — the field `external`, its file column, and an External tax always withheld.
- `electron/services/refunds.ts` — External among the candidates of a refund with an account; no copy of an account
  onto an External record in `link`.
- `electron/services/fees.ts` — `external` of an item, the whole amount of an income and a dividend in `percent`
  and in the share of a candidate, and the External fees taken out of the hidden fee.
- `src/pages/recordAccount.tsx` — the choice External: its option, its value in the account query and in what a
  form sends, and its label in the table and the details.
- `src/pages/accountFilters.tsx`, `src/pages/offeredAccounts.ts` — several choices that are not accounts, Unknown
  and External, in place of the one.
- `src/pages/CommissionsPage.tsx`, `src/pages/TaxesPage.tsx` — External in the form, the filter, Bulk Update, and
  the import; on Taxes also Withholding Tax checked and disabled for External.
- `src/components/data/FeesSection.tsx` — the tag External.

No new domain folder.

## Boundaries

- Every boundary of Record Accounts holds: `AccountService` never knows the record services, `FeeService` only
  reads accounts, and `RefundService` copies an account only through `update` of the service of the table.
- Unknown stays a record that waits for its account, on all five tables.
- New rule: External is never a row of `accounts`. It is a flag of a tax or a commission that has no account, and
  an External tax is always withheld; both are enforced in the services for create, update, batch update, and
  import.
- New rule: a fee is counted once. What an External fee linked to a transfer took is not in the hidden fee.
- One migration per release.
- The behavior goes to `docs/commissions.md`, `docs/taxes.md`, `docs/fees.md`, `docs/refunds.md`, and
  `docs/design/user-interface.md`.
