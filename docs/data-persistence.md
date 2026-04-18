# Data Persistence

## Purpose
Provide durable, local storage for the user's financial data — accounts and transactions — so that information is retained between application sessions without requiring an internet connection or external service.

## What it does
The application stores all financial data locally on the user's device in a structured database. Each account the user creates is saved and available the next time the app is opened. Every transaction recorded against an account is persisted with its amount, description, and date. The data never leaves the user's machine.

## Workflow example

1. User opens Grand Capital for the first time — the database is initialized automatically with no accounts.
2. User creates a new account (e.g., "Checking Account") — the account is saved and persists between sessions.
3. User records a transaction (e.g., -50.00, "Groceries", 2026-04-18) against the account — the transaction is stored and linked to that account.
4. User closes and reopens the app — both the account and the transaction are still present exactly as entered.

## Acceptance criteria
- [ ] Accounts created by the user are available after restarting the application.
- [ ] Transactions recorded by the user are available after restarting the application.
- [ ] Each transaction is associated with exactly one account; deleting or corrupting one account does not affect transactions belonging to other accounts.
- [ ] A newly opened session starts with no data visible until the user creates accounts or transactions.
- [ ] Recorded transaction amounts, descriptions, and dates are stored exactly as entered by the user.
