# Design: Transfers

Status: Approved (2026-11-26)

## Problem

Money moves between the user's own accounts, to and from cash, and between currencies, and the app records none of
it: a withdrawal at an ATM, a top-up of an account, an exchange of cash, a transfer from one bank to another. These
moves have to be recorded as what they are, not as expenses or incomes, with what was sent and what was received
each kept and converted on its own, so the fees they carry can later be linked to them and the money lost on a
conversion can be shown.

## Public interface

### `TransferService` (`electron/services/transfers.ts`)

The methods of a record service (`get`, `list`, `create`, `update`, `delete`, `batchUpdate`, `batchValues`,
`batchDelete`, `export`, `import`, `originalCurrencies`, `options`), plus `candidates`, `merge`, and `split`.

A transfer has a type and one or two sides: the outgoing side (what was sent from an account) and the incoming side
(what was received on an account). A side that is not known, such as the other side of a row of a bank statement,
does not exist. Callers see a transfer as one flat record:

```ts
type TransferType = 'transfer' | 'atm' | 'fx';
type TransferDto = {
  id: number;
  type: TransferType;
  /** The outgoing side; all five are none when the transfer has no outgoing side. */
  from_account_id: number | null;
  sent_date: string | null;
  sent_amount: number | null;
  sent_currency: string | null;
  sent_description: string | null;
  /** The incoming side; all five are none when the transfer has no incoming side. */
  to_account_id: number | null;
  received_date: string | null;
  received_amount: number | null;
  received_currency: string | null;
  received_description: string | null;
};
/** A row of the list. */
type TransferListRow = TransferDto & {
  /** The sent date, or the received date of a transfer without an outgoing side. */
  date: string;
  /** The accounts as text: `Monobank - Black •• 1234`. */
  from_account: string | null;
  to_account: string | null;
  /** With a default currency: each amount converted into it, and how its rate was found. */
  currency?: string;
  sent_converted?: number | null;
  sent_rate_match?: RateMatch | null;
  received_converted?: number | null;
  received_rate_match?: RateMatch | null;
};
/** One total: the sum of the converted amounts of the sides it counts, and how many it counts. */
type TransferTotal = ListSummary & { count: number };
type TransferSummary = { sent: TransferTotal; received: TransferTotal };
/** What a bulk update did: the transfers changed, and those kept as they were because a rule rejected the change. */
type TransferBatchResult = { updated: number; rejected: number };

class TransferService {
  /**
   * The one-sided transfers a one-sided transfer can be merged with.
   * @param id - a transfer with one side.
   * @param search - text to look for in the date, the amount, the description, and the account; lifts the limits
   * of days and of the amount.
   * @returns transfers with the other side only, closest amount first; `approx_amount` is the amount of one in
   * another currency, in the currency of the transfer.
   */
  candidates(id: number, search?: string): Result<(TransferListRow & { approx_amount: number | null })[]>;
  /** Makes one transfer of an outgoing and an incoming one-sided transfer; the other record is deleted. */
  merge(id: number, otherId: number): Result<TransferDto>;
  /** Makes two one-sided transfers of a transfer with both sides. */
  split(id: number): Result<{ from: TransferDto; to: TransferDto }>;
}
```

Rules of a transfer:

- A transfer has at least one side: `A transfer needs at least one side`.
- Every side has an account, a date, an amount, and a currency; its description is optional. A missing one is
  rejected under its own field: `From account is required`, `Sent date is required`, `Received amount is required`.
  An amount is greater than 0: `Sent amount must be greater than 0`.
- An account is any account of [Accounts](../accounts.md), of Cash too. A side whose account has a currency takes
  that currency; another one is rejected under the currency of that side, as for a balance
  (`UAH Account is selected`).
- With both sides: the received date is not before the sent date (`Received date cannot be before the sent date`),
  in one currency the received amount is not greater than the sent amount
  (`Received amount cannot be greater than the sent amount`), and the two accounts may be the same account only when the two currencies differ, as for cash exchanged at an
  exchange office (`From and to accounts are the same`).
- The type is `transfer`, `atm`, or `fx`; any other value is rejected with
  `Invalid type: <value>. Expected format: transfer | atm | fx`. With both sides a `transfer` is in one currency
  (`A transfer between two currencies is an FX`) and an `fx` in two (`An FX transfer needs two currencies`); an
  `atm` and a transfer with one side take any currencies. These issues belong to no field. A new transfer whose
  type is not given is an `fx` for two currencies, else a `transfer`.
- A transfer of type `atm` moves money between an account of Cash and another account. With both sides, one account
  is of Cash and the other is not: two accounts of Cash are rejected with
  `An ATM transfer needs a bank account on one side`, two accounts that are not of Cash with
  `An ATM transfer cannot have two bank accounts`. These issues belong to no field. With one side, its account is
  any account.
- `update` takes a partial set of fields. Sending every field of a side as none removes that side; the rules above
  are checked against the transfer as it is after the change.
- An account with transfers on either side cannot be deleted; it lists its transfers among its related records.
- Each side is kept converted into every default currency, by its own date, amount, and currency.

List:

- A date range keeps a transfer when its sent date or its received date is in the range.
- Filters: types, accounts, institutions, and types of account (a transfer matches by the account of either side), `sides` (`both`: two sides;
  `one`: one side), `has` (the transfers that have the given side), and currencies (a transfer matches when one
  of them is the currency of either side).
- Search looks at the dates, the amounts, and the descriptions of both sides.
- The default order is `date`, newest first.
- With a currency, the summary has two totals over the matching transfers. `sent` counts the outgoing sides whose
  sent date is in the date range; `received` counts the incoming sides whose received date is in it. Each has the
  sum of the converted amounts, the number of sides counted, and how many of them could not be converted.

Bulk update changes the type, the from account, and the to account. Every selected transfer the change can be made
to is changed; a transfer is kept as it was when it has no side for the given account, or when the result breaks a
rule of a transfer. The answer is a `TransferBatchResult`.

How the cases of the user are recorded:

| Case                                 | Transfer                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------ |
| Between own accounts, one currency   | both sides with the same amount and currency; type transfer              |
| Between own accounts, two currencies | both sides, each with its amount and currency; type fx                   |
| Cash withdrawn at an ATM             | sent from the bank account; received on a Cash account when tracked; atm |
| Cash put on an account               | received on the bank account; sent from a Cash account when tracked; atm |
| Cash exchanged                       | both sides on the same Cash account, in two currencies; type fx          |
| A row of a statement                 | the one side of the account of the statement                             |

Merging and splitting:

- `candidates` of a transfer with only an outgoing side are the transfers with only an incoming side received from
  its sent date to 10 days after it; of a transfer with only an incoming side, the transfers with only an outgoing
  side sent from 10 days before its received date to that date. The amount of a candidate is within 10% of the
  amount of the transfer; an amount in another currency is compared in the currency of the transfer, by the stored
  rate of the date of the candidate, and a candidate without a stored rate is not one. With `search`, the limits of
  10 days and of 10% are lifted; money still never arrives before it left, and in one currency the received amount
  is never above the sent one. A transfer with both sides has no candidates.
- Candidates are ordered by how close their amount is, a candidate without a stored rate last; then by how close
  the date is.
- `merge` takes one transfer with only an outgoing side and one with only an incoming side, in either order. The
  record with the earlier date is kept, the one with the smaller id when the dates are equal; the side of the other
  record moves to it, and the other record is deleted. Each side keeps its account, date, amount, currency, and
  description. The type of the merged transfer follows its accounts and currencies: an `atm` between an account of
  Cash and another one, else an `fx` when the currencies differ, else a `transfer`.
- Rejected: two transfers of the same side or the transfer itself
  (`A transfer is merged with a transfer of the other side`), a transfer with both sides
  (`Transfer has both sides`), an id no transfer has, and a result that breaks a rule of a transfer.
- `split` undoes a merge: the incoming side moves to a new transfer of the same type. A transfer with one side is
  rejected (`Transfer has one side`).
- Merge and split each run in one transaction.

Export and import:

- Export columns: `type`, `from_institution`, `from_account_type`, `from_account`, `from_last_four`, `sent_date`,
  `sent_amount`, `sent_currency`, `sent_description`, `to_institution`, `to_account_type`, `to_account`,
  `to_last_four`, `received_date`, `received_amount`, `received_currency`, `received_description`,
  `sent_converted`, `received_converted`, `currency`. The four columns of a side hold every part of its account, so
  an exported file imports back as is.
- Import reads every exported column except `sent_converted`, `received_converted`, and `currency`; each is
  optional as a column.
- A row may also give one side by the columns of no side, as a row of a bank statement does: `date`, `amount`,
  `amount_currency`, `description`, `institution`, `account_type`, `account`, `last_four`. Its `direction`
  (`outgoing` or `incoming`) says which side they are, and the sign of the amount is then dropped; without a
  direction an amount that is negative or zero is outgoing, any other incoming. Any other direction is rejected
  with `Invalid direction: <value>. Expected format: outgoing | incoming`.
- A row has a side when any cell of that side is not blank; the side then follows the rules of a side. A row with no
  side fails with `A transfer needs at least one side`.
- The account of a side is the account `AccountService.lookup` gives for its four cells, with the roles
  `from account` and `to account`. A side whose cells name no account, or several, fails the row with the issue of
  `lookup`: `Couldn't find the from account by institution=Monobank, name=Blak`; each side reports its own issue.
  Nothing is added.
- Two transfers are the same when the type and every value of both sides match, whatever parts name the accounts;
  identical rows are counted, as for dividends.

Other services:

- `YearService` takes its years from the dates of the sides.
- `RateService` takes the sides as a source of the rates it needs.
- The service of all data writes and reads `transfers.csv`, after `balances.csv`. An exported folder imported into
  an empty database gives the same transfers.
- `AccountService`: transfers among the related records of an account; an account with transfers is kept.

### IPC

`window.api.transfers`: the record methods, `originalCurrencies`, `options`, `candidates`, `merge`, and `split`.
The export and import of all data move from `window.api.transfer` to `window.api.dataTransfer`.

### Pages

- **Transfers** (new; menu section Accounts, after Balances; icon `Repeat2`; depends on the year).
  - Total: two blocks, as on Investments. "Total Sent" has the sum of the sent amounts, the count
    "{N} outgoing transfer / transfers" at the top right, the unconverted warning, and the scope line. "Total
    Received" has the same for the received amounts, with "{N} incoming transfer / transfers".
  - Columns: Type (a fixed value badge: Transfer, ATM, FX), Sent Date, From Account (the account as the Balances
    table shows it), Sent Amount, Sent Ccy, Sent Description, Received Date, To Account, Received Amount, Received
    Ccy, Received Description. The amounts and their currencies follow the amounts toggle.
  - Filters: Months, Show (toggle group `All / Sent / Received`: Sent keeps the transfers with what was sent and
    hides the columns of what was received, Received the other way round), Link Status (toggle group
    `All / Linked / Unlinked`: both sides, or one), Type (toggle group, multiple choice), Institutions, Account
    Type, and Accounts as on Balances, by the account of either side, Currency.
  - Add / Edit dialog, a dialog of its own, laid out as the reference of the user
    (`add_transfer_dialog_demo_4.html`):
    - Sides: toggle group `Both sides / Sent only / Received only`, as wide as the dialog; Both sides in Add, the
      sides of the transfer in Edit. A side that is not chosen shows no card and is not saved.
    - Type: toggle group `Transfer / ATM / FX`, as wide as the dialog, with "Auto-detected" at the right end of the
      row of its label while the dialog chose it. With both sides, after a change of an account or a currency the
      dialog sets ATM when one account is of Cash and the other is not, else FX when the currencies differ, else
      Transfer. FX chosen by hand for one currency gives the recipient the first other currency of the list, and
      clears a To account that has the currency of the sender as its own. Transfer chosen
      by hand for two currencies gives the recipient the currency of the sender, and clears a To account in
      another currency. ATM chosen by hand for two accounts of one kind clears the To account.
    - With one side, a warning box: "Link the incoming transfer later." or "Link the outgoing transfer later."
    - Card "From · Sender", marked Outgoing: Account, then Sent Amount, Currency, and Date in one row, then
      Description. An account with a currency sets the currency of its card, which then cannot be
      changed.
    - Between the cards: an arrow, then a pill with the rate (`1 EUR = 1.0845 USD`; a click turns it over) when the
      currencies differ and both amounts are set, or with the received amount less the sent one, always with its
      sign (`Diff: -5.00 EUR`, `Diff: +5.00 EUR`), when the amounts of one currency differ, else the text "1:1
      transfer", or "Same-day cash movement" for ATM. On the right the button **Swap**, which exchanges the two
      accounts and nothing else.
    - Card "To · Recipient", marked Incoming, with both sides in one of two states. Syncing: the recipient has the
      amount, the currency, the date, and the description of the sender and takes every change of them; the card
      shows Account and one line, "Received **500.00 EUR** on 2026-11-26", and the link **Edit**. Editing: the card
      shows Received Amount, Currency, and Date in one row and Description with values of their own, and the link
      **Sync**, which makes the recipient as the sender again. A To account in another currency than the sent one
      puts the card in Editing. With only this side chosen the fields show and there is no link.
    - For ATM with both sides the received date is the sent date, cannot be changed, and shows "Same day".
    - An issue of a field shows under that field, as in every dialog; an issue of the whole transfer, such as an
      ATM transfer with two bank accounts, shows in the message box at the top.
  - Details panel: the type, then a group for each side with a line between them: From Institution, From
    Account, Sent Amount, Sent Date, Sent Description, and the same for To and Received. After the title, the
    badge "Linked" for a transfer with both sides, "Unlinked" for one with one side. Between Edit and Delete, the
    button **Link** for a transfer with one side: it opens the dialog "Link Transfer" with a search field and the
    candidates as a list of cards, each with the button **Merge**; or the button **Split** for a transfer with
    both sides: it opens the dialog "Split Transfer", which asks to confirm with **Split**.
  - Bulk update: Type, From Account, To Account. When some of the selected transfers were kept as they were, the
    others are still updated, and then an alert dialog "Cannot Update" appears, Warning, as Cannot Delete: "Cannot
    update **N transfer(s)**: the change breaks a rule of a transfer, or the transfer has no such side."
  - CSV import: every field is optional, and each of four groups has to take a column or a value: "Please map at
    least one account field: …", and the same for the date, the amount, and the currency of the two sides.
- **Accounts**: transfers among the related records, opened with the Accounts filter set.

## Data model

New table `transfers`:

| column | type | notes                                |
| ------ | ---- | ------------------------------------ |
| type   | TEXT | not null, `transfer`, `atm`, or `fx` |

New table `transfer_sides` (a convertible table, with `transfer_sides_converted`):

| column      | type    | notes                                     |
| ----------- | ------- | ----------------------------------------- |
| transfer_id | INTEGER | not null, `transfers.id`, deleted with it |
| direction   | TEXT    | not null, `outgoing` or `incoming`        |
| account_id  | INTEGER | not null, `accounts.id`                   |
| description | TEXT    | null                                      |

`transfer_id` and `direction` are unique together. `date`, `original_amount`, and `original_currency` are the
columns of every convertible table.

View `transfers_list`: one row per transfer, with the columns of its two sides side by side and `date`; and, per
default currency, the converted amount and the rate match of each side.

Migration: `0019_transfers.sql`.

## Module shape

```
electron/
  db/schema/transfers.ts          # new: transfers, transfer_sides, the converted table, the view
  db/schema/enums.ts              # transferTypes, transferDirections
  services/transfers.ts           # new: TransferService
  services/transfer-sides.ts      # new: the sides as a converted table; used by TransferService only
  services/data-transfer.ts       # renamed from transfer.ts: DataTransferService
  services/services.ts, ipc/contract.ts
  db/drizzle.ts                   # relations count a row once when it points at a row through two columns
src/
  pages/TransfersPage.tsx         # new
  pages/TransferDialog.tsx        # new: Add / Edit
  pages/TransferOtherSideDialog.tsx  # new: merge and split
  pages/data/relations.ts, records.tsx, useDataPage.ts   # a page may bring its own Add / Edit dialog
  layout/menu.ts, App.tsx
tests/
  unit/transfers/                 # new
  unit/data-transfer/             # renamed from unit/transfer/
```

No new folder in `electron` or `src`.

## Boundaries

- [electron/README.md](../../electron/README.md): services return `Result`; a join (the two sides of a transfer)
  lives in a view; a field that points at another table resolves its label through the service of that table; an
  import never adds an account and finds it through `AccountService.lookup`.
- The core of converted tables is not changed: a side is a row of a convertible table, so its conversion, the rates
  it needs, and its year come from the core as for any record.
- New rule: a transfer and its sides are written together, in one transaction of `TransferService`; no other
  service writes a side.
- [src/README.md](../../src/README.md): the page is configured through `DataPage`; a new state of a component (the
  cards of the dialog, the candidates of the details panel) is added to the gallery in the same commit.
- Behavior goes to new `docs/transfers.md`, to [accounts.md](../accounts.md), [data-storage.md](../data-storage.md),
  and [user-interface.md](user-interface.md).
- Transfers are not part of the expense reports: a transfer is neither an expense nor an income.
- Later releases, not here:
  - Crypto: currencies such as USDT for accounts of institutions of type Crypto Exchange, the type Crypto of a
    transfer, and totals that leave amounts in crypto currencies out.
  - Linked Fees: commissions linked to a transfer, as to an investment; taxes linked to an income, an investment,
    and a dividend.
  - Hidden fee of a conversion: the amount received against the amount the stored rate gives.
  - A bank statement with the payments and the receipts in two columns, Debit and Credit, in one run.
  - Merging imported transfers automatically.
