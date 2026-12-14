+++
title = "payslip-transaction"
updated = 2026-12-14
+++

A pay run's approval and its payment post balanced entries, in the same
database transaction as the run write and under the same verdict.
Declared by `payslip`.

Each line it posts names an account role, `wages` or `social`, and
takes its code in the jurisdiction's chart from `transaction.code`
([account roles](../../../../_corpus/doc/architecture.md#account-roles)); the codes below are France's, Lanterne's.

Each entry it posts is in the currency of the run it posts, its
payslips', which the entry and its payload name ([money](../../../../_corpus/doc/architecture.md#money)).

## Postings

For a French SCOP's chart:

| Event | Debit | Credit |
|---|---|---|
| approval (accrual), dated the run's last day | `641` gross pay; `645` the employer's contributions | `421` net pay; `431` both parties' contributions |
| payment, dated the day it is paid | `421`; `431` | `512` the bank, their sum |

A run carried over from before the books moved here posted its pay and
its payment in one entry, `641` and `645` against `512`; its posting's
event is `carried`.

## Schema

`payslip_transaction` (`server/drivers/pg/`): `posting`, the entry, the run's month and
the event; `lines(month, event)`; `payment_lines`, the register of what
the grafts above add to a run's payment, filled by
`register_payment_lines(lines, keeps, owner)`, this graft's published
register, and read by `added(month)`, which names the owner of each line
it answers, and `keep(month, entry)`.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture.md#sql)): the root's, the
assembly's, unless the write that makes it names another.

## Guards

- `payslip_transaction.accrued`, on `payslip:run:approve`, and `.paid`, on
  `payslip:run:pay`: the run has a posting for the event, dated as above,
  whose entry posts every line of the event. A write posts one entry, so
  what a graft above posts in the same write, such as an instalment of
  capital withheld from an associate's pay
  (`account-membership-payslip-transaction`), is lines of that entry: they
  balance among themselves and credit neither the bank nor an account the
  event's own lines post to, and the graft that adds them checks they are
  exactly its own: the entry's lines beyond the event's and beyond those
  `added(month)` names another owner of, so one graft's guard refuses
  nothing another registered graft adds.

Each guard's conditions are payslip-transaction's rules, declared once
as data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture.md#guards-from-rules)):
the run is there, its event posted an entry, dated on its day. Whether
the entry's lines are the event's reads the run's payslips and the
entry's lines, several records, and is `sqlOnly`: its `WHEN` asks
`payslip_transaction.unposted`, which tries the same three first. The
driver, `server/drivers/pg/rules.ts`, lists both guards with the columns
their rules read, and `_tests/conformance.test.ts` (`cella test
conformance payslip-transaction`) holds each guard's `WHEN`s equal to
its rules compiled, and refusing and allowing as `decide` does over
generated states.

## Folds

A run's approval and its payment fold by `server/drivers/pg/003-folds.sql`
([folds](../../../../_corpus/doc/architecture.md#folds)), once the payslip feat's fold has
moved the run: the entry each posted, as its payload keeps it, linked as
the event it is. What a graft above kept of a payment's lines its own
fold of the payment rebuilds, from the personal figures the payload
keeps as `kept`.

## Handlers

`approve` and `pay` wrap the payslip feat's specs: the run's state, then
the entry through the transaction feat's `record`, then the posting, then
`cella.submit` once. `pay`'s entry carries, beside the event's own lines,
those `added(month)` answers: the lines of each function a graft above
registered, a function of the run's month answering lines, in the order
of their owners and names, each answered naming the graft that added it,
and each line naming whose own figure it is where it is a person's, so
the entry keeps its amount as its commitment. Once the
entry is posted, `pay` calls `keep(month, entry)`, which runs each
registrant's `keeps`, a function of the month and the entry, by which
the graft records in its own schema what it keeps of its lines and
answers each personal figure it kept, by its personal column and its
subject; the payment's payload keeps them as `kept`, each figure as its
commitment, so no entry shows an associate's instalment in plain.
Each is called by the schema and name its function has, its arguments
cast to the types it was registered with, so a function overloaded
under its name runs the overload registered. This graft knows none of
them by name, and no graft above puts a trigger on `posting`.

## Code

Payslip-transaction is laid out ([where code lives](../../../../_corpus/doc/architecture.md#where-code-lives)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | an entry a run posted, and its rules |
| `server/ports/` | interfaces | `Books`, what its handlers need of storage |
| `server/handlers/` | handlers | `approve` and `pay`, handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Books` port, an event's lines, those the grafts above added, the posting that links its entry and what they keep of it; its reads of a run's postings; and its rules compiled to its guards' SQL |
| `server/api/` | api | its slice, its writes bound to the pg driver (`writes.ts`) and its analytical contract; `./api` |
| `client/api/views/` | app | its extension of the payslips collection, which the shell mounts; `./app` |

`approve` and `pay` reach the database only through the `Books` port, opened on
the write's transaction ([ports and drivers](../../../../_corpus/doc/architecture.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

Replaces the payslip feat's approve and pay with these, and lists the
entries a payslip's run posted on its page, as jumps in the drawer's
Related, the UI core's own, drawing nothing of its own.

## Lanterne

`je-0009`, `je-0019` and `je-0031` are July to September's runs, carried. The
bank holds 39 190,40 € on 24 October, after them and after `je-0042`,
the 105,60 € reimbursement of `ex-0005` on 15 October.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `payslip_transaction.postings` to the analytics shell: which entry posted which month's payroll, and on what event. It is scoped by `circle`, the circle that owns each row. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
