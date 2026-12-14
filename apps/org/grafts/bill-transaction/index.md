+++
title = "bill-transaction"
updated = 2026-12-14
+++

A bill's approval and its payment post balanced entries, in the same
database transaction as the bill write and under the same verdict.
Declared by `bill`.

Each line it posts names an account role, `bank` or `supplier`, and
takes its code in the jurisdiction's chart from `transaction.code`
([account roles](../../../../_corpus/doc/architecture.md#account-roles)); the codes below are France's, Lanterne's.

Each entry it posts is in the currency of the bill it posts, which the
entry and its payload name ([money](../../../../_corpus/doc/architecture.md#money)).

## Postings

For a French SCOP's chart:

| Event | Debit | Credit |
|---|---|---|
| approval (charge) | its category (`6xx`), the net; `44566` deductible VAT, the VAT | `401` suppliers, the total |
| payment | `401`, the total | `512` the bank, the total |

The charge moves the income statement by the bill's net, the day it is
approved; the payment moves only the balance sheet.

## Schema

`bill_transaction` (`server/drivers/pg/`): `posting`, the entry, the bill and the
event, one of each per bill; `lines(bill, event)`, the lines an event
posts, which the handlers ask the database for, so the postings are
SQL's, never TypeScript's; `posts(entry, bill, event)`, whether an
entry's lines are exactly those.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture.md#sql)): the root's, the
assembly's, unless the write that makes it names another.

## Guards

- `bill_transaction.charged`, on `bill:bill:approve`, and `.paid`, on
  `bill:bill:pay`: the bill has a posting for the event, dated on it,
  whose lines are exactly the event's.

Each guard's conditions are bill-transaction's rules, declared once as
data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture.md#guards-from-rules)), in
that order: the bill is there, the event posted an entry, dated on the
event's day; that its lines are exactly the event's reads several
records, `bill_transaction.posts`, so that rule is `sqlOnly`, its `WHEN`
written by hand. The driver, `server/drivers/pg/rules.ts`, lists both
guards with the columns their rules read, and
`_tests/conformance.test.ts` (`cella test conformance
bill-transaction`) holds each guard's `WHEN`s equal to its rules
compiled, and refusing and allowing as `decide` does over generated
states.

That the entry lands in an open period is `account-transaction`'s.

## Folds

The graft has no action of its own; it folds the bill feat's approval
and payment, on which its handler writes its schema, by
`server/drivers/pg/002-folds.sql` ([folds](../../../../_corpus/doc/architecture.md#folds)), once the
bill feat's fold has moved the bill: the entry each posted, its date,
label and lines as its payload keeps them, posted again by the
transaction feat's `transaction.fold_record`, and linked as the charge
or the payment.

## Tests

`_tests/folds.test.ts` (`cella test slice bill-transaction`): a
bill's approval and its payment fold the entries their payloads keep,
each linked as its event, and the fold refuses a repeat posting of the
same event and a payload that keeps no posting.

## Handlers

`approve` and `pay` wrap the bill feat's specs: the bill's state, then
the entry through the transaction feat's `record`, then the posting,
then `cella.submit` once, the payload carrying the entry as the
journal shows it (`logged`). A refusal by any guard or trigger rolls
all of it back.

## Code

Bill-transaction is laid out ([where code lives](../../../../_corpus/doc/architecture.md#where-code-lives)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a posting as a bill's page shows it, and its rules |
| `server/ports/` | interfaces | `Books`, what its handlers need of storage |
| `server/handlers/` | handlers | `approve` and `pay`, handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Books` port, an event's lines and the posting that links its entry; its reads of a bill's postings; and its rules compiled to its guards' SQL |
| `server/api/` | api | its slice, its writes bound to the pg driver (`writes.ts`) and its analytical contract; `./api` |
| `client/components/` | components | `Books` |
| `client/api/views/` | app | its extension of the bills collection, which the shell mounts; `./app` |

`approve` and `pay` reach the database only through the `Books` port, opened on
the write's transaction ([ports and drivers](../../../../_corpus/doc/architecture.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

Replaces the bill feat's approve and pay with these, and adds a bill's
postings, line by line, to its page in a Postings tab.

Its Postings tab draws only the UI core's own `Table` and `Value`
kinds; no raw element, no `class=` and no `Intl` of its own.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `bill_transaction.postings` to the analytics shell: which entry posted which bill, and on what event. It is scoped by `circle`, the circle that owns each row. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
