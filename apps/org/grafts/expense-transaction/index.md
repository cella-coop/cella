+++
title = "expense-transaction"
updated = 2026-12-14
+++

An expense's approval and its reimbursement post balanced entries, in the
same database transaction as the expense write and under the same
verdict. Declared by `expense`.

Each line it posts names an account role, `staff` or `bank`, and
takes its code in the jurisdiction's chart from `transaction.code`
([account roles](../../../../_corpus/doc/architecture.md#account-roles)); the codes below are France's, Lanterne's.

Each entry it posts is in the currency of the expense it posts, which the
entry and its payload name ([money](../../../../_corpus/doc/architecture.md#money)).

## Postings

For a French SCOP's chart:

| Event | Debit | Credit |
|---|---|---|
| approval (charge) | its category (`6xx`), before VAT; `44566` deductible VAT, the VAT | `421`, what is owed the member, the total |
| reimbursement (payment) | `421`, the total | `512` the bank, the total |

## Schema

`expense_transaction` (`server/drivers/pg/`): `posting`, the entry, the expense and the
event, one of each per expense; `lines(expense, event)`, the lines an
event posts, which the handlers ask the database for; `posts(entry,
expense, event)`, whether an entry's lines are exactly those.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture.md#sql)): the root's, the
assembly's, unless the write that makes it names another.

## Guards

- `expense_transaction.charged`, on `expense:expense:approve`, and
  `.paid`, on `expense:expense:reimburse`: the expense has a posting for
  the event, dated on it, whose lines are exactly the event's.

Each guard's conditions are expense-transaction's rules, declared once
as data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture.md#guards-from-rules)), in
that order: the expense is there, the event posted an entry, dated on
the event's day; that its lines are exactly the event's reads several
records, `expense_transaction.posts`, so that rule is `sqlOnly`, its
`WHEN` written by hand. The driver, `server/drivers/pg/rules.ts`, lists
both guards with the columns their rules read, and
`_tests/conformance.test.ts` (`cella test conformance
expense-transaction`) holds each guard's `WHEN`s equal to its rules
compiled, and refusing and allowing as `decide` does over generated
states.

## Folds

An expense's approval and its reimbursement fold by `server/drivers/pg/002-folds.sql`
([folds](../../../../_corpus/doc/architecture.md#folds)), once the
expense feat's fold has moved the expense: the entry each posted, as its
payload keeps it, its date, its label and its lines (`logged`), linked
as the event it is.

## Handlers

`approve` and `reimburse` wrap the expense feat's specs: the expense's
state, then the entry through the transaction feat's `record`, then the
posting, then `cella.submit` once. Each payload keeps the entry it
posted, for its fold.

## Tests

`_tests/folds.test.ts` (`cella test slice expense-transaction`): a
charge and a payment fold the entries their payloads keep, each linked
as its event, and one that keeps none is refused.

## Code

Expense-transaction is laid out ([where code lives](../../../../_corpus/doc/architecture.md#where-code-lives)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a posting as an expense's page shows it, and its rules |
| `server/ports/` | interfaces | `Books`, what its handlers need of storage |
| `server/handlers/` | handlers | `approve` and `reimburse`, handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Books` port, an event's lines, the expense's currency and the posting that links its entry; its reads of an expense's postings; and its rules compiled to its guards' SQL |
| `server/api/` | api | its slice, its writes bound to the pg driver (`writes.ts`) and its analytical contract; `./api` |
| `client/components/` | components | `Books` |
| `client/api/views/` | app | its extension of the expenses collection, which the shell mounts; `./app` |

`approve` and `reimburse` reach the database only through the `Books` port, opened on
the write's transaction ([ports and drivers](../../../../_corpus/doc/architecture.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

Replaces the expense feat's approve and reimburse with these, and adds an
expense's postings to its page in a Postings tab.

Its Postings tab draws only the UI core's own `Table` and `Value`
kinds; no raw element, no `class=` and no `Intl` of its own.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `expense_transaction.postings` to the analytics shell: which entry posted which expense, and on what event. It is scoped by `circle`, the circle that owns each row. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
