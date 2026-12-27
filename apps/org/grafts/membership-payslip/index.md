+++
title = "membership-payslip"
updated = 2026-12-17
+++

Who a pay run waits on. Approving and paying a run need powers, which
mandates on circles' roles grant to the members seated in them, as the
core's `circle_person.may` says, so the pay runs waiting on a
member join the two feats. Declared by `payslip`.

## Schema

None of its own: it reads `circle_person.may` and the payslip feat's runs.

## Shell

Adds to the acting member's inbox each prepared run they may approve,
holding `approve-payroll`, and each approved run not yet paid that they
may pay, holding `pay-payroll`, each naming its month in words, linking to the run's first payslip, whose
page approves or pays it.

## Calls

The graft declares no command and answers no query by id: the inbox's
rows are the acting member's. It is held by `tools/calls.mjs` as it
stands, so a call it gains is held plural from its first ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

## Code

Membership-payslip is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `server/`, each file in its
layer, and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; its read of the pay runs waiting on a member |
| `server/api/` | api | its slice on the inbox; `./api` |

It writes nothing and holds no SQL of its own.

## Lanterne

Julien, in finance, holds both; a run prepared for October waits on him.
