# Bank connections

## Purpose

Bring the operations of a bank into [transactions](transactions.md) without downloading and importing statement
files. A bank is connected with the personal API token of the user. Monobank and Wise can be connected.

## Capabilities

- [Connect a bank](#connect-a-bank): check a token and say which account takes each account of the bank
- [Sync](#sync): read the new operations of a connected bank
- [Account mapping](#account-mapping): change which accounts are synced, and from which day
- [Change the token](#change-the-token): replace a token the bank no longer accepts
- [Disconnect](#disconnect): forget a connection and keep its transactions

## Global rules

- [ ] Connections are in Settings → Bank API, one card per connection with the institution, the name of the
      client the bank gave, how many of its accounts are synced, and the time of the last sync.
- [ ] A sync only reads from the bank. It makes no payment and changes nothing there.
- [ ] The token is kept on this computer, encrypted by the system, in `secrets.json` in the folder of the app. It is
      not in the database, in a backup, in an export of all data, or in the log, and no page shows it.
- [ ] While the computer cannot encrypt secrets, no token can be saved: `This computer cannot encrypt secrets, so a token cannot be saved`, and Connect a bank is disabled.
- [ ] While the [demo](data-storage.md#demo) is open, bank connections are off: `Bank connections are off while the demo is open`, and Connect a bank is disabled.
- [ ] Monobank answers one request a minute for a token, so the app waits 61 seconds between requests. A first sync
      takes about a minute per account and month. Wise has no such limit the app knows, so the app waits one second
      between requests to it.
- [ ] A bank client never guesses a number: an operation whose amount it cannot read, or of a kind it does not know,
      is not stored and is counted as one the sync could not read.

---

### Connect a bank

**Purpose.** Say which bank to read and where its operations go.

**Workflow.**

1. User opens Settings → Bank API and clicks Connect a bank.
2. User picks the bank, takes the personal token at the address shown for it (`https://api.monobank.ua/` for
   Monobank, `https://wise.com/your-account/integrations-and-tools/api-tokens` for Wise), pastes it, and clicks
   Check.
3. The app shows the accounts and jars of the client, each with an Account and an Import from.
4. User picks the institution, and for each account one of the accounts of that institution, New account, or
   Do not sync.
5. User clicks Connect. The connection is saved, and its first sync starts.

**Rules.**

- [ ] The accounts must be chosen within 10 minutes of the check: later Connect answers `Check the token again`.
- [ ] A token the bank does not accept saves nothing.
- [ ] The institution is a bank. Without a bank named after the provider (Monobank, Wise), `New: <bank>` creates one.
- [ ] A suggested account is the account of a bank with the IBAN of the bank account, or else the only account of the
      institution named Monobank, in the same currency, whose number, IBAN, or card ends in the digits of a card of
      the bank account.
- [ ] A jar is not synced unless the user chooses an account for it.
- [ ] A Wise token gives one bank account for each visible profile of the client, named `Personal` for a personal
      profile and by the full name for any other. A hidden or deactivated profile is not offered. The bank account
      holds several currencies and has no currency of its own.
- [ ] A bank account that holds several currencies maps only to an account without a currency: one with a currency
      is refused with `Account must hold several currencies`. New account creates one without a currency, named
      after the label. The suggested account is the only account without a currency of the institution named
      Wise, and none when there are several.
- [ ] New account creates an account of the institution in the currency of the bank account, with its IBAN, named
      after it in at most 20 characters.
- [ ] A chosen account without an IBAN gets the IBAN of the bank account: `IBAN <iban> will be saved to <account>`.
- [ ] A chosen account with another IBAN keeps it, and the user is warned before connecting:
      `<account> has another IBAN. Check that this is the same account`.
- [ ] An account takes one account of the bank, and only one in its currency.
- [ ] An account of the bank in a currency other than UAH, USD, EUR, PLN, GBP, CHF, CZK, and JPY cannot be synced:
      `Currency is not supported`.
- [ ] Import from is suggested as the day after the last day the chosen account has: the later of its last
      transaction and the end of the last period its statements cover. Without either it is 31 days before today.
- [ ] When that last day is the end of a statement a sync recorded, Import from is that day itself: a sync may have
      read only a part of it, and reading it again stores nothing twice. So operations made after the last sync
      of a disconnected bank are read when it is connected again.

---

### Sync

**Purpose.** Bring the new operations into transactions.

**Workflow.**

1. A sync starts after Connect, when the app starts, and with Sync on a card.
2. The card shows the account and the dates being read.
3. The operations go into transactions, and the card shows the time of the sync.
4. _Alternatively,_ the card shows why the sync stopped.

**Rules.**

- [ ] A sync is imported as a [statement](statements.md) named `<bank> sync` (`Monobank sync`, `Wise sync`), one for each account and each stretch
      of at most 31 days it read, also when the stretch had no operations: the statement then has its period and no
      transactions. It follows the rules of a
      [statement import](transactions.md#statement-import): an operation already stored is not stored again, the
      [classification rules](classification-rules.md) propose and approve as for a file, and deleting the statement
      undoes it.
- [ ] The statements of the syncs of an account are the only record of what was read. A sync starts at the first day
      from Import from on that no such statement covers, and reads to the end of yesterday. Nothing else remembers
      the point reached.
- [ ] Today is not read: its operations come with the sync of the next day, so a statement of a sync holds whole
      days only. A sync on a day whose yesterday is covered reads no operations and records no statement.
- [ ] It reads again the last day covered before that and the 7 days before it, so an operation that was pending,
      or appeared late, is picked up. It never reads days before Import from.
- [ ] An Import from or an account changed during a sync is not followed by that sync: the next one reads from the
      new Import from.
- [ ] Dates and times are those of Kyiv for Monobank and UTC for Wise.
- [ ] Wise gives the operations of a profile from its activities. Only a completed activity is stored. Each operation
      has its own currency and the id, status, direction, type, and description the statement file of Wise writes, so
      a file imported over a sync meets its rows by id and stores nothing twice.
- [ ] The amount of a Wise operation is all that left or reached the balance, the fee included. A conversion is two
      operations of one id, one out of the balance it left and one in to the balance it reached, in two currencies.
      A statement file imported later brings the amount after the fee, the row of the fee, the exchange rate, and the
      category, so the sum of the account is the same before and after.
- [ ] A Wise payment taken from several balances at once comes with its whole amount and the list of the balances,
      not with the amount of each. When the currency of the purchase is one of those balances, it is stored as the
      whole amount in that currency, with `Paid from CZK, USD: a statement file gives the amount of each` in its
      comment. The statement file has a row of the same id for each balance: the row in the currency of the
      purchase changes the stored amount to its part, and the row of each other balance is stored as new. When the
      currency of the purchase is none of the balances, no row of the file would correct it, so the payment is not
      stored and is counted as one the sync could not read.
- [ ] An amount of Wise is read with a point for decimals and a comma only between whole groups of three digits
      (`1,234.56`). Any other use of a comma (`12,34`) is not read.
- [ ] A sync never changes a transaction a statement of a file has written, except its status. A file imported
      over it changes the amounts as described in
      [Duplicates and changed operations](transactions.md#duplicates-and-changed-operations).
- [ ] An activity of Wise whose amount cannot be read, or of a type the app does not know, is not stored. The card
      says how many the last sync could not read, as `3 operations could not be read. Import a statement file to
add them`. It is not a problem: it stops nothing, and Sync stays enabled. The count is 0 after a sync that
      read all.
- [ ] A sync that stops keeps what it has imported, and the next one goes on from there.
- [ ] Deleting a statement of a sync takes back a sync that went wrong. Its days are read again by the next sync,
      with every day after them, only when no other statement of a sync covers them: syncs read 7 days again, so the
      days of an older statement are mostly covered by the next ones, and a transaction deleted with it does not
      come back.
- [ ] An account the bank added after the connection appears in Account mapping, not synced.

| The card says                                            | When                                              |
| -------------------------------------------------------- | ------------------------------------------------- |
| `Token is missing on this computer. Enter it again`      | The database came from another computer or backup |
| `Token is not accepted. Change the token`                | The bank refused the token                        |
| `The bank asks to wait until {time}`                     | Too many requests; Sync is disabled until then    |
| `No network connection`                                  | The computer is offline                           |
| `Monobank does not answer. Try later`                    | The bank could not be reached                     |
| `Monobank has a problem. Try later`                      | The bank answered with a server error             |
| `Monobank answered in a way the app does not read`       | The answer could not be read or imported          |
| `Monobank gave only a part of the operations. Try later` | More operations than the app reads at once        |

The texts name the bank: `Wise does not answer. Try later` for a Wise connection.

---

### Account mapping

**Purpose.** Change which accounts are synced.

**Workflow.**

1. User opens the menu of a card and picks Account mapping.
2. User changes the Account or the Import from of an account of the bank, and saves.
3. The next sync follows the new choice.

**Rules.**

- [ ] The accounts offered and the refusals are those of [Connect a bank](#connect-a-bank).
- [ ] The next sync reads the days from the new Import from on that the statements of the syncs of the chosen account
      do not cover.
- [ ] Do not sync keeps the transactions already imported.

---

### Change the token

**Purpose.** Keep a connection when its token is replaced or lost.

**Workflow.**

1. User opens the menu of a card and picks Change token.
2. User pastes the new token and clicks Change.
3. The app checks it and keeps it in place of the old one.

**Rules.**

- [ ] A token of a client none of whose accounts the connection knows is refused: `This token is of another Monobank client`, with the name of the bank of the connection.
- [ ] A refused token leaves the stored one in place.

---

### Disconnect

**Purpose.** Stop reading a bank.

**Workflow.**

1. User opens the menu of a card and picks Disconnect.
2. The app asks to confirm: `Imported transactions stay`.
3. The connection and its token are deleted. A sync of it that is running stops.

**Rules.**

- [ ] Accounts, transactions, and statements stay.
- [ ] No request with the token is sent after the disconnect: a request that waits for its turn is dropped.
- [ ] The institution of a connection cannot be deleted while the connection is there.
- [ ] [Remove All Data](data-storage.md#remove-all-data) deletes the connections and their tokens.
