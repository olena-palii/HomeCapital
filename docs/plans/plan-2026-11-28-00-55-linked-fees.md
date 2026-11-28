# Plan: Linked Fees

Status: Approved (2026-11-28)

## Reference

[design-2026-11-28-00-53-linked-fees.md](../design/design-2026-11-28-00-53-linked-fees.md)

## Behaviors to test

### The link of a fee

1. a commission is linked to a transfer and `of` gives it among the fees of that transfer; unlinked, it is not →
   tests/unit/fees/fees.link.test.ts
2. a commission and a tax are each linked to an income, a transfer, an investment, and a dividend, and a record has
   several of both → tests/unit/fees/fees.link.test.ts
3. `link` replaces the record a fee had, links several fees at once, and answers how many; a record or a fee that
   does not exist is not found → tests/unit/fees/fees.link.test.ts
4. `create` and `update` of a commission take the four ids; two of them on one row are rejected with
   `A commission is linked to one record`, and an id of no record as an unknown id; linking changes no other field
   → tests/unit/commissions/commissions.fields.test.ts
5. the same for a tax, with `A tax is linked to one record` → tests/unit/taxes/taxes.fields.test.ts
6. a fee goes with a record of any date, currency, and type → tests/unit/fees/fees.link.test.ts
7. `list` of commissions with `linked` gives the fees with a record or without one, and each row has its `record`:
   the table, the id, the label, and the parts, two parts for a transfer with both sides →
   tests/unit/commissions/commissions.fields.test.ts
8. a deleted income, transfer, investment, and dividend leaves its fees, linked to nothing, also in a batch delete
   → tests/unit/fees/fees.link.test.ts
9. `counts` gives the commissions and the taxes of the selected records → tests/unit/fees/fees.link.test.ts
10. `export`, `import`, and a bulk update of commissions and taxes neither read nor write the link →
    tests/unit/commissions/commissions.export.test.ts

### The fees of a record

11. the items are ordered by date; on one date the fees in the currency of the sent side, the hidden fee, the fees
    in the currency of the received side, then any other → tests/unit/fees/fees.items.test.ts
12. the hidden fee of a transfer in two currencies is the sent amount at the stored rate of the sent date less the
    received amount, in the received currency, dated the received date → tests/unit/fees/fees.hidden.test.ts
13. in one currency the hidden fee is the sent amount less the received amount; it is below zero when more arrived
    than the rate gives → tests/unit/fees/fees.hidden.test.ts
14. there is no hidden fee without a stored rate, for a transfer with one side, for a crypto transfer, and when the
    difference is 0 → tests/unit/fees/fees.hidden.test.ts
15. the percent is the items brought into a currency, each at the stored rate of its own date, against the amount of
    the record brought into it: the amount of an income and a dividend, the proceeds of an investment, the sent
    amount of a transfer, its only side → tests/unit/fees/fees.percent.test.ts
16. the percent is none without a currency, without items, when an item or the record has no stored rate, and when
    the amount of the record is 0 → tests/unit/fees/fees.percent.test.ts

### Candidates

17. `candidates` gives the commissions linked to nothing with the date and the currency of the record, for a
    transfer of either side, those below 10% of the amount they matched first, then newest first; and the taxes with
    the date and the currency of what was received, below 50% of it → tests/unit/fees/fees.candidates.test.ts
18. with a search, `candidates` gives the fees the search finds dated no earlier than the record was sent:
    commissions in the currency of a side, of any amount; taxes in the currency received, not above it →
    tests/unit/fees/fees.candidates.test.ts
19. `records` gives the records of one table with the date and the currency of the fee, a transfer by either side,
    those the fee is below 10% of first; for a tax, those that received an amount it is below 50% of; with a search,
    the records the search finds that `candidates` would offer the fee to →
    tests/unit/fees/fees.candidates.test.ts

### Transfers

20. `merge` gives the kept transfer the fees of both, and its hidden fee appears →
    tests/unit/transfers/transfers.fees.test.ts
21. `split` sends a fee in the currency of one side with that side; in one currency, a fee on the date of one side
    with that side; on one date in one currency, with the sent side → tests/unit/transfers/transfers.fees.test.ts

### All data

22. `import` with `rowIds` answers, for each data row, the id of the record it was stored as, and none for a failed
    or a duplicate row → tests/unit/commissions/commissions.export.test.ts
23. an exported folder has `refs_commissions.csv` and `refs_taxes.csv` with the row numbers of both ends, and
    imports back into an empty database with the same links → tests/unit/data-transfer/data-transfer.test.ts
24. a link whose row was not stored, or that names no row or no table, is counted as failed and the others are made
    → tests/unit/data-transfer/data-transfer.test.ts

### Renderer

25. the Fees section shows its title with the percent, or without one, a line per item with its kind, type, date,
    and amount in its own currency, and `No fees` without items → tests/component/data/FeesSection.test.tsx
26. the section has `+ Commission` and `+ Tax`, a remove button on every line but the hidden fee, and reports what
    was asked for → tests/component/data/FeesSection.test.tsx
27. the chooser of fees lists the candidates it is given, takes several by a click anywhere on a card, searches,
    and answers with the picked ones; the chooser of records shows the fee as a card, a search, the tables as a toggle under it, and gives
    the chosen record →
    tests/component/data/FeeChooser.test.tsx
28. the details of a transfer show its fees with the percent, link the commissions picked through `+ Commission`,
    and unlink a line after Remove Fee is confirmed; Add Transfer and Edit Transfer have nothing of fees →
    tests/component/pages/TransfersPage.test.tsx
29. the details of an income, an investment, and a dividend show the section of that record →
    tests/component/pages/IncomesPage.test.tsx, InvestmentsPage.test.tsx, DividendsPage.test.tsx
30. the For section shows the linked record as a card with a button that asks to unlink it, or `No linked
transaction` with Link → tests/component/data/ForSection.test.tsx
31. the details of a commission show Linked and its record in For, or Unlinked; Link opens the chooser, on
    Investments for a Broker commission and on Transfers for any other, and links the chosen record; the button of the card unlinks after Unlink Transaction is confirmed; Add and Edit have no
    For; the column For is hidden until ticked; the filter Link Status →
    tests/component/pages/CommissionsPage.test.tsx
32. Taxes has the same badge, For section, column, and filter; its chooser opens on Incomes → tests/component/pages/TaxesPage.test.tsx
33. Confirm Deletion of a record with fees says how many commissions and taxes stay; without fees it says nothing
    of them → tests/component/pages/TransfersPage.test.tsx, tests/component/data/DeleteDialogs.test.tsx
34. in a dialog wide enough for one row, a line of the Filter step stays on one row with a long column name and
    `does not contain`: the remove button is on the row of its dropdowns →
    tests/component/data/ImportWizard.test.tsx
35. the gallery shows the Fees section in the details panel and the two choosers →
    tests/component/gallery.test.tsx

### Dividends without an income category

36. a dividend has no category and no expected taxes; export has no `category` column and a bulk update takes none;
    import does not read a `category` column; an income category is deleted whatever dividends there are →
    tests/unit/dividends/dividends.no-category.test.ts
37. the dialog, the details, and the filters of Dividends have no income category and no expected taxes →
    tests/component/pages/DividendsPage.test.tsx

### Withholding taxes

38. a tax is a withholding tax only when it says so; import reads `withheld`, export writes it, and the list filters
    by it → tests/unit/taxes/taxes.withheld.test.ts
39. only a withholding tax is linked to a record, a tax that stops being one loses its record, and the candidates of
    a record are withholding taxes → tests/unit/taxes/taxes.withheld.test.ts
40. Taxes has Withholding Tax in its dialogs and the column Withheld; a tax that is not a withholding tax has no
    badge and no For section, and Unlinked keeps the withholding taxes without a record →
    tests/component/pages/TaxesPage.test.tsx

### Docs, in the commits of the behaviors they describe

- New `docs/fees.md`; `docs/commissions.md`, `docs/taxes.md`, `docs/transfers.md`, `docs/dividends.md`,
  `docs/income-categories.md`, `docs/data-storage.md`,
  `docs/import.md`, `docs/design/user-interface.md`, `electron/README.md`, `src/README.md`.
- Version 0.31.0 and changelog at the end, with the update-changelog skill.

## Out of scope

- A report of fees and of the hidden fee, and anything stored for them.
- A column of fees in the tables of incomes, transfers, investments, and dividends.
- Adding or deleting a commission or a tax from the page of a record, and fees in the dialog of a record.
- A link from the For column to the page of the record.
- An account on commissions, taxes, incomes, and dividends.
- Commissions made from bank statements, and merging imported transfers automatically.
- A bank statement with the payments and the receipts in two columns in one run.
